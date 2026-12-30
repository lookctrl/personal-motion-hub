import hashlib
import json
import os
import shutil
import subprocess
import threading
import time
import uuid
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import app
from backend.config import DB_PATH, STUDIO_DIR, STUDIO_OUTPUT_DIR
from backend.db import db
from backend.providers.base import (
    CreativeAgentProvider,
    ProviderCancelled,
    ProviderCapabilities,
    ProviderDescriptor,
    ProviderModel,
    ProviderTurnResult,
)
from backend.services import agent_studio
from backend.services import studio as studio_service
from backend.services.background_music import create_background_music
from backend.services.studio import build_plan, create_project, recover_final_reviews
from backend.services.works import publish_work


# Exercise the historical API for migration fixtures only. Production routes
# are read-only and have separate contract tests in test_workspace.py.
pytestmark = pytest.mark.usefixtures("legacy_writer")


def _catalog_ready() -> bool:
    return DB_PATH.is_file()


def test_studio_plan_is_structured_and_reproducible():
    if not _catalog_ready():
        return
    brief, plan = build_plan(
        {
            "title": "可复现动效",
            "prompt": "做一条知识讲解短片。先说清问题，再展示素材、计划和渲染三个步骤。最后强调每一帧都有来源。",
            "recipeKey": "explainer",
            "aspectRatio": "16:9",
            "durationSeconds": 12,
            "soundEnabled": False,
        }
    )
    assert brief["recipeKey"] == "explainer"
    assert plan["schema"] == "pmh.motion-plan.v1"
    assert plan["width"] == 1280 and plan["height"] == 720
    assert plan["fps"] == 30
    assert 3 <= len(plan["scenes"]) <= 5
    assert sum(scene["durationMs"] for scene in plan["scenes"]) == 12000
    assert plan["palette"]["accent"].startswith("#")
    assert plan["briefHash"]
    assert plan["motions"] == [] or all(item["id"] for item in plan["motions"])


def test_studio_derives_a_clean_title():
    if not _catalog_ready():
        return
    brief, _ = build_plan(
        {
            "prompt": "做一条 10 秒知识讲解动效，先说清问题，再展示素材、计划和渲染三个步骤。",
            "recipeKey": "explainer",
            "durationSeconds": 10,
        }
    )
    assert brief["title"] == "知识讲解动效"


def test_studio_accepts_resolution_and_frame_rate():
    if not _catalog_ready():
        return
    brief, plan = build_plan(
        {
            "prompt": "做一条 10 秒数据叙事。",
            "aspectRatio": "16:9",
            "width": 1920,
            "height": 1080,
            "fps": 60,
            "durationSeconds": 10,
        }
    )
    assert brief["width"] == 1920 and brief["height"] == 1080
    assert brief["fps"] == 60
    assert plan["width"] == 1920 and plan["height"] == 1080
    assert plan["fps"] == 60

    _, invalid = build_plan(
        {
            "prompt": "做一条 10 秒数据叙事。",
            "aspectRatio": "16:9",
            "width": 1000,
            "height": 1000,
            "fps": 48,
            "durationSeconds": 10,
        }
    )
    assert invalid["width"] == 1280 and invalid["height"] == 720
    assert invalid["fps"] == 30


def test_kinetic_typography_uses_a_matching_style_palette():
    if not _catalog_ready():
        return
    _, plan = build_plan(
        {
            "prompt": "做一条 8 秒动态排版发布短片。",
            "styleId": "atlas-kinetic-typography",
            "durationSeconds": 8,
            "soundEnabled": False,
        }
    )
    assert plan["palette"] == {
        "bg": "#f4ebdd",
        "bg2": "#d8ccb8",
        "ink": "#17130f",
        "muted": "#5f564c",
        "accent": "#e4572e",
        "accent2": "#2b7a78",
        "panel": "#fff8ed",
    }
    assert plan["referenceStyleSummary"].startswith(
        "动态排版（atlas-kinetic-typography）"
    )
    assert "实际配色" in plan["referenceStyleSummary"]


def test_studio_supports_five_minute_long_form():
    if not _catalog_ready():
        return
    brief, plan = build_plan(
        {
            "prompt": "做一条五分钟知识讲解，按背景、问题、方法、步骤、案例和结论展开。",
            "recipeKey": "explainer",
            "aspectRatio": "16:9",
            "width": 1920,
            "height": 1080,
            "fps": 30,
            "durationSeconds": 300,
        }
    )
    assert brief["durationSeconds"] == 300
    assert len(plan["scenes"]) == 20
    assert sum(scene["durationMs"] for scene in plan["scenes"]) == 300_000
    assert len(plan["motions"]) <= 5
    assert plan["scenes"][0]["durationMs"] <= 8_000
    assert plan["scenes"][-1]["durationMs"] <= 7_100
    assert max(scene["durationMs"] for scene in plan["scenes"][1:-1]) <= 16_000


def test_studio_project_api_round_trip():
    if not Path(DB_PATH).is_file():
        return
    with TestClient(app) as client:
        catalog = client.get("/api/studio/catalog")
        assert catalog.status_code == 200
        payload = catalog.json()
        assert len(payload["recipes"]) == 3
        assert "motions" in payload["options"]
        assert "bgms" in payload["options"]

        created = client.post(
            "/api/studio/projects",
            json={
                "title": "测试动效",
                "prompt": "做一条 12 秒的品牌发布动效，突出本地、可复现和可检查。",
                "recipeKey": "launch",
                "aspectRatio": "16:9",
                "durationSeconds": 12,
                "motionIds": [],
                "soundEnabled": False,
            },
        )
        assert created.status_code == 200
        project = created.json()
        project_id = project["id"]
        try:
            assert project["revision"] == 1
            assert project["plan"]["scenes"]

            updated = client.put(
                f"/api/studio/projects/{project_id}",
                json={
                    **project["brief"],
                    "prompt": "改成一条 10 秒的数据叙事，突出效率提升和交付缩短。",
                    "recipeKey": "data",
                    "durationSeconds": 10,
                },
            )
            assert updated.status_code == 200
            assert updated.json()["revision"] == 2
            assert updated.json()["recipeKey"] == "data"

            detail = client.get(f"/api/studio/projects/{project_id}")
            assert detail.status_code == 200
            assert len(detail.json()["revisions"]) == 2
        finally:
            deleted = client.delete(f"/api/studio/projects/{project_id}")
            assert deleted.status_code == 200


def test_studio_rejects_empty_brief():
    with TestClient(app) as client:
        response = client.post("/api/studio/projects", json={"prompt": "", "keyMessage": ""})
        assert response.status_code == 400
        too_long = client.post(
            "/api/studio/projects",
            json={"prompt": "做一条测试视频。", "durationSeconds": 301},
        )
        assert too_long.status_code == 422


def test_studio_agent_conversation_round_trip():
    with TestClient(app) as client:
        providers = client.get("/api/studio/providers")
        assert providers.status_code == 200
        assert [item["id"] for item in providers.json()["providers"]] == ["codex-app-server"]

        created = client.post(
            "/api/studio/conversations",
            json={"providerId": "mock", "modelId": "deterministic-planner"},
        )
        assert created.status_code == 200
        conversation_id = created.json()["id"]
        project_id = ""
        try:
            sent = client.post(
                f"/api/studio/conversations/{conversation_id}/turns",
                json={
                    "message": "做一条 12 秒竖屏知识讲解，说明如何选择动效和生成视频。",
                    "providerId": "mock",
                    "modelId": "deterministic-planner",
                },
            )
            assert sent.status_code == 200
            turn_id = sent.json()["turn"]["id"]

            deadline = time.time() + 5
            conversation = sent.json()["conversation"]
            while time.time() < deadline:
                conversation = client.get(
                    f"/api/studio/conversations/{conversation_id}"
                ).json()
                turn = conversation["turns"][-1]
                if turn["status"] not in {"queued", "running"}:
                    break
                time.sleep(0.03)

            assert turn["status"] == "succeeded"
            assert conversation["providerSessions"]["mock"]["sessionId"]
            assert {item["kind"] for item in conversation["artifacts"]} >= {
                "creative-turn",
                "brief",
                "script",
                "storyboard",
            }

            materialized = client.post(
                f"/api/studio/conversations/{conversation_id}/turns/{turn_id}/materialize"
            )
            assert materialized.status_code == 200
            project = materialized.json()["project"]
            project_id = project["id"]
            assert project["aspectRatio"] == "9:16"
            assert project["plan"]["width"] == 1080
            assert project["plan"]["height"] == 1920
            assert project["plan"]["storyboard"]["scenes"]
        finally:
            if project_id:
                client.delete(f"/api/studio/projects/{project_id}")
            with db() as conn:
                conn.execute(
                    "DELETE FROM studio_conversations WHERE id=?",
                    (conversation_id,),
                )


def test_studio_agent_turn_can_be_cancelled(monkeypatch):
    class SlowProvider(CreativeAgentProvider):
        descriptor = ProviderDescriptor(
            id="slow",
            label="Slow",
            provider_type="mock",
            available=True,
            authenticated=True,
            status="ready",
            models=(ProviderModel(id="slow-model", label="Slow", is_default=True),),
            capabilities=ProviderCapabilities(
                structured_output=True,
                cancellable=True,
            ),
        )

        def run_turn(
            self,
            *,
            user_text,
            context,
            model_id,
            provider_session_id,
            on_event,
            cancel_event=None,
        ):
            del user_text, context, model_id, provider_session_id, on_event
            for _ in range(100):
                if cancel_event and cancel_event.is_set():
                    raise ProviderCancelled("cancelled")
                time.sleep(0.02)
            return ProviderTurnResult(text="{}")

    provider = SlowProvider()
    monkeypatch.setattr(agent_studio, "get_provider", lambda _: provider)
    with TestClient(app) as client:
        created = client.post(
            "/api/studio/conversations",
            json={"providerId": "slow", "modelId": "slow-model"},
        )
        assert created.status_code == 200
        conversation_id = created.json()["id"]
        try:
            sent = client.post(
                f"/api/studio/conversations/{conversation_id}/turns",
                json={
                    "message": "做一条长视频方案。",
                    "providerId": "slow",
                    "modelId": "slow-model",
                },
            )
            assert sent.status_code == 200
            turn_id = sent.json()["turn"]["id"]
            time.sleep(0.05)
            cancelled = client.post(
                f"/api/studio/conversations/{conversation_id}/turns/{turn_id}/cancel"
            )
            assert cancelled.status_code == 200

            deadline = time.time() + 3
            turn = cancelled.json()["turns"][-1]
            while time.time() < deadline:
                conversation = client.get(
                    f"/api/studio/conversations/{conversation_id}"
                ).json()
                turn = conversation["turns"][-1]
                if turn["status"] == "cancelled":
                    break
                time.sleep(0.03)
            assert turn["status"] == "cancelled"
        finally:
            with db() as conn:
                conn.execute(
                    "DELETE FROM studio_conversations WHERE id=?",
                    (conversation_id,),
                )


def test_studio_final_review_requires_confirmation_and_publishes_once(tmp_path):
    if not shutil.which("ffmpeg"):
        return
    with TestClient(app) as client:
        bgm_path = tmp_path / "pending-generated.wav"
        bgm_result = subprocess.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=330:duration=2",
                "-c:a",
                "pcm_s16le",
                str(bgm_path),
            ],
            capture_output=True,
            timeout=60,
            check=False,
        )
        if bgm_result.returncode != 0:
            return
        pending_bgm = create_background_music(
            bgm_path,
            original_name="pending-generated.wav",
            title="Pending generated music",
            origin="generated",
            library_status="pending",
        )
        created = client.post(
            "/api/studio/projects",
            json={
                "title": "Final review",
                "prompt": "做一条 8 秒产品发布动效，用于最终确认测试。",
                "durationSeconds": 8,
                "soundEnabled": False,
                "bgmId": pending_bgm["id"],
                "bgmEnabled": True,
            },
        )
        assert created.status_code == 200
        project_id = created.json()["id"]
        work_id = 0
        output_path = STUDIO_OUTPUT_DIR / f"final-review-{uuid.uuid4().hex}.mp4"
        try:
            result = subprocess.run(
                [
                    "ffmpeg",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-y",
                    "-f",
                    "lavfi",
                    "-i",
                    "testsrc2=size=320x180:rate=24:duration=2",
                    "-c:v",
                    "libx264",
                    "-pix_fmt",
                    "yuv420p",
                    str(output_path),
                ],
                capture_output=True,
                timeout=60,
                check=False,
            )
            if result.returncode != 0:
                return
            digest = hashlib.sha256(output_path.read_bytes()).hexdigest()
            relative = str(output_path.relative_to(STUDIO_DIR))
            stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            with db() as conn:
                cursor = conn.execute(
                    """
                    INSERT INTO studio_outputs(
                      project_id, revision, file_path, cover_path, mime_type,
                      renderer, duration_seconds, width, height, fps, filesize,
                      sha256, created_at
                    ) VALUES (?, 1, ?, NULL, 'video/mp4', 'remotion', 2, 320, 180,
                      24, ?, ?, ?)
                    """,
                    (
                        project_id,
                        relative,
                        output_path.stat().st_size,
                        digest,
                        stamp,
                    ),
                )
                output_id = int(cursor.lastrowid)
                conn.execute(
                    "UPDATE studio_projects SET status='rendered', updated_at=? WHERE id=?",
                    (stamp, project_id),
                )

            rejected = client.post(
                f"/api/studio/projects/{project_id}/approve",
                json={"confirmedByUser": False, "title": "Final review"},
            )
            assert rejected.status_code == 409

            original_bytes = output_path.read_bytes()
            with output_path.open("ab") as handle:
                handle.write(b"tampered")
            tampered = client.post(
                f"/api/studio/projects/{project_id}/approve",
                json={"confirmedByUser": True, "title": "Tampered"},
            )
            assert tampered.status_code == 409
            output_path.write_bytes(original_bytes)

            approved = client.post(
                f"/api/studio/projects/{project_id}/approve",
                json={
                    "confirmedByUser": True,
                    "title": "Approved final review",
                    "description": "Approved after watching.",
                    "tags": ["验收"],
                },
            )
            assert approved.status_code == 200
            payload = approved.json()
            assert payload["review"]["status"] == "approved"
            assert payload["review"]["outputId"] == output_id
            assert payload["work"]["title"] == "Approved final review"
            assert payload["work"]["publishedBy"] == "agent"
            work_id = payload["work"]["id"]
            active_bgm = client.get(f"/api/bgm/{pending_bgm['id']}").json()
            assert active_bgm["libraryStatus"] == "active"

            again = client.post(
                f"/api/studio/projects/{project_id}/approve",
                json={"confirmedByUser": True, "title": "duplicate"},
            )
            assert again.status_code == 200
            assert again.json()["idempotent"] is True
            assert again.json()["work"]["id"] == work_id
        finally:
            if work_id:
                client.delete(f"/api/works/{work_id}")
            client.delete(f"/api/studio/projects/{project_id}")
            client.delete(f"/api/bgm/{pending_bgm['id']}")
            output_path.unlink(missing_ok=True)


def test_interrupted_final_review_is_reconciled_without_duplicate_work():
    with TestClient(app) as client:
        created = client.post(
            "/api/studio/projects",
            json={
                "title": "Interrupted review",
                "prompt": "做一条 8 秒中断恢复测试动效。",
                "durationSeconds": 8,
                "soundEnabled": False,
            },
        )
        project_id = created.json()["id"]
        review_id = uuid.uuid4().hex
        try:
            stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            with db() as conn:
                cursor = conn.execute(
                    """
                    INSERT INTO studio_outputs(
                      project_id, revision, file_path, cover_path, mime_type,
                      renderer, duration_seconds, width, height, fps, filesize,
                      sha256, created_at
                    ) VALUES (?, 1, 'outputs/missing.mp4', NULL, 'video/mp4',
                      'remotion', 8, 1280, 720, 30, 0, ?, ?)
                    """,
                    (project_id, "not-published", stamp),
                )
                conn.execute(
                    """
                    INSERT INTO studio_final_reviews(
                      id, project_id, output_id, plan_hash, render_hash,
                      status, confirmed_by_user, created_at
                    ) VALUES (?, ?, ?, 'plan', 'not-published', 'publishing', 1, ?)
                    """,
                    (review_id, project_id, int(cursor.lastrowid), stamp),
                )
            recovered = recover_final_reviews()
            assert recovered["failed"] >= 1
            with db() as conn:
                review = conn.execute(
                    "SELECT status FROM studio_final_reviews WHERE id=?",
                    (review_id,),
                ).fetchone()
            assert review["status"] == "failed"
        finally:
            client.delete(f"/api/studio/projects/{project_id}")


def test_interrupted_final_review_recovers_when_work_was_already_written(tmp_path):
    if not shutil.which("ffmpeg"):
        return
    video_path = tmp_path / "recovery.mp4"
    render = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "color=c=#315b46:s=320x180:d=1",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            str(video_path),
        ],
        capture_output=True,
        timeout=60,
        check=False,
    )
    if render.returncode != 0:
        return
    audio_path = tmp_path / "recovery.wav"
    audio = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=280:duration=1",
            "-c:a",
            "pcm_s16le",
            str(audio_path),
        ],
        capture_output=True,
        timeout=60,
        check=False,
    )
    if audio.returncode != 0:
        return

    with TestClient(app) as client:
        pending_bgm = create_background_music(
            audio_path,
            original_name="recovery.wav",
            title="Recovery music",
            origin="generated",
            library_status="pending",
        )
        created = client.post(
            "/api/studio/projects",
            json={
                "title": "Recover published work",
                "prompt": "做一条 8 秒发布事务恢复测试。",
                "durationSeconds": 8,
                "soundEnabled": False,
                "bgmId": pending_bgm["id"],
                "bgmEnabled": True,
            },
        )
        project_id = created.json()["id"]
        review_id = uuid.uuid4().hex
        work_id = 0
        try:
            published = publish_work(
                video_path,
                title="Recovered work",
                published_by="agent",
                project="Recover published work",
            )
            work_id = published["id"]
            stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            with db() as conn:
                cursor = conn.execute(
                    """
                    INSERT INTO studio_outputs(
                      project_id, revision, file_path, cover_path, mime_type,
                      renderer, duration_seconds, width, height, fps, filesize,
                      sha256, created_at
                    ) VALUES (?, 1, 'outputs/missing.mp4', NULL, 'video/mp4',
                      'remotion', 8, 1280, 720, 30, 0, ?, ?)
                    """,
                    (project_id, published["sha256"], stamp),
                )
                conn.execute(
                    """
                    INSERT INTO studio_final_reviews(
                      id, project_id, output_id, plan_hash, render_hash,
                      status, confirmed_by_user, created_at
                    ) VALUES (?, ?, ?, 'plan', ?, 'publishing', 1, ?)
                    """,
                    (
                        review_id,
                        project_id,
                        int(cursor.lastrowid),
                        published["sha256"],
                        stamp,
                    ),
                )

            recovered = recover_final_reviews()
            assert recovered["recovered"] >= 1
            with db() as conn:
                review = conn.execute(
                    """
                    SELECT status, work_id, approved_at
                    FROM studio_final_reviews WHERE id=?
                    """,
                    (review_id,),
                ).fetchone()
            assert review["status"] == "approved"
            assert review["work_id"] == work_id
            assert review["approved_at"]
            active_bgm = client.get(f"/api/bgm/{pending_bgm['id']}").json()
            assert active_bgm["libraryStatus"] == "active"

            again = recover_final_reviews()
            assert again["recovered"] == 0
        finally:
            if work_id:
                client.delete(f"/api/works/{work_id}")
            client.delete(f"/api/studio/projects/{project_id}")
            client.delete(f"/api/bgm/{pending_bgm['id']}")


def test_agent_turn_uses_reference_style_context(monkeypatch):
    monkeypatch.setattr(
        agent_studio,
        "prepare_reference_context",
        lambda text, callback=None: {
            "videos": [
                {
                    "id": 77,
                    "title": "参考视频",
                    "analysis": {
                        "visualStyle": "dark high-contrast vertical composition",
                        "palette": ["#101010", "#ff6633"],
                    },
                }
            ],
            "warnings": [],
        },
    )
    with TestClient(app) as client:
        created = client.post(
            "/api/studio/conversations",
            json={"providerId": "mock", "modelId": "deterministic-planner"},
        )
        conversation_id = created.json()["id"]
        try:
            sent = client.post(
                f"/api/studio/conversations/{conversation_id}/turns",
                json={
                    "message": "参考这个视频的风格，做一条产品发布。",
                    "providerId": "mock",
                    "modelId": "deterministic-planner",
                },
            )
            assert sent.status_code == 200
            deadline = time.time() + 3
            detail = sent.json()["conversation"]
            while time.time() < deadline:
                detail = client.get(
                    f"/api/studio/conversations/{conversation_id}"
                ).json()
                if detail["turns"][-1]["status"] not in {"queued", "running"}:
                    break
                time.sleep(0.03)
            creative = next(
                artifact
                for artifact in detail["artifacts"]
                if artifact["kind"] == "creative-turn"
            )
            project = creative["payload"]["project"]
            assert project["referenceVideoIds"] == [77]
            assert project["referenceStyleSummary"].startswith("dark")
        finally:
            with db() as conn:
                conn.execute(
                    "DELETE FROM studio_conversations WHERE id=?",
                    (conversation_id,),
                )


def test_agent_storyboard_materialization_preserves_native_motion_runtime():
    if not _catalog_ready():
        return
    with TestClient(app) as client:
        created = client.post(
            "/api/studio/projects",
            json={
                "title": "Native storyboard",
                "prompt": "做一条 8 秒巨型观点文字动效。",
                "durationSeconds": 8,
                "motionIds": ["shots:kinetic-statement"],
                "soundEnabled": False,
            },
        )
        assert created.status_code == 200
        project = created.json()
        try:
            rebuilt = agent_studio._rebuild_plan_from_storyboard(
                project,
                script={
                    "sections": [
                        {
                            "title": "观点",
                            "narration": "",
                            "onScreenText": "真正重要的不是流量\nNEW TRUST",
                        }
                    ]
                },
                storyboard={
                    "scenes": [
                        {
                            "sceneKind": "statement",
                            "headline": "真正重要的不是流量",
                            "body": "画面使用高对比大字，先快速落版，再用短横线托出信任主题。",
                            "durationSeconds": 8,
                            "motionId": "shots:kinetic-statement",
                        }
                    ]
                },
            )
            scene = rebuilt["plan"]["scenes"][0]
            assert scene["motionId"] == "shots:kinetic-statement"
            assert scene["nativeMotionId"] == "shots:kinetic-statement"
            assert scene["nativeMotionKey"] == "shots_kinetic-statement"
            assert scene["nativeMotionEntry"] == "builtin:shots:kinetic-statement"
            assert scene["motionRuntimeStatus"] == "runnable"
            assert scene["motionQualityScore"] >= 80
            assert scene["body"] == "NEW TRUST"
            assert scene["direction"].startswith("画面使用高对比大字")
        finally:
            client.delete(f"/api/studio/projects/{project['id']}")


def test_storyboard_scene_count_keeps_requested_motion_selection():
    if not _catalog_ready():
        return
    with TestClient(app) as client:
        project = create_project(
            {
                "title": "Scene count motion selection",
                "prompt": "做一条 12 秒六拍竖屏发布动效。",
                "durationSeconds": 12,
                "motionIds": [
                    "shots:kinetic-statement",
                    "shotcraft:misregistration-hit",
                    "remocn:lens-zoom",
                    "effects:stat-slam",
                    "shotcraft:grain-dissolve",
                ],
                "soundEnabled": False,
            },
            actor="agent",
            scene_count_override=6,
        )
        try:
            assert len(project["plan"]["scenes"]) == 6
            assert "shotcraft:grain-dissolve" in {
                item["id"] for item in project["plan"]["motions"]
            }
            assert any(
                scene.get("nativeMotionId") == "shotcraft:grain-dissolve"
                for scene in project["plan"]["scenes"]
            )
        finally:
            client.delete(f"/api/studio/projects/{project['id']}")


def test_agent_tool_loop_executes_whitelisted_tool_before_final_plan(monkeypatch):
    class ToolLoopProvider(CreativeAgentProvider):
        descriptor = ProviderDescriptor(
            id="tool-loop",
            label="Tool Loop",
            provider_type="mock",
            available=True,
            authenticated=True,
            status="ready",
            models=(
                ProviderModel(
                    id="tool-model",
                    label="Tool Model",
                    is_default=True,
                ),
            ),
            capabilities=ProviderCapabilities(
                structured_output=True,
                resumable_session=True,
                cancellable=True,
            ),
        )

        def __init__(self):
            self.calls = 0

        def run_turn(
            self,
            *,
            user_text,
            context,
            model_id,
            provider_session_id,
            on_event,
            cancel_event=None,
        ):
            del user_text, model_id, provider_session_id, cancel_event
            self.calls += 1
            if self.calls == 1:
                text = json.dumps(
                    {
                        "responseType": "tool_requests",
                        "assistantMessage": "先检索正式动效。",
                        "toolRequests": [
                            {
                                "name": "search_motions",
                                "arguments": {
                                    "query": "大字入场",
                                    "status": "adopted",
                                    "limit": 3,
                                },
                            }
                        ],
                    },
                    ensure_ascii=False,
                )
            else:
                assert context["toolResults"][0]["ok"] is True
                text = json.dumps(
                    {
                        "responseType": "creative_plan",
                        "assistantMessage": "工具结果已返回，创作计划已生成。",
                        "readyToPlan": True,
                        "questions": [],
                        "project": {
                            "title": "工具循环测试",
                            "prompt": "做一条 8 秒工具循环动效。",
                            "keyMessage": "工具结果进入计划",
                            "cta": "开始",
                            "recipeKey": "launch",
                            "aspectRatio": "16:9",
                            "width": 1280,
                            "height": 720,
                            "fps": 30,
                            "durationSeconds": 8,
                            "styleId": "",
                            "fontId": "",
                            "motionIds": [],
                            "referenceMotionIds": [],
                            "soundId": "",
                            "soundEnabled": False,
                            "bgmId": "",
                            "bgmEnabled": False,
                            "bgmVolume": 0.18,
                            "referenceVideoIds": [],
                            "referenceStyleSummary": "",
                        },
                        "script": {
                            "sections": [
                                {
                                    "title": "开场",
                                    "narration": "",
                                    "onScreenText": "工具循环",
                                }
                            ]
                        },
                        "storyboard": {
                            "scenes": [
                                {
                                    "sceneKind": "open",
                                    "headline": "工具循环",
                                    "body": "素材结果进入计划",
                                    "durationSeconds": 8,
                                    "motionId": "",
                                }
                            ]
                        },
                        "assumptions": [],
                        "warnings": [],
                    },
                    ensure_ascii=False,
                )
            on_event({"type": "provider.status", "payload": {"message": "running"}})
            return ProviderTurnResult(
                text=text,
                provider_session_id="tool-session",
            )

    provider = ToolLoopProvider()
    monkeypatch.setattr(agent_studio, "get_provider", lambda _: provider)
    with TestClient(app) as client:
        created = client.post(
            "/api/studio/conversations",
            json={"providerId": "tool-loop", "modelId": "tool-model"},
        )
        conversation_id = created.json()["id"]
        try:
            sent = client.post(
                f"/api/studio/conversations/{conversation_id}/turns",
                json={
                    "message": "做一条大字入场的工具循环动效。",
                    "providerId": "tool-loop",
                    "modelId": "tool-model",
                },
            )
            assert sent.status_code == 200
            deadline = time.time() + 3
            detail = sent.json()["conversation"]
            while time.time() < deadline:
                detail = client.get(
                    f"/api/studio/conversations/{conversation_id}"
                ).json()
                if detail["turns"][-1]["status"] not in {"queued", "running"}:
                    break
                time.sleep(0.03)
            assert detail["turns"][-1]["status"] == "succeeded"
            assert provider.calls == 2
            assert any(
                event["type"] == "agent.tool_requests"
                for event in detail["events"]
            )
            assert any(
                event["type"] == "agent.tool_result"
                and event["payload"]["ok"] is True
                for event in detail["events"]
            )
        finally:
            with db() as conn:
                conn.execute(
                    "DELETE FROM studio_conversations WHERE id=?",
                    (conversation_id,),
                )


def test_spa_route_falls_back_to_index():
    index = Path(__file__).resolve().parents[1] / "web" / "dist" / "index.html"
    if not index.is_file():
        return
    with TestClient(app) as client:
        response = client.get("/studio")
        assert response.status_code == 200
        assert "text/html" in response.headers["content-type"]


def test_remotion_render_integration():
    if os.environ.get("PMH_RUN_RENDER_TESTS") != "1":
        return
    renderer = Path(__file__).resolve().parents[1] / "renderer" / "node_modules"
    if not renderer.is_dir():
        return
    with TestClient(app) as client:
        created = client.post(
            "/api/studio/projects",
            json={
                "title": "Remotion integration",
                "prompt": "做一条 8 秒知识讲解动效，先说清问题，再展示计划、渲染和交付。",
                "recipeKey": "explainer",
                "aspectRatio": "16:9",
                "width": 1280,
                "height": 720,
                "fps": 24,
                "durationSeconds": 8,
                "soundEnabled": False,
            },
        )
        assert created.status_code == 200
        project_id = created.json()["id"]
        try:
            started = client.post(f"/api/studio/projects/{project_id}/render")
            assert started.status_code == 200
            deadline = time.time() + 120
            job = started.json()
            while job["status"] in {"queued", "running"} and time.time() < deadline:
                time.sleep(1)
                job = client.get(f"/api/studio/projects/{project_id}/render").json()
            assert job["status"] == "succeeded", job.get("error")
            detail = client.get(f"/api/studio/projects/{project_id}").json()
            assert detail["status"] == "rendered"
            assert detail["outputs"][0]["renderer"] == "remotion"
            assert detail["outputs"][0]["fps"] == 24
            assert (Path(__file__).resolve().parents[1] / "web" / "dist" / "index.html").is_file()
        finally:
            client.delete(f"/api/studio/projects/{project_id}")


def _make_test_video(path: Path) -> bool:
    if not shutil.which("ffmpeg"):
        return False
    result = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=320x180:rate=24:duration=2",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            str(path),
        ],
        capture_output=True,
        timeout=60,
        check=False,
    )
    return result.returncode == 0


def _register_output(project_id: str, output_path: Path, sha256: str) -> int:
    stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    relative = str(output_path.relative_to(STUDIO_DIR))
    with db() as conn:
        cursor = conn.execute(
            """
            INSERT INTO studio_outputs(
              project_id, revision, file_path, cover_path, mime_type,
              renderer, duration_seconds, width, height, fps, filesize,
              sha256, created_at
            ) VALUES (?, 1, ?, NULL, 'video/mp4', 'remotion', 2, 320, 180,
              24, ?, ?, ?)
            """,
            (project_id, relative, output_path.stat().st_size, sha256, stamp),
        )
        conn.execute(
            "UPDATE studio_projects SET status='rendered', updated_at=? WHERE id=?",
            (stamp, project_id),
        )
    return int(cursor.lastrowid)


def test_reapproving_after_failed_review_reuses_existing_work():
    with TestClient(app) as client:
        created = client.post(
            "/api/studio/projects",
            json={
                "title": "Reuse work",
                "prompt": "做一条 8 秒重复收录测试动效。",
                "durationSeconds": 8,
                "soundEnabled": False,
            },
        )
        project_id = created.json()["id"]
        output_path = STUDIO_OUTPUT_DIR / f"reuse-{uuid.uuid4().hex}.mp4"
        work_id = 0
        try:
            if not _make_test_video(output_path):
                return
            digest = hashlib.sha256(output_path.read_bytes()).hexdigest()
            _register_output(project_id, output_path, digest)

            first = client.post(
                f"/api/studio/projects/{project_id}/approve",
                json={"confirmedByUser": True, "title": "Reuse work"},
            )
            assert first.status_code == 200
            work_id = first.json()["work"]["id"]

            # Simulate a crash after the work was written but before the review was approved.
            with db() as conn:
                conn.execute(
                    "UPDATE studio_final_reviews SET status='failed' WHERE project_id=?",
                    (project_id,),
                )

            second = client.post(
                f"/api/studio/projects/{project_id}/approve",
                json={"confirmedByUser": True, "title": "Reuse work again"},
            )
            assert second.status_code == 200
            assert second.json()["work"]["id"] == work_id
            assert second.json()["reusedWork"] is True
            with db() as conn:
                count = conn.execute(
                    "SELECT COUNT(*) AS n FROM works WHERE sha256=?",
                    (digest,),
                ).fetchone()["n"]
            assert count == 1
        finally:
            if work_id:
                client.delete(f"/api/works/{work_id}")
            client.delete(f"/api/studio/projects/{project_id}")
            output_path.unlink(missing_ok=True)


def test_final_review_rejects_output_without_recorded_hash():
    with TestClient(app) as client:
        created = client.post(
            "/api/studio/projects",
            json={
                "title": "Missing hash",
                "prompt": "做一条 8 秒缺少哈希记录的测试动效。",
                "durationSeconds": 8,
                "soundEnabled": False,
            },
        )
        project_id = created.json()["id"]
        output_path = STUDIO_OUTPUT_DIR / f"missing-hash-{uuid.uuid4().hex}.mp4"
        try:
            output_path.write_bytes(b"not-a-real-video")
            _register_output(project_id, output_path, "")
            response = client.post(
                f"/api/studio/projects/{project_id}/approve",
                json={"confirmedByUser": True, "title": "Missing hash"},
            )
            assert response.status_code == 409
            assert "哈希" in response.json()["detail"]
        finally:
            client.delete(f"/api/studio/projects/{project_id}")
            output_path.unlink(missing_ok=True)


def test_cancel_queued_render_job_marks_project_planned():
    with TestClient(app) as client:
        created = client.post(
            "/api/studio/projects",
            json={
                "title": "Cancel render",
                "prompt": "做一条 8 秒取消渲染测试动效。",
                "durationSeconds": 8,
                "soundEnabled": False,
            },
        )
        project_id = created.json()["id"]
        job_id = uuid.uuid4().hex
        try:
            stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            with db() as conn:
                conn.execute(
                    """
                    INSERT INTO studio_render_jobs(
                      id, project_id, status, stage, progress, message, created_at, updated_at
                    ) VALUES (?, ?, 'queued', 'queued', 0, '等待渲染', ?, ?)
                    """,
                    (job_id, project_id, stamp, stamp),
                )
                conn.execute(
                    "UPDATE studio_projects SET status='rendering', updated_at=? WHERE id=?",
                    (stamp, project_id),
                )
            cancelled = client.post(f"/api/studio/projects/{project_id}/render/cancel")
            assert cancelled.status_code == 200
            assert cancelled.json()["stage"] == "cancelled"
            assert cancelled.json()["status"] == "failed"
            project = client.get(f"/api/studio/projects/{project_id}").json()
            assert project["status"] == "planned"
            again = client.post(f"/api/studio/projects/{project_id}/render/cancel")
            assert again.status_code == 409
        finally:
            client.delete(f"/api/studio/projects/{project_id}")


def test_agent_tool_loop_falls_back_to_plan_when_budget_is_exhausted(monkeypatch):
    plan_payload = {
        "responseType": "creative_plan",
        "assistantMessage": "工具轮次用尽，基于已有结果出计划。",
        "readyToPlan": True,
        "questions": [],
        "project": {
            "title": "工具预算测试",
            "prompt": "做一条 8 秒工具预算测试动效。",
            "keyMessage": "预算用尽也能出计划",
            "cta": "开始",
            "recipeKey": "launch",
            "aspectRatio": "16:9",
            "width": 1280,
            "height": 720,
            "fps": 30,
            "durationSeconds": 8,
            "styleId": "",
            "fontId": "",
            "motionIds": [],
            "referenceMotionIds": [],
            "soundId": "",
            "soundEnabled": False,
            "bgmId": "",
            "bgmEnabled": False,
            "bgmVolume": 0.18,
            "referenceVideoIds": [],
            "referenceStyleSummary": "",
        },
        "script": {
            "sections": [
                {"title": "开场", "narration": "", "onScreenText": "工具预算"}
            ]
        },
        "storyboard": {
            "scenes": [
                {
                    "sceneKind": "open",
                    "headline": "工具预算",
                    "body": "轮次用尽后直接出计划",
                    "durationSeconds": 8,
                    "motionId": "",
                }
            ]
        },
        "assumptions": [],
        "warnings": [],
    }

    class GreedyToolProvider(CreativeAgentProvider):
        descriptor = ProviderDescriptor(
            id="greedy-tools",
            label="Greedy Tools",
            provider_type="mock",
            available=True,
            authenticated=True,
            status="ready",
            models=(
                ProviderModel(
                    id="greedy-model",
                    label="Greedy Model",
                    is_default=True,
                ),
            ),
            capabilities=ProviderCapabilities(
                structured_output=True,
                resumable_session=True,
                cancellable=True,
            ),
        )

        def __init__(self):
            self.calls = 0

        def run_turn(
            self,
            *,
            user_text,
            context,
            model_id,
            provider_session_id,
            on_event,
            cancel_event=None,
        ):
            del user_text, model_id, provider_session_id, cancel_event
            self.calls += 1
            policy = context.get("toolPolicy") or {}
            if policy.get("toolsAllowed") is False:
                text = json.dumps(plan_payload, ensure_ascii=False)
            else:
                text = json.dumps(
                    {
                        "responseType": "tool_requests",
                        "assistantMessage": "再检索一次。",
                        "toolRequests": [
                            {
                                "name": "search_motions",
                                "arguments": {
                                    "query": "大字入场",
                                    "status": "adopted",
                                    "limit": 3,
                                },
                            }
                        ],
                    },
                    ensure_ascii=False,
                )
            on_event({"type": "provider.status", "payload": {"message": "running"}})
            return ProviderTurnResult(text=text, provider_session_id="greedy-session")

    provider = GreedyToolProvider()
    monkeypatch.setattr(agent_studio, "get_provider", lambda _: provider)
    with TestClient(app) as client:
        created = client.post(
            "/api/studio/conversations",
            json={"providerId": "greedy-tools", "modelId": "greedy-model"},
        )
        conversation_id = created.json()["id"]
        try:
            sent = client.post(
                f"/api/studio/conversations/{conversation_id}/turns",
                json={
                    "message": "做一条一直要求检索的动效。",
                    "providerId": "greedy-tools",
                    "modelId": "greedy-model",
                },
            )
            assert sent.status_code == 200
            deadline = time.time() + 5
            detail = sent.json()["conversation"]
            while time.time() < deadline:
                detail = client.get(
                    f"/api/studio/conversations/{conversation_id}"
                ).json()
                if detail["turns"][-1]["status"] not in {"queued", "running"}:
                    break
                time.sleep(0.03)
            assert detail["turns"][-1]["status"] == "succeeded"
            assert provider.calls == 6
            assert any(
                event["type"] == "agent.tool_budget_exhausted"
                for event in detail["events"]
            )
            artifact = next(
                item
                for item in detail["artifacts"]
                if item["kind"] == "creative-turn"
            )
            assert any("轮次" in warning for warning in artifact["payload"]["warnings"])
        finally:
            with db() as conn:
                conn.execute(
                    "DELETE FROM studio_conversations WHERE id=?",
                    (conversation_id,),
                )


def test_run_remotion_render_stops_immediately_when_already_cancelled():
    cancel_event = threading.Event()
    cancel_event.set()
    started = time.monotonic()
    try:
        studio_service._run_remotion_render(
            ["sleep", "30"],
            Path.cwd(),
            "cancel-precheck",
            cancel_event,
        )
    except studio_service.RenderCancelled:
        assert time.monotonic() - started < 10
    else:
        raise AssertionError("已取消的任务应当抛出 RenderCancelled")
    assert "cancel-precheck" not in studio_service._render_processes


def test_run_remotion_render_reports_cancellation_when_process_is_killed():
    cancel_event = threading.Event()
    outcome: dict[str, BaseException] = {}

    def worker() -> None:
        try:
            studio_service._run_remotion_render(
                ["sleep", "30"],
                Path.cwd(),
                "cancel-midrun",
                cancel_event,
            )
        except BaseException as exc:  # captured for assertions
            outcome["error"] = exc

    thread = threading.Thread(target=worker, daemon=True)
    thread.start()
    process = None
    deadline = time.time() + 5
    while time.time() < deadline:
        with studio_service._render_registry_lock:
            process = studio_service._render_processes.get("cancel-midrun")
        if process is not None:
            break
        time.sleep(0.05)
    assert process is not None
    cancel_event.set()
    studio_service._terminate_render_process(process)
    thread.join(timeout=15)
    assert not thread.is_alive()
    assert isinstance(outcome.get("error"), studio_service.RenderCancelled)
    assert "cancel-midrun" not in studio_service._render_processes
