from __future__ import annotations

import hashlib
import json
import re
import threading
import uuid
from typing import Any, Literal

from pydantic import BaseModel, Field, ValidationError

from ..db import db, json_dumps, json_loads, now_iso
from ..providers import get_provider, list_providers
from ..providers.base import ProviderCancelled, ProviderEventCallback
from ..providers.config_store import agent_defaults
from .activity import log_activity
from .agent_tools import execute_agent_tool, tool_protocol
from .background_music import list_background_music
from .library_assets import search_fonts, search_sounds, search_styles
from .motion_selection import QUALITY_THRESHOLD, recommended_motion_context
from .motions import get_motion
from .native_motion_runtime import runtime_key
from .reference_analysis import prepare_reference_context
from .studio import build_plan, create_project, get_project


_turn_cancel_events: dict[str, threading.Event] = {}
_turn_cancel_lock = threading.Lock()


class ProjectDraft(BaseModel):
    title: str = ""
    prompt: str
    keyMessage: str = ""
    cta: str = ""
    recipeKey: Literal["launch", "explainer", "data"] = "launch"
    aspectRatio: Literal["16:9", "9:16", "1:1"] = "16:9"
    width: int = Field(default=1280, ge=2, le=4096)
    height: int = Field(default=720, ge=2, le=4096)
    fps: Literal[24, 25, 30, 50, 60] = 30
    durationSeconds: int = Field(default=15, ge=8, le=300)
    styleId: str = ""
    fontId: str = ""
    motionIds: list[str] = Field(default_factory=list)
    referenceMotionIds: list[str] = Field(default_factory=list, max_length=8)
    soundId: str = ""
    soundEnabled: bool = False
    bgmId: str = ""
    bgmEnabled: bool = False
    bgmVolume: float = Field(default=0.18, ge=0.03, le=0.6)
    referenceVideoIds: list[int] = Field(default_factory=list)
    referenceStyleSummary: str = ""


class ScriptSection(BaseModel):
    title: str
    narration: str = ""
    onScreenText: str = ""


class StoryboardScene(BaseModel):
    sceneKind: Literal["open", "statement", "process", "data", "feature", "outro"]
    headline: str
    body: str = ""
    durationSeconds: float = Field(ge=1, le=30)
    motionId: str = ""


class CreativeQuestion(BaseModel):
    question: str
    recommendedAnswer: str


class CreativeTurnOutput(BaseModel):
    responseType: Literal["creative_plan"] = "creative_plan"
    assistantMessage: str
    readyToPlan: bool
    questions: list[CreativeQuestion] = Field(default_factory=list, max_length=6)
    project: ProjectDraft
    script: dict[str, list[ScriptSection]]
    storyboard: dict[str, list[StoryboardScene]]
    assumptions: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class ProviderToolRequest(BaseModel):
    name: str
    arguments: dict[str, Any] = Field(default_factory=dict)


class CreativeToolRequestOutput(BaseModel):
    responseType: Literal["tool_requests"]
    assistantMessage: str = ""
    toolRequests: list[ProviderToolRequest] = Field(min_length=1, max_length=4)


def _parse_json_object(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        value = json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start < 0 or end <= start:
            raise ValueError("模型没有返回 JSON 对象")
        value = json.loads(cleaned[start : end + 1])
    if not isinstance(value, dict):
        raise ValueError("模型输出必须是 JSON 对象")
    return value


def _conversation_item(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "projectId": row.get("project_id"),
        "title": row["title"],
        "providerId": row["provider_id"],
        "modelId": row["model_id"],
        "providerSessionId": row.get("provider_session_id"),
        "status": row["status"],
        "turnCount": row["turn_count"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def _turn_item(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "conversationId": row["conversation_id"],
        "seq": row["seq"],
        "userText": row["user_text"],
        "status": row["status"],
        "providerId": row["provider_id"],
        "modelId": row["model_id"],
        "providerSessionId": row.get("provider_session_id"),
        "assistantText": row["assistant_text"],
        "error": row.get("error"),
        "usage": json_loads(row.get("usage_json"), {}),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "finishedAt": row.get("finished_at"),
    }


def _event_item(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "turnId": row["turn_id"],
        "seq": row["seq"],
        "type": row["event_type"],
        "payload": json_loads(row["payload_json"], {}),
        "createdAt": row["created_at"],
    }


def _artifact_item(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "conversationId": row["conversation_id"],
        "turnId": row.get("turn_id"),
        "kind": row["kind"],
        "revision": row["revision"],
        "hash": row["hash"],
        "payload": json_loads(row["payload_json"], {}),
        "status": row["status"],
        "createdAt": row["created_at"],
    }


def list_conversations(limit: int = 50) -> dict[str, Any]:
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM studio_conversations ORDER BY updated_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return {"items": [_conversation_item(dict(row)) for row in rows]}


def get_conversation(conversation_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM studio_conversations WHERE id=?",
            (conversation_id,),
        ).fetchone()
        if not row:
            return None
        turns = conn.execute(
            "SELECT * FROM studio_turns WHERE conversation_id=? ORDER BY seq",
            (conversation_id,),
        ).fetchall()
        events = conn.execute(
            """
            SELECT e.* FROM studio_turn_events e
            JOIN studio_turns t ON t.id=e.turn_id
            WHERE t.conversation_id=?
            ORDER BY e.id
            """,
            (conversation_id,),
        ).fetchall()
        artifacts = conn.execute(
            """
            SELECT * FROM studio_artifacts
            WHERE conversation_id=?
            ORDER BY kind, revision
            """,
            (conversation_id,),
        ).fetchall()
        provider_sessions = conn.execute(
            """
            SELECT provider_id, session_id, updated_at
            FROM studio_provider_sessions
            WHERE conversation_id=?
            """,
            (conversation_id,),
        ).fetchall()
    item = _conversation_item(dict(row))
    item["turns"] = [_turn_item(dict(entry)) for entry in turns]
    item["events"] = [_event_item(dict(entry)) for entry in events]
    item["artifacts"] = [_artifact_item(dict(entry)) for entry in artifacts]
    item["providerSessions"] = {
        entry["provider_id"]: {
            "sessionId": entry["session_id"],
            "updatedAt": entry["updated_at"],
        }
        for entry in provider_sessions
    }
    current_session = item["providerSessions"].get(item["providerId"])
    if current_session:
        item["providerSessionId"] = current_session["sessionId"]
    item["project"] = get_project(row["project_id"]) if row["project_id"] else None
    return item


def create_conversation(
    *,
    provider_id: str,
    model_id: str,
    title: str = "新创作",
) -> dict[str, Any]:
    provider = get_provider(provider_id)
    if not provider.descriptor.available:
        raise ValueError(provider.descriptor.detail or "Provider 不可用")
    model_ids = {model.id for model in provider.descriptor.models}
    if model_id not in model_ids:
        raise ValueError("所选模型不属于当前 Provider")
    conversation_id = uuid.uuid4().hex
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            INSERT INTO studio_conversations(
              id, title, provider_id, model_id, status, turn_count, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'active', 0, ?, ?)
            """,
            (conversation_id, title[:120] or "新创作", provider_id, model_id, stamp, stamp),
        )
    item = get_conversation(conversation_id)
    if not item:
        raise RuntimeError("创建会话失败")
    return item


def _compact_asset_context(query: str) -> dict[str, Any]:
    motion_context = recommended_motion_context(query, limit=16)
    styles = search_styles(group="palette", limit=30)["items"]
    fonts = [item for item in search_fonts(limit=200)["items"] if item.get("bundled")][:30]
    sounds = search_sounds(scope="local", limit=30)["items"]
    bgms = list_background_music(include_pending=True, limit=30)["items"]
    return {
        "motions": [
            {
                "id": item["id"],
                "title": item["title"],
                "category": item["category"],
                "categoryLabel": item["categoryLabel"],
                "summary": item["summary"],
                "useFor": item["useFor"],
                "avoidFor": item["avoidFor"],
                "durationSeconds": item["durationSeconds"],
                "license": item["license"],
                "status": item["status"],
                "runtimeStatus": item["runtimeStatus"],
                "runtimeNote": item["runtimeNote"],
                "qualityScore": item["score"],
                "qualityDimensions": item["dimensions"],
            }
            for item in motion_context["formal"]
        ],
        "candidateMotions": [
            {
                "id": item["id"],
                "title": item["title"],
                "category": item["category"],
                "categoryLabel": item["categoryLabel"],
                "summary": item["summary"],
                "durationSeconds": item["durationSeconds"],
                "license": item["license"],
                "status": item["status"],
                "runtimeStatus": item["runtimeStatus"],
                "runtimeNote": item["runtimeNote"],
                "qualityScore": item["score"],
                "qualityDimensions": item["dimensions"],
            }
            for item in motion_context["candidates"]
        ],
        "styles": [
            {
                "id": item["id"],
                "title": item.get("titleZh") or item["title"],
                "category": item.get("category", ""),
                "prompt": item.get("prompt", ""),
                "palette": item.get("palette") or {},
                "tokens": item.get("tokens") or {},
                "font": (item.get("detail") or {}).get("font"),
                "fontCategory": (item.get("detail") or {}).get("fontCategory"),
            }
            for item in styles
        ],
        "fonts": [
            {"id": item["id"], "title": item["title"], "family": item["family"]}
            for item in fonts
        ],
        "sounds": [
            {
                "id": item["id"],
                "title": item.get("titleZh") or item["title"],
                "category": item.get("category", ""),
            }
            for item in sounds
        ],
        "bgms": [
            {
                "id": item["id"],
                "title": item["title"],
                "artist": item["artist"],
                "durationSeconds": item["durationSeconds"],
                "canUseInProject": item["canUseInProject"],
                "tags": item["tags"],
            }
            for item in bgms
        ],
        "motionQualityThreshold": QUALITY_THRESHOLD,
    }


def _build_context(
    conversation: dict[str, Any],
    reference_context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    turns = conversation.get("turns", [])[-8:]
    artifacts = conversation.get("artifacts", [])
    latest_by_kind: dict[str, Any] = {}
    for artifact in artifacts:
        latest_by_kind[artifact["kind"]] = artifact["payload"]
    latest_user_text = next(
        (
            turn["userText"]
            for turn in reversed(turns)
            if turn.get("userText")
        ),
        "",
    )
    return {
        "conversationId": conversation["id"],
        "projectId": conversation.get("projectId"),
        "recentMessages": [
            message
            for turn in turns
            for message in (
                {"role": "user", "text": turn["userText"]},
                *(
                    [{"role": "assistant", "text": turn["assistantText"]}]
                    if turn.get("assistantText")
                    else []
                ),
            )
        ],
        "currentArtifacts": latest_by_kind,
        "assets": _compact_asset_context(latest_user_text),
        "referenceVideo": reference_context or {"videos": [], "warnings": []},
        "toolProtocol": tool_protocol(),
        "constraints": {
            "maxDurationSeconds": 300,
            "supportedFps": [24, 25, 30, 50, 60],
            "supportedRatios": ["16:9", "9:16", "1:1"],
            "formalLibraryFirst": True,
            "candidatePromotionRequiresFinalApproval": True,
            "referenceVideoStyleOnly": True,
            "motionQualityThreshold": QUALITY_THRESHOLD,
            "candidateMotionsAreReferenceOnly": True,
        },
    }


def _append_event(turn_id: str, event: dict[str, Any]) -> None:
    with db() as conn:
        next_seq_row = conn.execute(
            "SELECT COALESCE(MAX(seq), 0) + 1 AS seq FROM studio_turn_events WHERE turn_id=?",
            (turn_id,),
        ).fetchone()
        conn.execute(
            """
            INSERT INTO studio_turn_events(turn_id, seq, event_type, payload_json, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                turn_id,
                int(next_seq_row["seq"]),
                str(event.get("type") or "provider.event")[:80],
                json_dumps(event.get("payload") or {}),
                now_iso(),
            ),
        )


def _store_artifact(
    conversation_id: str,
    turn_id: str,
    kind: str,
    payload: dict[str, Any],
) -> None:
    digest = hashlib.sha256(
        json.dumps(payload, ensure_ascii=False, sort_keys=True).encode("utf-8")
    ).hexdigest()
    with db() as conn:
        revision = int(
            conn.execute(
                """
                SELECT COALESCE(MAX(revision), 0) + 1 AS revision
                FROM studio_artifacts WHERE conversation_id=? AND kind=?
                """,
                (conversation_id, kind),
            ).fetchone()["revision"]
        )
        conn.execute(
            """
            INSERT INTO studio_artifacts(
              conversation_id, turn_id, kind, revision, hash, payload_json, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'draft', ?)
            """,
            (
                conversation_id,
                turn_id,
                kind,
                revision,
                digest,
                json_dumps(payload),
                now_iso(),
            ),
        )


def _provider_session_id(conversation: dict[str, Any], provider_id: str) -> str | None:
    session = conversation.get("providerSessions", {}).get(provider_id)
    if session and session.get("sessionId"):
        return str(session["sessionId"])
    if conversation.get("providerId") == provider_id:
        legacy = conversation.get("providerSessionId")
        if legacy:
            return str(legacy)
    return None


def _save_provider_session(
    conversation_id: str,
    provider_id: str,
    session_id: str | None,
) -> None:
    if not session_id:
        return
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            INSERT INTO studio_provider_sessions(
              conversation_id, provider_id, session_id, updated_at
            ) VALUES (?, ?, ?, ?)
            ON CONFLICT(conversation_id, provider_id) DO UPDATE SET
              session_id=excluded.session_id,
              updated_at=excluded.updated_at
            """,
            (conversation_id, provider_id, session_id, stamp),
        )


def _run_turn_worker(turn_id: str, conversation_id: str) -> None:
    conversation = get_conversation(conversation_id)
    if not conversation:
        return
    turn_row = next(
        (item for item in conversation.get("turns", []) if item["id"] == turn_id),
        None,
    )
    if not turn_row:
        return
    try:
        provider = get_provider(turn_row["providerId"])

        def on_event(event: dict[str, Any]) -> None:
            _append_event(turn_id, event)

        reference_context = prepare_reference_context(
            turn_row["userText"],
            on_event,
        )
        context = _build_context(conversation, reference_context)
        with db() as conn:
            conn.execute(
                """
                UPDATE studio_turns SET status='running', updated_at=? WHERE id=?
                """,
                (now_iso(), turn_id),
            )
        provider_session_id = turn_row.get("providerSessionId")
        tool_results: list[dict[str, Any]] = []
        max_tool_rounds = int(
            context.get("toolProtocol", {}).get("maxToolRounds") or 4
        )
        result = None
        parsed: CreativeTurnOutput | None = None
        budget_exhausted = False
        for tool_round in range(max_tool_rounds + 2):
            if tool_results:
                context["toolResults"] = tool_results
                context["toolRound"] = tool_round
            if budget_exhausted:
                context["toolPolicy"] = {
                    "toolsAllowed": False,
                    "instruction": (
                        "工具调用轮次已达上限，请基于已有检索结果直接返回 creative_plan，"
                        "不要再次请求工具；信息不足的部分写进 assumptions 和 warnings。"
                    ),
                }
            if _turn_cancel_events.get(turn_id) and _turn_cancel_events[turn_id].is_set():
                raise ProviderCancelled("回合已取消")
            result = provider.run_turn(
                user_text=turn_row["userText"],
                context=context,
                model_id=turn_row["modelId"],
                provider_session_id=provider_session_id,
                on_event=on_event,
                cancel_event=_turn_cancel_events.get(turn_id),
            )
            provider_session_id = result.provider_session_id or provider_session_id
            _save_provider_session(
                conversation_id,
                turn_row["providerId"],
                provider_session_id,
            )
            raw = _parse_json_object(result.text)
            if raw.get("responseType") != "tool_requests":
                parsed = CreativeTurnOutput.model_validate(raw)
                break
            if tool_round >= max_tool_rounds:
                if budget_exhausted:
                    raise RuntimeError("Agent 工具调用轮次超过上限")
                budget_exhausted = True
                _append_event(
                    turn_id,
                    {
                        "type": "agent.tool_budget_exhausted",
                        "payload": {
                            "message": (
                                f"工具调用轮次已达 {max_tool_rounds} 轮上限，"
                                "要求 Agent 基于现有结果直接出计划。"
                            ),
                        },
                    },
                )
                continue
            requested = CreativeToolRequestOutput.model_validate(raw)
            _append_event(
                turn_id,
                {
                    "type": "agent.tool_requests",
                    "payload": {
                        "message": requested.assistantMessage
                        or f"请求 {len(requested.toolRequests)} 个素材工具",
                        "tools": [
                            request.model_dump()
                            for request in requested.toolRequests
                        ],
                    },
                },
            )
            for request in requested.toolRequests:
                try:
                    tool_result = execute_agent_tool(
                        request.name,
                        request.arguments,
                    )
                    tool_results.append(
                        {
                            "name": request.name,
                            "arguments": request.arguments,
                            "ok": True,
                            "result": tool_result,
                        }
                    )
                    _append_event(
                        turn_id,
                        {
                            "type": "agent.tool_result",
                            "payload": {
                                "message": f"工具完成：{request.name}",
                                "name": request.name,
                                "ok": True,
                            },
                        },
                    )
                except Exception as exc:
                    tool_results.append(
                        {
                            "name": request.name,
                            "arguments": request.arguments,
                            "ok": False,
                            "error": str(exc)[:1000],
                        }
                    )
                    _append_event(
                        turn_id,
                        {
                            "type": "agent.tool_result",
                            "payload": {
                                "message": f"工具失败：{request.name}",
                                "name": request.name,
                                "ok": False,
                                "error": str(exc)[:500],
                            },
                        },
                    )
        if result is None or parsed is None:
            raise RuntimeError("Provider 没有返回可采用的创作计划")
        if budget_exhausted:
            budget_note = (
                f"工具调用轮次已达 {max_tool_rounds} 轮上限，计划基于已有检索结果生成。"
            )
            if budget_note not in parsed.warnings:
                parsed.warnings.append(budget_note)
        reference_videos = reference_context.get("videos") or []
        if reference_videos:
            parsed.project.referenceVideoIds = list(
                dict.fromkeys(
                    [
                        *(parsed.project.referenceVideoIds or []),
                        *[
                            int(item["id"])
                            for item in reference_videos
                            if item.get("id")
                        ],
                    ]
                )
            )
            if not parsed.project.referenceStyleSummary:
                parsed.project.referenceStyleSummary = str(
                    reference_videos[0]
                    .get("analysis", {})
                    .get("visualStyle", "")
                )[:1000]
        for warning in reference_context.get("warnings") or []:
            if warning not in parsed.warnings:
                parsed.warnings.append(str(warning)[:500])
        payload = parsed.model_dump()
        _store_artifact(conversation_id, turn_id, "creative-turn", payload)
        _store_artifact(conversation_id, turn_id, "brief", payload["project"])
        _store_artifact(conversation_id, turn_id, "script", payload["script"])
        _store_artifact(conversation_id, turn_id, "storyboard", payload["storyboard"])
        stamp = now_iso()
        with db() as conn:
            conn.execute(
                """
                UPDATE studio_turns
                SET status='succeeded', assistant_text=?, provider_session_id=?,
                    usage_json=?, updated_at=?, finished_at=?
                WHERE id=?
                """,
                (
                    parsed.assistantMessage,
                    provider_session_id,
                    json_dumps(result.usage),
                    stamp,
                    stamp,
                    turn_id,
                ),
            )
            conn.execute(
                """
                UPDATE studio_conversations
                SET provider_session_id=COALESCE(?, provider_session_id),
                    title=CASE WHEN title='新创作' THEN ? ELSE title END,
                    updated_at=?
                WHERE id=?
                """,
                (
                    provider_session_id,
                    parsed.project.title[:120] or "新创作",
                    stamp,
                    conversation_id,
                ),
            )
    except ProviderCancelled:
        stamp = now_iso()
        with db() as conn:
            conn.execute(
                """
                UPDATE studio_turns
                SET status='cancelled', updated_at=?, finished_at=?
                WHERE id=?
                """,
                (stamp, stamp, turn_id),
            )
            conn.execute(
                "UPDATE studio_conversations SET updated_at=? WHERE id=?",
                (stamp, conversation_id),
            )
    except Exception as exc:
        stamp = now_iso()
        with db() as conn:
            conn.execute(
                """
                UPDATE studio_turns
                SET status='failed', error=?, updated_at=?, finished_at=?
                WHERE id=?
                """,
                (str(exc)[:2000], stamp, stamp, turn_id),
            )
            conn.execute(
                "UPDATE studio_conversations SET updated_at=? WHERE id=?",
                (stamp, conversation_id),
            )
    finally:
        with _turn_cancel_lock:
            _turn_cancel_events.pop(turn_id, None)


def start_turn(
    conversation_id: str,
    *,
    message: str,
    provider_id: str,
    model_id: str,
) -> dict[str, Any]:
    conversation = get_conversation(conversation_id)
    if not conversation:
        raise KeyError(conversation_id)
    if any(turn["status"] in {"queued", "running"} for turn in conversation["turns"]):
        raise ValueError("当前会话已有正在执行的回合")
    if not message.strip():
        raise ValueError("请输入本轮需求")
    provider = get_provider(provider_id)
    if not provider.descriptor.available:
        raise ValueError(provider.descriptor.detail or "Provider 不可用")
    model_ids = {model.id for model in provider.descriptor.models}
    if model_id not in model_ids:
        raise ValueError("所选模型不属于当前 Provider")
    provider_session_id = _provider_session_id(conversation, provider_id)
    turn_id = uuid.uuid4().hex
    stamp = now_iso()
    seq = int(conversation["turnCount"]) + 1
    with db() as conn:
        conn.execute(
            """
            INSERT INTO studio_turns(
              id, conversation_id, seq, user_text, status, provider_id, model_id,
              provider_session_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'queued', ?, ?, ?, ?, ?)
            """,
            (
                turn_id,
                conversation_id,
                seq,
                message[:20000],
                provider_id,
                model_id,
                provider_session_id,
                stamp,
                stamp,
            ),
        )
        conn.execute(
            """
            UPDATE studio_conversations
            SET provider_id=?, model_id=?, turn_count=?, updated_at=?
            WHERE id=?
            """,
            (provider_id, model_id, seq, stamp, conversation_id),
        )
    with _turn_cancel_lock:
        _turn_cancel_events[turn_id] = threading.Event()
    thread = threading.Thread(
        target=_run_turn_worker,
        args=(turn_id, conversation_id),
        name=f"pmh-agent-{turn_id[:8]}",
        daemon=True,
    )
    thread.start()
    updated = get_conversation(conversation_id)
    turn = next(item for item in updated["turns"] if item["id"] == turn_id)
    return {"turn": turn, "conversation": updated}


def cancel_turn(conversation_id: str, turn_id: str) -> dict[str, Any]:
    conversation = get_conversation(conversation_id)
    if not conversation:
        raise KeyError(conversation_id)
    turn = next((item for item in conversation["turns"] if item["id"] == turn_id), None)
    if not turn:
        raise KeyError(turn_id)
    if turn["status"] not in {"queued", "running"}:
        raise ValueError("该回合已经结束")
    with _turn_cancel_lock:
        event = _turn_cancel_events.get(turn_id)
        if event is None:
            event = threading.Event()
            _turn_cancel_events[turn_id] = event
        event.set()
    return get_conversation(conversation_id)


def _rebuild_plan_from_storyboard(
    project: dict[str, Any],
    *,
    script: dict[str, Any],
    storyboard: dict[str, Any],
) -> dict[str, Any]:
    plan = json_loads(json.dumps(project["plan"]), {})
    script_payload = {
        "sections": [
            section.model_dump() if isinstance(section, ScriptSection) else dict(section)
            for section in script.get("sections", [])
        ]
    }
    storyboard_payload = {
        "scenes": [
            scene.model_dump() if isinstance(scene, StoryboardScene) else dict(scene)
            for scene in storyboard.get("scenes", [])
        ]
    }
    requested = CreativeTurnOutput(
        assistantMessage="materialize",
        readyToPlan=True,
        questions=[],
        project=ProjectDraft.model_validate(project["brief"]),
        script=script_payload,
        storyboard=storyboard_payload,
        assumptions=[],
        warnings=[],
    )
    scenes_input = requested.storyboard["scenes"]
    if not scenes_input:
        return project
    script_sections = script_payload["sections"]

    def display_body(index: int, scene: StoryboardScene) -> str:
        section = (
            script_sections[index]
            if index < len(script_sections)
            else {}
        )
        on_screen = str(section.get("onScreenText") or "").strip()
        headline_key = re.sub(r"\s+", "", scene.headline)
        lines = [part.strip() for part in on_screen.splitlines() if part.strip()]
        remaining: list[str] = []
        matched_headline = False
        prefix = ""
        for line in lines:
            if not matched_headline:
                candidate = prefix + re.sub(r"\s+", "", line)
                if candidate == headline_key:
                    matched_headline = True
                    prefix = candidate
                    continue
                if headline_key.startswith(candidate):
                    prefix = candidate
                    continue
            remaining.append(line)
        display = " · ".join(remaining if matched_headline else lines).strip()
        if display:
            return display[:180]
        fallback = re.split(r"[。！？!?；;]", scene.body, maxsplit=1)[0].strip()
        return (fallback or scene.body)[:180]

    duration_ms = requested.project.durationSeconds * 1000
    raw_total = sum(scene.durationSeconds for scene in scenes_input)
    durations: list[int] = []
    remaining = duration_ms
    for index, scene in enumerate(scenes_input):
        if index == len(scenes_input) - 1:
            value = remaining
        else:
            value = max(500, round(duration_ms * scene.durationSeconds / raw_total))
            remaining -= value
        durations.append(max(1, value))
    motion_snapshots = {
        item["id"]: item for item in plan.get("motions", []) if item.get("id")
    }
    scenes: list[dict[str, Any]] = []
    cursor = 0
    for index, scene in enumerate(scenes_input):
        motion = motion_snapshots.get(scene.motionId) if scene.motionId else None
        if motion is None and motion_snapshots:
            fallback = plan["motions"][index % len(plan["motions"])]
            motion = motion_snapshots.get(fallback["id"])
        native_motion = bool(
            motion
            and motion.get("runtimeMode") == "native"
            and motion.get("runtimeEntry")
        )
        scenes.append(
            {
                "id": f"scene-{index + 1}",
                "kind": scene.sceneKind,
                "startMs": cursor,
                "durationMs": durations[index],
                "eyebrow": f"{index + 1:02d}",
                "headline": scene.headline,
                "body": display_body(index, scene),
                "direction": scene.body,
                "motionId": motion["id"] if motion else None,
                "motionTitle": motion["title"] if motion else None,
                "motionCategory": motion.get("category", "") if motion else "",
                "motionQualityScore": motion.get("qualityScore") if motion else None,
                "motionRuntimeStatus": (
                    motion.get("runtimeStatus") if motion else None
                ),
                "nativeMotionId": motion["id"] if native_motion else None,
                "nativeMotionKey": (
                    runtime_key(motion["id"]) if native_motion else ""
                ),
                "nativeMotionEntry": (
                    motion.get("runtimeEntry", "") if native_motion else ""
                ),
                "nativeMotionExport": (
                    motion.get("runtimeExport", "") if native_motion else ""
                ),
            }
        )
        cursor += durations[index]
    plan["scenes"] = scenes
    plan["script"] = script_payload
    plan["storyboard"] = storyboard_payload
    plan_hash = hashlib.sha256(
        json.dumps(
            {key: value for key, value in plan.items() if key != "planHash"},
            ensure_ascii=False,
            sort_keys=True,
        ).encode("utf-8")
    ).hexdigest()
    plan["planHash"] = plan_hash
    revision = int(project["revision"]) + 1
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            UPDATE studio_projects
            SET plan_json=?, revision=?, status='planned', updated_at=?
            WHERE id=?
            """,
            (json_dumps(plan), revision, stamp, project["id"]),
        )
        conn.execute(
            """
            INSERT INTO studio_revisions(project_id, revision, reason, brief_json, plan_json, created_at)
            VALUES (?, ?, 'agent-plan', ?, ?, ?)
            """,
            (
                project["id"],
                revision,
                project["brief_json"]
                if "brief_json" in project
                else json_dumps(project["brief"]),
                json_dumps(plan),
                stamp,
            ),
        )
    return get_project(project["id"]) or project


def materialize_turn(conversation_id: str, turn_id: str) -> dict[str, Any]:
    conversation = get_conversation(conversation_id)
    if not conversation:
        raise KeyError(conversation_id)
    artifact = next(
        (
            item
            for item in reversed(conversation["artifacts"])
            if item["turnId"] == turn_id and item["kind"] == "creative-turn"
        ),
        None,
    )
    if not artifact:
        raise ValueError("该回合还没有可采用的计划")
    payload = CreativeTurnOutput.model_validate(artifact["payload"])
    if not payload.readyToPlan or payload.questions:
        raise ValueError("计划仍有待确认的问题")
    project = create_project(
        payload.project.model_dump(),
        actor="agent",
        scene_count_override=len(payload.storyboard["scenes"]),
    )
    project = _rebuild_plan_from_storyboard(
        project,
        script=payload.script,
        storyboard=payload.storyboard,
    )
    with db() as conn:
        conn.execute(
            """
            UPDATE studio_conversations
            SET project_id=?, status='materialized', updated_at=?
            WHERE id=?
            """,
            (project["id"], now_iso(), conversation_id),
        )
    log_activity(
        "agent",
        "materialize",
        actor="user",
        target_id=project["id"],
        message=f"Agent 计划进入动效项目：{project['title']}",
        meta={"conversationId": conversation_id, "turnId": turn_id},
    )
    return {
        "project": project,
        "conversation": get_conversation(conversation_id),
    }


def provider_catalog() -> dict[str, Any]:
    return {
        "providers": list_providers(),
        "defaults": agent_defaults(),
    }
