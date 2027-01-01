"""Project-scoped chat requests, durable follow-ups, and browser stream notifications."""
from __future__ import annotations

import asyncio
import difflib
import json
import math
import os
import re
import shutil
import tempfile
import threading
import uuid
from pathlib import Path
from typing import Any

from ..db import db, json_dumps, json_loads, now_iso
from . import creation_categories as categories, hyperframes_worker, video_specs, workspace as ws
from .background_music import WORKSPACE_MUSIC_RULE

_subscribers: dict[str, set[tuple[asyncio.AbstractEventLoop, asyncio.Event]]] = {}
_lock = threading.Lock()


def subscribe(project_id: str) -> tuple[asyncio.AbstractEventLoop, asyncio.Event]:
    entry = (asyncio.get_running_loop(), asyncio.Event())
    with _lock:
        _subscribers.setdefault(project_id, set()).add(entry)
    return entry


def unsubscribe(project_id: str, entry: tuple[asyncio.AbstractEventLoop, asyncio.Event]) -> None:
    with _lock:
        entries = _subscribers.get(project_id)
        if entries:
            entries.discard(entry)
            if not entries:
                _subscribers.pop(project_id, None)


def signal_project(project_id: str) -> None:
    with _lock:
        subscribers = tuple(_subscribers.get(project_id, ()))
    for loop, event in subscribers:
        try:
            loop.call_soon_threadsafe(event.set)
        except RuntimeError:
            unsubscribe(project_id, (loop, event))


def queue_items(project_id: str) -> list[dict[str, Any]]:
    with db() as conn:
        items = conn.execute("SELECT * FROM workspace_queue WHERE project_id=? ORDER BY rowid", (project_id,))
        return [dict(id=row["id"], createdAt=row["created_at"], **json_loads(row["payload_json"], {})) for row in items]


def _send(project_id: str, payload: dict, queued_id: str | None = None) -> dict:
    context = dict(payload.get("attachments") or {})
    revision = ws.current_revision(project_id)
    if revision:
        context["revision"] = revision["id"]
    return ws.start_workspace_turn(
        project_id, message=payload["message"], model_id=payload.get("modelId"),
        permission=payload.get("permission"), attachments=context, queued_id=queued_id,
    )


@ws._editable
def enqueue(project_id: str, payload: dict) -> dict:
    project = ws.get_workspace(project_id)
    if not project:
        raise KeyError(project_id)
    if not project["running"] and not project["queue"]:
        raise ValueError("当前回合已经结束，请确认后重新发送")
    if payload.get("permission") == "full" and project["permission"] != "full":
        raise ValueError("请在当前回合结束后显式切换完全访问")
    if not payload["message"].strip() or len(project["queue"]) >= 20:
        raise ValueError("请输入消息，队列最多支持 20 条")
    payload["attachments"] = validate_context(project_id, payload.get("attachments") or {})
    with db() as conn:
        conn.execute("INSERT INTO workspace_queue VALUES (?,?,?,?)",
                     (uuid.uuid4().hex, project_id, json_dumps(payload), now_iso()))
    signal_project(project_id)
    return ws.get_workspace(project_id)


@ws._editable
def change_queue(project_id: str, entry_id: str, action: str, message: str = "", turn_id: str = "") -> dict:
    from . import workspace_agent
    entry = next((i for i in queue_items(project_id) if i["id"] == entry_id), None)
    if not entry:
        raise KeyError(entry_id)
    if action == "send":
        return _send(project_id, entry, entry_id)
    if action == "steer":
        workspace_agent.steer_turn(project_id, turn_id, entry["message"], entry["attachments"],
                                   sent_at=entry["createdAt"])
    elif action == "edit":
        if not message.strip():
            raise ValueError("消息不能为空")
        entry["message"] = message.strip()
        entry.pop("id")
        entry.pop("createdAt")
    elif action != "delete":
        raise ValueError("无效队列操作")
    with db() as conn:
        if action == "edit":
            conn.execute("UPDATE workspace_queue SET payload_json=? WHERE id=?", (json_dumps(entry),entry_id))
        else:
            conn.execute("DELETE FROM workspace_queue WHERE id=?", (entry_id,))
    signal_project(project_id)
    return ws.get_workspace(project_id)


@ws._serialized
def advance_queue(project_id: str, completed_id: str) -> None:
    with db() as conn:
        last = conn.execute("SELECT id,status FROM workspace_turns WHERE project_id=? ORDER BY seq DESC LIMIT 1",
                            (project_id,)).fetchone()
    if not last or last["id"] != completed_id or last["status"] != "succeeded":
        return
    items = queue_items(project_id)
    if items:
        # Do not let queued follow-ups silently continue past the sample review.
        if ws.get_workspace(project_id)["sampleSeconds"]:
            return
        try:
            _send(project_id, items[0], items[0]["id"])
        except (KeyError, ValueError, OSError) as exc:
            ws.append_turn_event(completed_id, "queue.error", {"message": str(exc)})


def prompt_reply(row: dict, decision: str, response: dict) -> dict | None:
    method = row["method"]
    params = json_loads(row["payload_json"], {})
    if method == "item/tool/requestUserInput":
        if decision != "accept":
            return {"answers": {}}
        answers = {}
        for q in params.get("questions", []):
            value = response.get(q["id"])
            values = value if isinstance(value, list) else [value]
            if not values or not all(isinstance(v, str) and v.strip() for v in values):
                raise ValueError("请回答全部问题")
            allowed = {o["label"] for o in q.get("options") or [] if o.get("label")}
            if allowed and not q.get("isOther") and any(v not in allowed for v in values):
                raise ValueError("请选择可用选项")
            if len(values) > 1 and not q.get("multiSelect"):
                raise ValueError("该问题只允许选择一项")
            answers[q["id"]] = {"answers": values}
        return {"answers": answers}
    if method == "mcpServer/elicitation/request":
        action = decision if decision in ("accept", "decline", "cancel") else "decline"
        content = None
        if action == "accept" and params.get("mode") != "url":
            schema = params.get("requestedSchema") or {}
            content = {k: v for k, v in response.items() if k in schema.get("properties", {})}
            if any(k not in content or content[k] == "" for k in schema.get("required", [])):
                raise ValueError("请填写 MCP 请求的必填项")
        return {"action": action, "content": content}
    return None


def skills(project_id: str | None = None) -> dict[str, str]:
    from . import workspace_agent
    reported = workspace_agent.catalog(project_id).get("skills") if project_id else None
    if reported is not None:
        return {s["name"]: s["path"] for s in reported}
    home = workspace_agent.connection_home()
    roots = [home / "skills", Path.home() / ".agents" / "skills"]
    if project_id:
        roots.insert(0, ws.workspace_dir(project_id) / ".agents" / "skills")
    found = {}
    for root in roots:
        for pattern in ("*/SKILL.md", "*/*/SKILL.md"):
            for path in sorted(root.glob(pattern)):
                if path.is_file():
                    found.setdefault(path.parent.name, str(path))
    return found


def context_catalog(project_id: str) -> dict:
    from . import workspace_agent
    root = ws.workspace_dir(project_id)
    if not root.is_dir() or not ws.current_revision(project_id):
        raise KeyError(project_id)
    names = []
    for directory, children, files in os.walk(root):
        children[:] = sorted(d for d in children if not d.startswith(".") and d not in {"node_modules","__pycache__"})
        for name in sorted(files):
            path = Path(directory) / name
            if name.startswith(".") or path.is_symlink():
                continue
            names.append(path.relative_to(root).as_posix())
        if len(names) >= 2000:
            break
    return {**workspace_agent.catalog(project_id), "files": names[:2000], "skills": sorted(skills(project_id))}


def attachment_path(project_id: str, name: str) -> Path:
    if not re.fullmatch(r"[0-9a-f]{32}-[^/\\\x00]{1,160}", name):
        raise ValueError("附件名称无效")
    base = ws.project_dir(project_id) / "attachments"
    path = base / name
    if path.is_symlink() or not path.is_file() or base.is_symlink():
        raise ValueError("附件不存在，请重新添加")
    return path


@ws._editable
def upload(project_id: str, filename: str, source) -> dict:
    if not ws.current_revision(project_id):
        raise KeyError(project_id)
    base = ws.project_dir(project_id) / "attachments"
    base.mkdir(exist_ok=True)
    if base.is_symlink():
        raise ValueError("附件目录无效")
    name = re.sub(r'[^\w.\- ()]+', "_", Path(filename).name) or "file"
    name = name.encode()[:160].decode(errors="ignore")
    target = base / (uuid.uuid4().hex + "-" + name)
    try:
        with target.open("xb") as out:
            while block := source.read(1024 * 1024):
                if out.tell() + len(block) > 64 * 1024 * 1024:
                    raise ValueError("每个附件不能超过 64 MB")
                out.write(block)
        if not target.stat().st_size:
            raise ValueError("附件为空")
        if target.suffix.lower() in (".jpg",".jpeg",".webp",".png",".gif"):
            from PIL import Image
            with Image.open(target) as image:
                image.verify()
        return attachment_info(project_id, target.name)
    except Exception:
        target.unlink(missing_ok=True)
        raise


def attachment_info(project_id: str, name: str) -> dict:
    path = attachment_path(project_id, name)
    return {"id": name, "name": name[33:], "image": path.suffix.lower() in (".jpg",".jpeg",".webp",".png",".gif"),
            "url": f"/api/workspaces/{project_id}/attachments/{name}"}


@ws._editable
def frame(project_id: str, revision_id: str, seconds: float, x: float | None = None, y: float | None = None) -> dict:
    if not math.isfinite(seconds) or seconds < 0 or seconds > 86400:
        raise ValueError("时间点无效")
    ws._load_manifest(project_id, revision_id)
    root = ws.project_dir(project_id)
    with tempfile.TemporaryDirectory(dir=root/"artifacts") as tmp:
        result = hyperframes_worker.snapshot(root / "preview" / revision_id, tmp, at=[seconds])
        image = next(Path(tmp).glob("*.png"), None)
        if not result.get("ok") or not image:
            raise ValueError("截帧失败，请检查预览服务")
        if x is not None and y is not None:
            from PIL import Image, ImageDraw
            with Image.open(image) as source:
                canvas = source.convert("RGB")
            draw = ImageDraw.Draw(canvas)
            radius = max(8, round(min(canvas.size)*0.018))
            px,py = x*canvas.width,y*canvas.height
            for r,color in [(radius+2,"white"),(radius,"#ff522c"),(radius-3,"white")]:
                draw.ellipse((px-r,py-r,px+r,py+r),outline=color,width=3)
            canvas.save(image)
        with image.open("rb") as stream:
            return upload(project_id, f"{revision_id.split('-')[0]}-{seconds:.3f}s.png", stream)


def validate_context(project_id: str, data: dict) -> dict:
    result = {"revision": str(data.get("revision") or "")[:90]}
    for key in ("files", "skills", "attachments", "points"):
        values = data.get(key, [])
        if not isinstance(values, list) or len(values)>20:
            raise ValueError("附件格式错误或超过 20 条")
        result[key] = values
    result["attachments"] = [attachment_info(project_id,str(item.get("id") if isinstance(item,dict) else item)) for item in result["attachments"]]
    root = ws.workspace_dir(project_id).resolve()
    for name in result["files"]:
        if not isinstance(name,str) or not (root/name).resolve().is_relative_to(root) or not (root/name).is_file():
            raise ValueError("引用文件已不存在或不在工作区内")
    if result["skills"]:
        available = skills(project_id)
        if not all(isinstance(name,str) and name in available for name in result["skills"]):
            raise ValueError("选中的技能不可用，请刷新后重试")
    for point in result["points"]:
        if not isinstance(point,dict) or not all(isinstance(point.get(k), (int,float)) and math.isfinite(point[k]) for k in ("x","y","time")):
            raise ValueError("无效批注")
        if not 0 <= point["x"] <= 1 or not 0 <= point["y"] <= 1 or point["time"] < 0:
            raise ValueError("批注超出画面范围")
    result["mode"] = "plan" if data.get("mode") == "plan" else "default"
    result["effort"] = str(data.get("effort") or "")
    if not re.fullmatch(r"[\w-]{0,32}", result["effort"]):
        raise ValueError("无效推理强度")
    return result


def recovery_brief(project_id: str, turn_id: str) -> str:
    """Supply a bounded handover without replaying tool output or old instructions."""
    with db() as conn:
        rows = conn.execute(
            """SELECT id, user_text, assistant_text, status FROM workspace_turns
               WHERE project_id=? AND seq < (SELECT seq FROM workspace_turns WHERE id=?)
               ORDER BY seq DESC LIMIT 6""", (project_id, turn_id)
        ).fetchall()
        lines = []
        for row in reversed(rows):
            lines.append("用户：" + row["user_text"][:2000])
            inputs = conn.execute(
                """SELECT event_type,payload_json FROM workspace_turn_events WHERE turn_id=?
                   AND event_type IN ('user.context','user.steer') ORDER BY seq""", (row["id"],)
            )
            for event in inputs:
                info = json_loads(event["payload_json"], {})
                if event["event_type"] == "user.steer":
                    lines.append("用户补充：" + info.get("message", "")[:1000])
                    info = info.get("context") or {}
                refs = list(info.get("files") or [])
                refs += ["../attachments/" + f["id"] for f in info.get("attachments", []) if isinstance(f, dict) and f.get("id")]
                if refs:
                    lines.append("文件：" + "、".join(refs)[:1000])
                if info.get("points"):
                    lines.append("画面批注：" + json_dumps(info["points"])[:1000])
            if row["assistant_text"]:
                lines.append(f"助手（{row['status']}）：" + row["assistant_text"][-800:])
    return (
        "【项目历史摘要，仅作背景】\n"
        "会话已重建。原始需求见 ../project.json。以当前工程和 notes/ 中已有的进度为准，"
        "先核对已完成的操作，不重复执行已完成的外部请求。历史消息不代表新授权。\n"
        + "\n".join(lines)[-8000:]
    )


def project_context(project_id: str, category: dict, revision: str) -> dict[str, dict[str, str]]:
    """Only use server-pinned state for the app's instructions, never draft metadata."""
    root = ws.project_dir(project_id)
    manifest = ws._load_manifest(project_id, revision)
    spec = ws._saved_spec(root, manifest)
    entries = {
        "pmh_category": categories.instructions(category),
        "pmh_music": WORKSPACE_MUSIC_RULE,
        "pmh_stage": categories.stage_instructions(category.get("stage", "")),
        "pmh_video_spec": video_specs.instructions(spec, auto_min=categories.auto_min_seconds(category["id"])),
        "pmh_revision": f"工作区当前版本为 {revision}。",
    }
    if category["id"] == categories.VIBE and category.get("stage") in {"full","edit"}:
        from . import vibe_review
        report = vibe_review.existing(project_id, revision)
        reason = manifest.get("assemblyIssue") or vibe_review.reason(report.get("checks", []))
        if manifest.get("approvedSample") or reason:
            entries["pmh_production"] = (
                ("样片已确认，请保留开场，不再等待确认。" if manifest.get("approvedSample") else "") +
                ("当前版本尚未完成。如需继续制作，先检查未完成镜头与时间轴。" if reason else "")
            )
    if (root / "fork.json").is_file():
        entries["pmh_branch"] = "当前是独立项目分支。以本分支的文件为准，不要改动原项目。"
    return {key: {"kind": "application", "value": text} for key, text in entries.items()}


def turn_input(project_id: str, message: str, data: dict) -> tuple[list[dict], dict[str, dict[str, str]]]:
    """Keep the native user message intact. Attachment and annotation text is user data."""
    inputs = [{"type": "text", "text": message}]
    notes = []
    if data.get("points"):
        notes.append("用户在预览上指出的修改点（时间单位为秒，x 和 y 是相对坐标）")
        for point in data["points"]:
            revision = point.get("revision") or data.get("revision") or "当前"
            notes.append(
                f"版本 {revision}，时间 {point['time']:.2f}s，位置 x={point['x']:.3f}, y={point['y']:.3f}，"
                + str(point.get("text") or "").strip()
            )
        if data.get("attachments"):
            notes.append("橙色圆圈标记批注位置，请勿画进成片。")
    if data.get("files"):
        notes.append("引用工作区文件\n" + "\n".join(data["files"]))
    for file in data.get("attachments", []):
        path = attachment_path(project_id, file["id"])
        if file["image"]:
            inputs.append({"type": "localImage", "path": str(path)})
        else:
            notes.append("附件 " + str(path))
    if data.get("skills"):
        available = skills(project_id)
        for name in data["skills"]:
            if name not in available:
                raise ValueError(f"技能已不可用 · {name}")
            inputs.append({"type":"skill", "name":name, "path":available[name]})
    selection = {}
    if notes:
        selection["pmh_selection"] = {"kind": "untrusted", "value": "\n".join(notes)}
    return inputs, selection


def file_diff(project_id: str, before: str, after: str, name: str) -> dict:
    root = ws.project_dir(project_id)
    def read(rev: str) -> list[str]:
        entry = ws._load_manifest(project_id, rev)["files"].get(name)
        if not entry:
            return []
        if entry["size"] > 512 * 1024:
            raise ValueError("文件太大，无法显示文本差异")
        raw = ws._object_path(root,entry["sha256"]).read_bytes()
        if b"\x00" in raw:
            raise ValueError("二进制文件无法显示文本差异")
        return raw.decode("utf-8").splitlines(keepends=True)
    diff = difflib.unified_diff(read(before), read(after), fromfile=before+"/"+name, tofile=after+"/"+name)
    return {"diff":"".join(diff)[:180000]}


@ws._editable
def fork_project(project_id: str, turn_id: str) -> dict:
    ws._require_idle(project_id)
    with db() as conn:
        row = conn.execute("SELECT * FROM workspace_turns WHERE project_id=? AND id=? AND status='succeeded'",
                           (project_id,turn_id)).fetchone()
    if not row or not row["result_revision"] or not row["thread_id"] or not row["turn_id"]:
        raise ValueError("只能从已完成的对话创建分支")
    manifest = ws._load_manifest(project_id, row["result_revision"])
    parent = ws.project_dir(project_id)
    project = ws.get_workspace(project_id)
    spec = ws._saved_spec(parent, manifest)
    branch = ws.create_workspace({"title":project["title"][:108]+" · 分支","permission":"auto",
                                  "categoryId": project["categoryId"], **spec}, inherit_category=True)
    child = ws.project_dir(branch["id"])
    try:
        ws._materialize_manifest(parent, manifest, child/"workspace")
        for name in ("notes", "submissions", "assets"):
            (child / "workspace" / name).mkdir(exist_ok=True)
        for name in ("reference", "attachments"):
            if (parent/name).is_dir():
                shutil.copytree(parent/name,child/name,dirs_exist_ok=True)
        info = {"projectId":project_id,"title":project["title"],"turnId":row["turn_id"],
                "threadId":row["thread_id"],"revision":row["result_revision"]}
        with db() as conn:
            history = conn.execute(
                """SELECT t.user_text, t.assistant_text, t.category_json, t.status, t.created_at,
                          t.finished_at, t.duration_ms, e.payload_json
                   FROM workspace_turns t LEFT JOIN workspace_turn_events e
                     ON e.turn_id=t.id AND e.seq=1 AND e.event_type='user.context'
                   WHERE t.project_id=? AND t.seq<=? ORDER BY t.seq DESC LIMIT 60""", (project_id,row["seq"])
            ).fetchall()
        info["history"] = [
            {"user": t["user_text"], "assistant": t["assistant_text"], "category": json_loads(t["category_json"]),
             "sentAt": json_loads(t["payload_json"], {}).get("sentAt") or t["created_at"],
             "createdAt": t["created_at"], "finishedAt": t["finished_at"],
             "durationMs": t["duration_ms"], "status": t["status"]}
            for t in reversed(history)
        ]
        (child/"fork.json").write_text(json_dumps(info), encoding="utf-8")
        ws.create_snapshot(branch["id"], reason="fork", force=True, fork_sample=manifest.get("sampleSeconds"),
                           fork_draft=bool(manifest.get("sampleDraft")), fork_issue=manifest.get("assemblyIssue", ""))
        return ws.get_workspace(branch["id"])
    except Exception:
        ws.delete_workspace(branch["id"])
        raise
