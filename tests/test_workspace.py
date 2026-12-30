import hashlib
import json
import shlex
import sys
import time
import uuid
import wave
from pathlib import Path

import pytest

from backend.db import db, init_db, now_iso
from backend.services import background_music
from backend.services import hyperframes_worker
from backend.services import studio as studio_service
from backend.services import workspace as ws
from backend.services import workspace_agent
from backend.services import works


def _wait(predicate, timeout: float = 10.0, interval: float = 0.05):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        value = predicate()
        if value:
            return value
        time.sleep(interval)
    raise AssertionError("timed out waiting for condition")


@pytest.fixture
def workspace_env(tmp_path, monkeypatch):
    init_db()
    projects = tmp_path / "projects"
    projects.mkdir(parents=True, exist_ok=True)
    data_dir = tmp_path / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    works_dir = tmp_path / "works"
    for name in ("originals", "proxies", "covers"):
        (works_dir / name).mkdir(parents=True, exist_ok=True)

    monkeypatch.setattr(
        ws,
        "workspace_settings",
        lambda: {"projectsRoot": str(projects)},
    )
    monkeypatch.setattr(ws, "projects_root", lambda: projects)
    monkeypatch.setattr(ws, "DATA_DIR", data_dir)
    monkeypatch.setattr(ws, "WORKS_ORIGINAL_DIR", works_dir / "originals")
    monkeypatch.setattr(ws, "WORKS_PROXY_DIR", works_dir / "proxies")
    monkeypatch.setattr(ws, "WORKS_COVER_DIR", works_dir / "covers")
    monkeypatch.setattr(ws, "probe_video", lambda path: {"duration": 5.0, "width": 1920, "height": 1080, "fps": 30})
    monkeypatch.setattr(ws, "make_proxy", lambda src, dst, **kwargs: Path(dst).write_bytes(b"proxy"))
    monkeypatch.setattr(ws, "make_cover", lambda src, dst, **kwargs: Path(dst).write_bytes(b"cover"))

    monkeypatch.setattr(works, "WORKS_DIR", works_dir)
    monkeypatch.setattr(works, "WORKS_ORIGINAL_DIR", works_dir / "originals")
    monkeypatch.setattr(works, "WORKS_PROXY_DIR", works_dir / "proxies")
    monkeypatch.setattr(works, "WORKS_COVER_DIR", works_dir / "covers")
    monkeypatch.setattr(works, "probe_video", lambda path: {"duration": 5.0, "width": 1920, "height": 1080, "fps": 30, "aspect_ratio": "16:9", "filesize": 14})
    monkeypatch.setattr(works, "make_proxy", lambda src, dst, **kwargs: Path(dst).write_bytes(b"proxy"))
    monkeypatch.setattr(works, "make_cover", lambda src, dst, **kwargs: Path(dst).write_bytes(b"cover"))

    monkeypatch.setattr(hyperframes_worker, "lint", lambda *args, **kwargs: {"ok": True, "result": {}})
    monkeypatch.setattr(hyperframes_worker, "snapshot", lambda *args, **kwargs: {"ok": False})
    render_state = {
        "status": "running",
        "stage": "rendering",
        "progress": 0.4,
        "message": "渲染中",
        "output": "",
    }
    monkeypatch.setattr(hyperframes_worker, "start_render", lambda *args, **kwargs: {"id": "job-1"})
    monkeypatch.setattr(hyperframes_worker, "render_job", lambda job_id: dict(render_state))

    def fake_cancel(job_id: str):
        render_state.update(
            {"status": "cancelled", "stage": "cancelled", "message": "渲染已取消", "error": "用户取消渲染"}
        )
        return dict(render_state)

    monkeypatch.setattr(hyperframes_worker, "cancel_render", fake_cancel)
    monkeypatch.setattr(background_music, "BGM_AUDIO_DIR", tmp_path / "bgm")
    monkeypatch.setattr(background_music, "_probe_audio", lambda path: 1.0)

    state = {
        "tmp": tmp_path,
        "projects": projects,
        "render_state": render_state,
        "workspaces": [],
        "works": [],
        "motions": [],
        "bgm": [],
    }
    yield state

    workspace_agent.shutdown_all()
    _wait(lambda: not any(key[0] in state["workspaces"] for key in ws._checking))
    for bgm_id in state["bgm"]:
        try:
            background_music.delete_background_music(bgm_id)
        except Exception:
            pass
    for work_id in state["works"]:
        try:
            works.delete_work(work_id)
        except Exception:
            pass
    for motion_id in state["motions"]:
        with db() as conn:
            conn.execute("DELETE FROM motions WHERE id=?", (motion_id,))
    for project_id in state["workspaces"]:
        with db() as conn:
            conn.execute("UPDATE workspace_turns SET status='cancelled' WHERE project_id=? AND status IN ('queued','running')", (project_id,))
        try:
            ws.delete_workspace(project_id)
        except Exception:
            pass


def _create(env, **payload):
    item = ws.create_workspace(
        {"title": "测试工作区", "prompt": "做一条 5 秒标题动效", "permission": "auto", **payload}
    )
    env["workspaces"].append(item["id"])
    return item


def test_workspace_scaffold_and_materials(workspace_env):
    item = _create(workspace_env)
    root = ws.project_dir(item["id"])
    workspace = root / "workspace"
    assert (workspace / "index.html").is_file()
    assert "data-composition-id" in (workspace / "index.html").read_text(encoding="utf-8")
    assert (workspace / "hyperframes.json").is_file()
    assert (workspace / "AGENTS.md").is_file()
    assert (workspace / "credits.json").is_file()
    assert (workspace / "variables.json").is_file()
    assert (workspace / "notes" / "README.md").is_file()
    assert (workspace / "submissions" / "README.md").is_file()
    assert (workspace / "vendor" / "gsap.min.js").is_file()
    assert (root / "materials" / "catalog.json").is_file()
    assert (root / "materials" / "README.md").is_file()
    assert (root / "materials" / "styles.json").is_file()
    assert (root / "materials" / "motions" / "formal").is_dir()
    assert (root / "materials" / "motions" / "candidate").is_dir()
    assert len(item["revisions"]) == 1
    assert item["revisions"][0]["reason"] == "create"
    assert item["revisions"][0]["incomplete"] is False
    assert f"/preview/{item['id']}/" in item["previewUrl"]


def test_workspace_snapshot_variables_restore_and_diff(workspace_env):
    item = _create(workspace_env)
    pid = item["id"]
    root = ws.project_dir(pid)
    rev1 = item["currentRevision"]
    manifest1 = json.loads((root / "snapshots" / f"{rev1}.json").read_text(encoding="utf-8"))
    variables_hash = manifest1["files"]["variables.json"]["sha256"]
    object_file = root / ".store" / "objects" / variables_hash[:2] / variables_hash
    assert object_file.read_text(encoding="utf-8") == "{}\n"
    assert object_file.stat().st_ino != (root / "workspace" / "variables.json").stat().st_ino

    saved = ws.save_variables(pid, {"headline": "你好"})
    rev2 = saved["revision"]["id"]
    assert rev2 != rev1
    assert saved["variables"]["overrides"] == {"headline": "你好"}
    derived = (root / "preview" / rev2 / "index.html").read_text()
    assert 'window.__hfVariables={"headline":"你好"}' in derived
    assert "data-pmh-variables" not in (root / "workspace" / "index.html").read_text()
    assert ws.compute_manifest(root)["hash"] == saved["revision"]["contentHash"]
    with pytest.raises(ValueError, match="保存变量"):
        ws.start_workspace_render(pid, variables={"headline":"unsaved"})

    # Old objects and materialized previews must stay immutable after in-place edits.
    assert object_file.read_text(encoding="utf-8") == "{}\n"
    assert (root / "preview" / rev1 / "variables.json").read_text(encoding="utf-8") == "{}\n"

    diff = ws.workspace_diff(pid, rev1, rev2)
    assert diff["modified"] == ["variables.json"]
    assert diff["added"] == [] and diff["removed"] == []

    restored = ws.restore_revision(pid, rev1)
    assert restored["reason"] == "restore"
    assert restored["parentId"] == rev1
    assert restored["contentHash"] == manifest1["hash"]
    assert (root / "workspace" / "variables.json").read_text(encoding="utf-8") == "{}\n"
    assert ws.workspace_diff(pid, rev1, restored["id"]) == {
        "from": rev1,
        "to": restored["id"],
        "added": [],
        "modified": [],
        "removed": [],
    }
    unchanged = ws.create_snapshot(pid, reason="turn")
    assert unchanged.get("unchanged") is True


def test_workspace_permission_profiles_and_approval_round_trip(workspace_env):
    workspace = Path("/tmp/pmh-workspace")
    sandbox, policy, approval = workspace_agent.permission_profile("auto", workspace)
    assert sandbox == "workspace-write"
    assert approval == "never"
    assert policy["writableRoots"] == [str(workspace)]
    assert policy["networkAccess"] is True
    sandbox, _, approval = workspace_agent.permission_profile("approval", workspace)
    assert sandbox == "workspace-write" and approval == "on-request"
    sandbox, _, approval = workspace_agent.permission_profile("full", workspace)
    assert sandbox == "danger-full-access" and approval == "never"

    item = _create(workspace_env)
    pid = item["id"]
    turn_id = uuid.uuid4().hex
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            INSERT INTO workspace_turns(
              id, project_id, seq, user_text, status, permission, model_id,
              base_revision, events_path, created_at, updated_at
            ) VALUES (?, ?, 1, '需要审批的操作', 'running', 'approval', '', '', '', ?, ?)
            """,
            (turn_id, pid, stamp, stamp),
        )
    approval_id = ws.create_approval(
        turn_id, pid, "item/commandExecution/requestApproval", 7, {"command": "ls"}
    )
    detail = ws.get_workspace(pid)
    assert [entry["id"] for entry in detail["pendingApprovals"]] == [approval_id]
    resolved = ws.resolve_approval(approval_id, "accept")
    assert resolved == {"id": approval_id, "status": "resolved", "decision": "accept"}
    detail = ws.get_workspace(pid)
    assert detail["pendingApprovals"] == []
    event_types = [event["type"] for event in detail["events"]]
    assert "agent.approval_request" in event_types
    assert "agent.approval_resolved" in event_types
    assert ws.resolve_approval(approval_id, "decline")["decision"] == "accept"


def test_workspace_render_approve_promotions_and_work_update(workspace_env, monkeypatch):
    env = workspace_env
    item = _create(env, title="验收测试", durationSeconds=5)
    pid = item["id"]
    root = ws.project_dir(pid)

    with db() as conn:
        formal = conn.execute("SELECT id FROM motions WHERE status='adopted' LIMIT 1").fetchone()
        candidate = conn.execute("SELECT id FROM motions WHERE status!='adopted' LIMIT 1").fetchone()
    assert formal is not None and candidate is not None

    reference_dir = root / "reference" / "frames"
    reference_dir.mkdir(parents=True, exist_ok=True)
    reference_bytes = b"reference-frame-bytes"
    (reference_dir / "frame_00.png").write_bytes(reference_bytes)

    slug = f"spin-{uuid.uuid4().hex[:6]}"
    submission = root / "workspace" / "submissions" / slug
    submission.mkdir(parents=True, exist_ok=True)
    (submission / "motion.json").write_text(
        json.dumps({"id": slug, "title": "旋转入场", "derivedFrom": "effects:stat-slam"}),
        encoding="utf-8",
    )
    (submission / "index.html").write_text("<!doctype html><html><body>spin</body></html>", encoding="utf-8")

    wav = env["tmp"] / "pending.wav"
    with wave.open(str(wav), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(8000)
        handle.writeframes(b"\x00\x00" * 800)
    bgm = background_music.create_background_music(
        wav,
        original_name="pending.wav",
        title="待验收音乐",
        origin="generated",
        library_status="pending",
    )
    env["bgm"].append(bgm["id"])

    credits_path = root / "workspace" / "credits.json"
    credits_path.write_text(
        json.dumps({"motions": [formal["id"], slug], "fonts": [], "sounds": [], "bgm": [bgm["id"]]}),
        encoding="utf-8",
    )
    ws.create_snapshot(pid, reason="turn", force=True)

    def render_now(payload: bytes) -> dict:
        output = root / "renders" / f"{uuid.uuid4().hex}.mp4"
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(payload)
        env["render_state"].update(
            {
                "status": "running",
                "stage": "rendering",
                "progress": 0.4,
                "message": "渲染中",
                "output": str(output),
            }
        )
        render = ws.start_workspace_render(pid, kind="final")
        assert render["status"] == "running"
        with pytest.raises(ValueError, match="已有渲染任务"):
            ws.start_workspace_render(pid, kind="final")
        env["render_state"].update(
            {"status": "succeeded", "stage": "done", "progress": 1, "message": "渲染完成"}
        )
        return _wait(lambda: (r := ws.get_render(pid, render["id"])) and r["status"] == "succeeded" and r)

    first_render = render_now(b"fake-mp4-bytes")
    digest = hashlib.sha256(b"fake-mp4-bytes").hexdigest()
    assert first_render["sha256"] == digest
    assert first_render["output_path"]
    _wait(lambda: any(a["kind"]=="render" and a["revisionId"] == first_render["revision_id"] for a in ws.get_workspace(pid)["artifacts"]))

    # Candidate motion ids in credits must be rejected.
    credits_path.write_text(
        json.dumps({"motions": [candidate["id"]], "fonts": [], "sounds": [], "bgm": []}),
        encoding="utf-8",
    )
    ws.create_snapshot(pid, reason="turn", force=True)
    render_now(b"candidate-mp4")
    with pytest.raises(ValueError, match="候选动效只能参考"):
        ws.approve_workspace(pid, confirmed_by_user=True, title="x")

    # Reused reference frames must be rejected.
    credits_path.write_text(
        json.dumps({"motions": [formal["id"], slug], "fonts": [], "sounds": [], "bgm": [bgm["id"]]}),
        encoding="utf-8",
    )
    copied = root / "workspace" / "assets" / "copied.png"
    copied.write_bytes(reference_bytes)
    ws.create_snapshot(pid, reason="turn", force=True)
    render_now(b"copied-ref-mp4")
    with pytest.raises(ValueError, match="直接复用参考视频文件"):
        ws.approve_workspace(pid, confirmed_by_user=True, title="x")
    copied.unlink()
    ws.create_snapshot(pid, reason="turn", force=True)
    render = render_now(b"final-mp4-bytes")
    digest = hashlib.sha256(b"final-mp4-bytes").hexdigest()

    # Cancelling an in-flight render is recorded as a cancelled failure.
    second_file = root / "renders" / "second.mp4"
    second_file.write_bytes(b"second-mp4-bytes")
    env["render_state"].update(
        {"status": "running", "stage": "rendering", "progress": 0.2, "message": "渲染中", "output": str(second_file)}
    )
    second = ws.start_workspace_render(pid, kind="final")
    cancelled = ws.cancel_workspace_render(pid)
    assert cancelled["id"] == second["id"]
    assert cancelled["stage"] == "cancelled"
    assert cancelled["status"] == "failed"
    _wait(lambda: (r := ws.get_render(pid, second["id"])) and r["status"] == "failed" and r)

    with pytest.raises(ValueError, match="用户确认满意"):
        ws.approve_workspace(pid, confirmed_by_user=False, title="x")

    # No partial publication if the review fails after the work has been written.
    with monkeypatch.context() as patch:
        def fail_after_publish(*args):
            raise RuntimeError("interrupted")
        patch.setattr(ws,"_promote_submissions",fail_after_publish)
        with pytest.raises(RuntimeError,match="interrupted"):
            ws.approve_workspace(pid, confirmed_by_user=True, title="transaction-"+pid)
        with db() as conn:
            assert not conn.execute("SELECT 1 FROM works WHERE title=?", ("transaction-"+pid,)).fetchone()
            assert not conn.execute("SELECT 1 FROM work_versions WHERE project_id=?", (pid,)).fetchone()
            assert not conn.execute("SELECT 1 FROM workspace_works WHERE project_id=?", (pid,)).fetchone()
    result = ws.approve_workspace(pid, confirmed_by_user=True, title="验收成片", description="成片说明", tags=["测试"])
    assert result["review"]["status"] == "approved"
    assert result["updatedExistingWork"] is False
    work_id = result["work"]["id"]
    env["works"].append(work_id)
    detail = ws.get_workspace(pid)
    assert detail["workId"] == work_id
    assert detail["review"]["renderId"] == render["id"]
    assert detail["review"]["renderHash"] == digest
    promoted = [entry for entry in detail["submissions"] if entry["status"] == "promoted"]
    assert promoted and promoted[0]["motionId"] == f"workspace:{slug}"
    motion_id = f"workspace:{slug}"
    env["motions"].append(motion_id)
    with db() as conn:
        motion = conn.execute("SELECT * FROM motions WHERE id=?", (motion_id,)).fetchone()
    assert motion is not None
    assert motion["status"] == "adopted"
    assert motion["runtime_mode"] == "hyperframes"
    from backend.services.motion_selection import audit_motion
    audited = audit_motion(motion_id)
    assert (audited["runtimeMode"], audited["runtimeStatus"], audited["runtimeEntry"]) == ("hyperframes","runnable","index.html")
    assert any(item["id"] == motion_id for item in result["work"]["motions"])
    repeated = ws.approve_workspace(pid, confirmed_by_user=True, title="验收成片")
    assert repeated["review"]["id"] == result["review"]["id"]
    assert motion["runtime_status"] == "runnable"
    assert json.loads(motion["adopted_manifest_json"])["derivedFrom"] == "effects:stat-slam"
    assert background_music.get_background_music(bgm["id"])["libraryStatus"] == "active"

    # A second approval updates the same work and keeps version history.
    (root / "workspace" / "notes" / "v2.md").write_text("第二版", encoding="utf-8")
    ws.create_snapshot(pid, reason="turn", force=True)
    third_file = root / "renders" / "third.mp4"
    third_file.write_bytes(b"third-mp4-bytes")
    env["render_state"].update(
        {"status": "succeeded", "stage": "done", "progress": 1, "message": "渲染完成", "output": str(third_file)}
    )
    ws.start_workspace_render(pid, kind="final")
    _wait(
        lambda: (
            (r := ws.latest_render(pid))
            and r["status"] == "succeeded"
            and r["revision_id"] == ws.get_workspace(pid)["currentRevision"]
        )
    )
    again = ws.approve_workspace(pid, confirmed_by_user=True, title="验收成片 v2")
    assert again["updatedExistingWork"] is True
    assert again["work"]["id"] == work_id
    with db() as conn:
        versions = conn.execute(
            "SELECT COUNT(*) AS n FROM work_versions WHERE work_id=?", (work_id,)
        ).fetchone()["n"]
    assert versions == 2


def test_workspace_convert_old_studio_project(workspace_env):
    env = workspace_env
    old = studio_service.create_project(
        {
            "title": "旧项目转换测试",
            "prompt": "做一条 8 秒知识讲解动效，说明计划、素材和渲染。",
            "recipeKey": "explainer",
            "aspectRatio": "16:9",
            "durationSeconds": 8,
            "soundEnabled": False,
        }
    )
    old_id = old["id"]
    plan = old["plan"]
    plan.update(script={"text":"台词"},storyboard={"text":"分镜"})
    for entry in plan["motions"]:
        entry.pop("status", None)
    with db() as conn:
        conn.execute("UPDATE studio_projects SET plan_json=? WHERE id=?", (json.dumps(plan), old_id))
    try:
        converted = ws.convert_old_studio_project(old_id)
        env["workspaces"].append(converted["id"])
        root = ws.project_dir(converted["id"])
        html = (root / "workspace" / "index.html").read_text(encoding="utf-8")
        assert "旧项目转换测试" in html or "scene-1" in html
        assert 'tl.set("#root", { opacity: 1 }, 8.0)' in html
        assert converted["credits"]["fonts"] == [plan["font"]["id"]]
        assert converted["credits"]["motions"] == list(dict.fromkeys(i["id"] for i in plan["motions"]))
        for k in ("script","storyboard"):
            assert json.loads((root/"workspace"/"notes"/f"{k}.json").read_text()) == plan[k]
        assert (root / "workspace" / "notes" / "converted.md").is_file()
        assert (root / "workspace" / "credits.json").is_file()
        assert len(converted["revisions"]) >= 2
        assert any(rev["reason"] == "convert" for rev in converted["revisions"])
    finally:
        studio_service.delete_project(old_id)


def _install_fake_app_server(tmp_path: Path, monkeypatch, mode: str) -> Path:
    server = Path(__file__).with_name("fake_workspace_app_server.py")
    wrapper = tmp_path / "fake-app-server"
    wrapper.write_text(
        f"#!/bin/sh\nexec {shlex.quote(sys.executable)} {shlex.quote(str(server))} \"$@\"\n",
        encoding="utf-8",
    )
    wrapper.chmod(0o755)
    log_path = tmp_path / "fake-workspace.log"
    monkeypatch.setenv("PMH_CODEX_APP_SERVER_BIN", str(wrapper))
    monkeypatch.setenv("PMH_FAKE_MODE", mode)
    monkeypatch.setenv("PMH_FAKE_LOG", str(log_path))
    return log_path


def test_model_efforts_before_first_turn(tmp_path, monkeypatch):
    profile = {"id": "test", "name": "test", "command": "", "home": str(tmp_path)}
    monkeypatch.setattr(workspace_agent, "connections", lambda: {"active": "test", "items": [profile]})
    (tmp_path / "config.toml").write_text('model = "five"\nmodel_reasoning_effort = "max"\n')
    (tmp_path / "tcli").mkdir()
    five = ["low", "medium", "high", "xhigh", "max"]
    (tmp_path / "tcli" / "models.json").write_text(json.dumps({"models": [
        {"id": "five", "reasoning": {"supportedEfforts": five, "defaultEffort": "medium"}},
        {"id": "off", "supportsReasoning": False},
        {"id": "unspecified"},
    ]}))
    (tmp_path / "models_cache.json").write_text(json.dumps({"models": [
        {"slug": "five", "display_name": "Five"},
        {"slug": "four", "default_reasoning_level": "max", "supported_reasoning_levels":
            [{"effort": level} for level in ["low", "medium", "high", "max", "max"]]},
        {"slug": "one", "supported_reasoning_levels": [{"effort": "high"}]},
    ]}))
    info = workspace_agent.session_status()
    models = {m["id"]: m for m in info["models"]}
    assert info["localEffort"] == "max"
    assert models["five"]["efforts"] == five
    assert models["five"]["defaultEffort"] == "medium"
    assert models["four"]["efforts"] == ["low", "medium", "high", "max"]
    assert models["four"]["defaultEffort"] == "max"
    assert models["one"]["efforts"] == ["high"]
    assert models["off"]["efforts"] == []
    assert "efforts" not in models["unspecified"]


def test_live_model_efforts_are_paginated_and_sent_verbatim(workspace_env, tmp_path, monkeypatch):
    log = _install_fake_app_server(tmp_path, monkeypatch, "efforts")
    monkeypatch.setattr(workspace_agent, "_local_chat_models", lambda profile: [
        {"id": "fixed", "efforts": ["medium"]}, {"id": "fake-model", "efforts": ["low", "medium", "high"]},
    ])
    pid = _create(workspace_env)["id"]
    for effort in ("xhigh", "max", "ultra"):
        ws.start_workspace_turn(pid, message="测试档位", model_id="fake-model", attachments={"effort": effort})
        latest = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p["turns"][-1])
        assert latest["status"] == ("failed" if effort == "ultra" else "succeeded")
    assert "不支持所选推理强度" in latest["error"]
    models = workspace_agent.catalog(pid)["models"]
    assert [m["id"] for m in models] == ["fixed", "fake-model"]
    assert models[0]["efforts"] == []
    assert models[1]["efforts"] == ["low", "medium", "high", "xhigh", "max"]
    assert models[1]["defaultEffort"] == "high"
    requests = [json.loads(line) for line in log.read_text().splitlines()]
    assert [r["params"]["effort"] for r in requests if r.get("method") == "turn/start"] == ["xhigh", "max"]


def test_workspace_agent_turn_uses_fake_app_server(workspace_env, tmp_path, monkeypatch):
    log_path = _install_fake_app_server(tmp_path, monkeypatch, "ok")
    item = _create(workspace_env)
    pid = item["id"]
    started = ws.start_workspace_turn(pid, message="把标题改成你好")
    assert started["turns"][-1]["status"] in {"queued", "running", "succeeded"}
    detail = _wait(
        lambda: (d := ws.get_workspace(pid)) and d["turns"][-1]["status"] == "succeeded" and d
    )
    turn = detail["turns"][-1]
    assert turn["assistantText"].strip() == "已完成本轮修改：index.html。"
    assert turn["threadId"] == "thread-ws-1"
    assert turn["resultRevision"]
    assert detail["threadId"] == "thread-ws-1"
    event_types = {event["type"] for event in detail["events"]}
    assert {
        "agent.status",
        "agent.message",
        "agent.command_started",
        "agent.command_completed",
    } <= event_types

    workspace_agent.shutdown_all()
    ws.start_workspace_turn(pid, message="再改一下", attachments={"points":[{"time":1.25,"x":0.5,"y":0.25,"text":"上移"}]})
    _wait(
        lambda: len(ws.get_workspace(pid)["turns"]) == 2
        and ws.get_workspace(pid)["turns"][-1]["status"] == "succeeded"
    )
    entries = [json.loads(line) for line in log_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    assert any(entry.get("method") == "thread/start" for entry in entries)
    assert any(entry.get("method") == "thread/resume" for entry in entries)
    assert any(e.get("method") == "turn/start" and "上移" in e["params"]["input"][0]["text"] for e in entries)
    assert any(e["type"] == "user.annotations" for e in ws.get_workspace(pid)["events"])
    assert any(
        entry.get("method") == "turn/start"
        and entry.get("params", {}).get("sandboxPolicy", {}).get("type") == "workspaceWrite"
        for entry in entries
    )


def test_workspace_agent_approval_auto_deny_and_cancel(workspace_env, tmp_path, monkeypatch):
    env = workspace_env
    log_path = _install_fake_app_server(tmp_path, monkeypatch, "approval")
    item = _create(env)
    pid = item["id"]
    ws.start_workspace_turn(pid, message="删除临时文件", permission="approval")
    detail = _wait(lambda: (d := ws.get_workspace(pid)) and d["pendingApprovals"] and d)
    approval = detail["pendingApprovals"][0]
    assert approval["method"] == "item/commandExecution/requestApproval"
    with pytest.raises(KeyError):
        ws.resolve_approval(approval["id"], "accept", "invalid-project")
    with pytest.raises(ValueError, match="当前回合"):
        ws.restore_revision(pid, item["currentRevision"])
    with pytest.raises(ValueError, match="当前回合"):
        ws.save_variables(pid, {"title":"busy"})
    ws.resolve_approval(approval["id"], "accept")
    detail = _wait(
        lambda: (d := ws.get_workspace(pid)) and d["turns"][-1]["status"] == "succeeded" and d
    )
    assert detail["pendingApprovals"] == []
    entries = [json.loads(line) for line in log_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    replies = [entry for entry in entries if entry.get("id") == 6001]
    assert replies and replies[0]["result"]["decision"] == "accept"

    ws.start_workspace_turn(pid, message="越权操作", permission="auto")
    detail = _wait(
        lambda: len(ws.get_workspace(pid)["turns"]) == 2
        and ws.get_workspace(pid)["turns"][-1]["status"] == "succeeded"
        and ws.get_workspace(pid)
    )
    assert detail["pendingApprovals"] == []
    event_types = {event["type"] for event in detail["events"]}
    assert "agent.approval_denied" in event_types

    monkeypatch.setenv("PMH_FAKE_MODE", "cancel")
    cancel_item = _create(env)
    cancel_pid = cancel_item["id"]
    started = ws.start_workspace_turn(cancel_pid, message="先等等")
    turn_id = started["turns"][-1]["id"]
    _wait(lambda: ws.get_workspace(cancel_pid)["turns"][-1]["status"] == "running")
    result = workspace_agent.cancel_turn(cancel_pid, turn_id)
    assert result["ok"] is True
    detail = _wait(
        lambda: (d := ws.get_workspace(cancel_pid)) and d["turns"][-1]["status"] == "cancelled" and d
    )
    assert detail["revisions"][0]["incomplete"] is True


def test_workspace_settings_restart_sidecar_only_when_root_changes(tmp_path, monkeypatch):
    init_db()
    original = ws.workspace_settings()
    calls: list[bool] = []
    monkeypatch.setattr(hyperframes_worker, "ensure_sidecar_running", lambda: calls.append(True) or True)
    try:
        updated = ws.save_workspace_settings(
            {"projectsRoot": str(tmp_path / "projects")}
        )
        assert updated["projectsRoot"] == str(tmp_path / "projects")
        assert "defaultPermission" not in updated
        assert calls
        before = len(calls)
        ws.save_workspace_settings(
            {"projectsRoot": str(tmp_path / "projects")}
        )
        assert len(calls) == before
    finally:
        ws.save_workspace_settings(
            {"projectsRoot": original["projectsRoot"]}
        )
    assert hyperframes_worker._sidecar_matches({"projectsRoot": "/a/b"}, "/a/b")
    assert not hyperframes_worker._sidecar_matches({"projectsRoot": "/a/b"}, "/a/c")
    assert hyperframes_worker._sidecar_matches({}, "/a/b")


def test_archived_studio_rejects_writes(workspace_env):
    from backend.app import app
    from fastapi.testclient import TestClient
    client = TestClient(app)
    assert client.get("/api/studio/legacy/projects").status_code == 200
    for method, path in (
        ("POST","projects"), ("DELETE","projects/old"), ("PUT","projects/old"),
        ("POST","projects/old/render"), ("POST","projects/old/approve"),
        ("POST","conversations"), ("POST","conversations/c/turns/t/materialize"),
    ):
        res = client.request(method, "/api/studio/" + path, json={})
        assert res.status_code == 410 and "归档" in res.json()["detail"]


def test_promotions_need_credits_and_entry(workspace_env):
    item = _create(workspace_env)
    pid = item["id"]
    root = ws.workspace_dir(pid)
    for name in ("unused", "missing-entry"):
        folder = root / "submissions" / name
        folder.mkdir()
        (folder / "motion.json").write_text(json.dumps({"id":name}))
    (root / "submissions/unused/index.html").write_text("<html></html>")
    (root / "credits.json").write_text('{"motions":["missing-entry"]}')
    rev = ws.create_snapshot(pid)
    assert [x["id"] for x in ws.get_workspace(pid)["pendingSubmissions"]] == ["missing-entry"]
    result = ws._promote_submissions(pid, rev["id"], {"missing-entry"})
    assert not result["promoted"]
    assert len(result["errors"]) == 1 and "index.html" in result["errors"][0]["error"]
    assert not ws.get_motion("workspace:unused")


def test_failed_turn_and_interrupted_approval_recover(workspace_env, tmp_path, monkeypatch):
    _install_fake_app_server(tmp_path, monkeypatch, "fail")
    item = _create(workspace_env)
    pid = item["id"]
    ws.start_workspace_turn(pid, message="测试失败")
    _wait(lambda: ws.get_workspace(pid)["turns"][-1]["status"] == "failed")
    assert ws.current_revision(pid)["incomplete"]
    assert ws.current_revision(pid)["id"] != item["currentRevision"]
    turn_id = ws.get_workspace(pid)["turns"][0]["id"]
    with db() as conn:
        conn.execute("UPDATE workspace_turns SET status='running' WHERE id=?", (turn_id,))
    ws.create_approval(turn_id,pid,"item/commandExecution/requestApproval",1,{})
    ws.recover_workspace_turns()
    project = ws.get_workspace(pid)
    assert not project["running"] and not project["pendingApprovals"]
    assert "中断" in project["turns"][0]["error"]


def test_skill_install_and_refresh_preserve_extra_files(tmp_path,monkeypatch):
    init_db()
    monkeypatch.setattr(Path,"home",lambda: tmp_path)
    target = tmp_path / ".tcodex/skills/personal-motion-hub"
    target.parent.mkdir(parents=True)
    target.symlink_to(ws.ROOT/"skills/personal-motion-hub", target_is_directory=True)
    result = ws.install_skill()
    assert target.is_symlink() and all(entry["current"] for entry in result["targets"])
    other = tmp_path / ".agents/skills/personal-motion-hub"
    (other/"private.md").write_text("keep")
    (other/"SKILL.md").write_text("old")
    assert not ws.skill_install_status()["targets"][1]["current"]
    ws.install_skill()
    assert (other/"private.md").read_text()=="keep"
    assert all(entry["current"] for entry in ws.skill_install_status()["targets"])


def test_workspace_review_rejects_agent_and_preview_only_renders(workspace_env):
    from backend.app import app
    from fastapi.testclient import TestClient
    p = _create(workspace_env, durationSeconds=5)
    client = TestClient(app)
    pid = p["id"]
    response = client.post(f"/api/workspaces/{pid}/approve",
                           headers={"X-PMH-Actor":"agent"},json={"confirmedByUser":True})
    assert response.status_code == 403
    output = ws.project_dir(pid) / "renders/draft.mp4"
    output.write_bytes(b"draft")
    workspace_env["render_state"].update(status="succeeded",output=str(output))
    r = ws.start_workspace_render(pid,kind="draft")
    _wait(lambda: ws.get_render(pid,r["id"])["status"] == "succeeded")
    with pytest.raises(ValueError,match="正式成片"):
        ws.approve_workspace(pid,confirmed_by_user=True,render_id=r["id"])
    with pytest.raises(ValueError,match="没有成功渲染"):
        ws.approve_workspace(pid,confirmed_by_user=True)


def test_workspace_failed_reference_cleans_up_and_protects_title(workspace_env):
    before = set(workspace_env["projects"].iterdir())
    with pytest.raises(ValueError,match="参考视频文件不存在"):
        _create(workspace_env,reference={"filePath":str(workspace_env["tmp"]/"absent.mp4")})
    assert set(workspace_env["projects"].iterdir()) == before
    title = "It's <spring> & morning"
    item = _create(workspace_env,title=title)
    assert item["variables"]["declarations"][0]["default"] == title
    workspace = ws.workspace_dir(item["id"])
    assert "&lt;spring&gt;" in (workspace/"index.html").read_text()
    saved = ws.save_variables(item["id"], {"title":"</script>Example"})
    index = workspace.parent / "preview" / saved["revision"]["id"] / "index.html"
    assert "</script>Example" not in index.read_text()
    assert r"\u003c/script>Example" in index.read_text()


def test_single_port_preview_and_worker_lifecycle(workspace_env, monkeypatch):
    from fastapi.testclient import TestClient
    from backend.app import app
    from backend.config import PORT

    # The app runs in process. The worker must never open a TCP listener.
    monkeypatch.setattr(hyperframes_worker, "SIDECAR_LOG", workspace_env["tmp"] / "sidecar.log")
    project = _create(workspace_env)
    url = project["previewUrl"]
    assert url.startswith(f"http://localhost:{PORT}/preview/")
    index = url.replace("__preview", "index.html")
    with TestClient(app, base_url=f"http://127.0.0.1:{PORT}") as client:
        info = client.get("/api/workspaces/sidecar").json()
        assert info["available"] and info["port"] == PORT
        assert info["health"]["transport"] == "unix"
        socket = Path(hyperframes_worker._socket_path())
        assert socket.is_socket()
        assert "hyperframes-player" in client.get(url).text
        assert "data-composition-id" in client.get(index).text
        part = client.get(index, headers={"Range":"bytes=0-3"})
        assert part.status_code == 206 and part.content == b"<!do"
        assert part.headers["content-range"].startswith("bytes 0-3/")
        vendor = client.get(f"http://localhost:{PORT}/vendor/hyperframes-player.js")
        assert vendor.status_code == 200 and "javascript" in vendor.headers["content-type"]
        assert client.get(f"http://localhost:{PORT}/api/workspaces").status_code == 404
        assert client.get(url.replace("localhost","127.0.0.1"), follow_redirects=False).headers["location"] == url
        assert client.get(f"http://localhost:{PORT}/studio", follow_redirects=False).headers["location"] == f"http://127.0.0.1:{PORT}/studio"
    assert not socket.exists()
    assert hyperframes_worker._sidecar_process is None


def test_codex_question_stream_queue_and_steer(workspace_env, tmp_path, monkeypatch):
    from backend.app import app
    from fastapi.testclient import TestClient
    from backend.services import workspace_chat as chat
    log = _install_fake_app_server(tmp_path, monkeypatch, "questions")
    project = _create(workspace_env)
    pid = project["id"]
    url = "/api/workspaces/" + pid
    client = TestClient(app)
    with client.websocket_connect(url+"/stream") as stream:
        assert stream.receive_json()["items"] == []
        started = client.post(url+"/turns",json={
            "message":"做个片头","attachments":{"mode":"plan","effort":"medium"},
        }).json()
        tid = started["turns"][-1]["id"]
        assert stream.receive_json()["items"]
    detail = _wait(lambda: (p:=ws.get_workspace(pid)) and p["pendingApprovals"] and p)
    question = detail["pendingApprovals"][0]
    assert question["method"] == "item/tool/requestUserInput"
    events = detail["events"]
    assert {"agent.diff","agent.output","agent.usage","agent.plan","agent.message_delta"} <= {e["type"] for e in events}
    after = events[-2]["id"]
    with client.websocket_connect(url+f"/stream?after={after}") as stream:
        assert stream.receive_json()["items"][0]["id"] == events[-1]["id"]
    assert client.post(url+"/turns",json={"dispatch":"steer","turnId":"stale","message":"old"}).status_code == 409
    assert client.post(url+"/turns",json={"dispatch":"steer","turnId":tid,"message":"保留标题"}).status_code == 200
    for message in ("修改节奏", "不要发送"):
        queue = client.post(url+"/turns",json={"dispatch":"queue","message":message,"attachments":{"mode":"plan"}}).json()["queue"]
    assert len(queue) == 2
    assert client.post(url+"/queue/"+queue[0]["id"],json={"action":"edit","message":"放慢节奏"}).status_code == 200
    assert client.post(url+"/queue/"+queue[1]["id"],json={"action":"delete"}).status_code == 200
    action = url+"/approvals/"+question["id"]
    assert client.post(action,json={"decision":"accept"}).status_code == 400
    assert ws.get_workspace(pid)["pendingApprovals"]
    assert client.post(action,json={"decision":"accept","response":{"color":"深蓝色"}}).status_code == 200
    detail = _wait(lambda: (p:=ws.get_workspace(pid)) and len(p["turns"]) == 2 and not p["running"] and p)
    assert not detail["queue"] and not detail["pendingApprovals"]
    assert [turn["status"] for turn in detail["turns"]] == ["succeeded","succeeded"]
    assert "深蓝色" in detail["turns"][0]["assistantText"]
    assert detail["turns"][1]["userText"] == "放慢节奏"
    requests = [json.loads(line) for line in log.read_text().splitlines()]
    turns = [r["params"] for r in requests if r.get("method") == "turn/start"]
    assert turns[0]["effort"] == "medium"
    assert all("固定时长 10 秒" in t["input"][0]["text"] for t in turns)
    assert "固定时长 10 秒" in next(r for r in requests if r.get("method") == "turn/steer")["params"]["input"][0]["text"]
    assert turns[1]["collaborationMode"]["mode"] == "plan"
    assert turns[1]["collaborationMode"]["settings"]["model"] == "fake-model"
    assert next(r for r in requests if r.get("method")=="turn/steer")["params"]["expectedTurnId"] == "turn-1"
    assert any(r.get("id")==7201 and r["result"]["answers"]["color"]["answers"]==["深蓝色"] for r in requests)
    assert "personal-motion-hub" in chat.context_catalog(pid)["skills"]
    assert chat.context_catalog(pid)["models"][0]["efforts"] == ["medium","high"]


def test_codex_queue_after_stop(workspace_env, tmp_path, monkeypatch):
    from backend.services import workspace_chat as chat
    _install_fake_app_server(tmp_path,monkeypatch,"cancel")
    pid = _create(workspace_env)["id"]
    first = ws.start_workspace_turn(pid,message="开始")
    _wait(lambda:ws.get_workspace(pid)["turns"][-1]["status"] == "running")
    chat.enqueue(pid,{"message":"不要自动发"})
    workspace_agent.cancel_turn(pid,first["turns"][0]["id"])
    detail = _wait(lambda: (p:=ws.get_workspace(pid)) and not p["running"] and p)
    assert detail["queue"][0]["message"] == "不要自动发"
    assert len(detail["turns"]) == 1


def test_codex_mcp_form_response(workspace_env,tmp_path,monkeypatch):
    log = _install_fake_app_server(tmp_path,monkeypatch,"mcp")
    pid = _create(workspace_env)["id"]
    ws.start_workspace_turn(pid,message="等待 MCP")
    request = _wait(lambda:ws.get_workspace(pid)["pendingApprovals"])[0]
    assert request["method"]=="mcpServer/elicitation/request"
    with pytest.raises(ValueError):
        ws.resolve_approval(request["id"],"accept",pid,{})
    ws.resolve_approval(request["id"],"accept",pid,{"width":720,"unused":2})
    _wait(lambda:ws.get_workspace(pid)["turns"][-1]["status"]=="succeeded")
    responses=[json.loads(line) for line in log.read_text().splitlines()]
    assert next(r for r in responses if r.get("id")==7202)["result"]=={"action":"accept","content":{"width":720}}


def test_codex_files_images_skills_and_branch(workspace_env,tmp_path,monkeypatch):
    from io import BytesIO
    from PIL import Image
    from backend.services import workspace_chat as chat
    log = _install_fake_app_server(tmp_path,monkeypatch,"ok")
    pid=_create(workspace_env)["id"]
    buf=BytesIO()
    Image.new("RGB",(48,48),"white").save(buf,"PNG")
    buf.seek(0)
    image=chat.upload(pid,"点选.png",buf)
    file=chat.upload(pid,"brief.md",BytesIO(b"brief"))
    def fake_frame(folder,out_dir,at):
        assert at==[1.2]
        Image.new("RGB",(200,100),"white").save(Path(out_dir)/"frame.png")
        return {"ok":True}
    with monkeypatch.context() as m:
        m.setattr(hyperframes_worker,"snapshot",fake_frame)
        sample=chat.frame(pid,ws.current_revision(pid)["id"],1.2,0.5,0.5)
        with Image.open(chat.attachment_path(pid,sample["id"])) as im:
            assert im.getpixel((108,50)) != (255,255,255)
    with pytest.raises(ValueError):
        chat.validate_context(pid,{"files":["../project.json"]})
    monkeypatch.setattr(chat,"skills",lambda project_id:{"example":"/example/SKILL.md"})
    rev=ws.current_revision(pid)["id"]
    ws.save_variables(pid,{"title":"新版"})
    data=chat.file_diff(pid,rev,ws.current_revision(pid)["id"],"variables.json")
    assert "新版" in data["diff"]
    ws.start_workspace_turn(pid,message="附件",attachments={"attachments":[image,file],"skills":["example"],"files":["index.html"]})
    t=_wait(lambda: (p:=ws.get_workspace(pid)) and not p["running"] and p["turns"][0])
    assert t["status"]=="succeeded"
    branch=chat.fork_project(pid,t["id"])
    workspace_env["workspaces"].append(branch["id"])
    assert branch["parent"]["projectId"]==pid and branch["variables"]["overrides"]["title"]=="新版"
    ws.start_workspace_turn(branch["id"],message="在分支修改")
    _wait(lambda: not ws.get_workspace(branch["id"])["running"])
    records=[json.loads(line) for line in log.read_text().splitlines()]
    inputs=next(r for r in records if r.get("method")=="turn/start")["params"]["input"]
    assert [i["type"] for i in inputs]==["text","localImage","skill"]
    assert "brief.md" in inputs[0]["text"] and "index.html" in inputs[0]["text"]
    assert next(r for r in records if r.get("method")=="thread/fork")["params"]["lastTurnId"]==t["turnId"]
    assert ws.get_workspace(branch["id"])["threadId"] != ws.get_workspace(pid)["threadId"]


def test_parallel_codex_history_isolation(workspace_env, tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    from backend.app import app
    _install_fake_app_server(tmp_path, monkeypatch, "questions")
    ids = [_create(workspace_env, title=f"分项目{i}")["id"] for i in (1,2)]
    client = TestClient(app)
    for i,pid in enumerate(ids):
        ws.start_workspace_turn(pid,message=f"独立片头{i}",permission="approval")
    def ready():
        results = [ws.get_workspace(pid) for pid in ids]
        if all(p["pendingApprovals"] for p in results):
            return results
    a,b = _wait(ready)
    sessions = {s["projectId"]:s for s in workspace_agent.session_status()["sessions"]}
    assert all(sessions[pid]["busy"] for pid in ids)
    assert sessions[ids[0]]["pid"] != sessions[ids[1]]["pid"]
    items = client.get("/api/workspaces/history",params={"q":"独立片头"}).json()["items"]
    assert {p["id"] for p in items if p["running"] and p["pending"]} == set(ids)
    assert client.get("/api/workspaces/history",params={"q":"独立片头1"}).json()["items"][0]["id"] == ids[1]
    ws.resolve_approval(b["pendingApprovals"][0]["id"],"accept",ids[1],{"color":"浅橙色"})
    _wait(lambda:not ws.get_workspace(ids[1])["running"])
    assert ws.get_workspace(ids[0])["pendingApprovals"]
    ws.resolve_approval(a["pendingApprovals"][0]["id"],"accept",ids[0],{"color":"深蓝色"})
    _wait(lambda:not ws.get_workspace(ids[0])["running"])
    assert "深蓝色" in ws.get_workspace(ids[0])["turns"][-1]["assistantText"]
    assert "浅橙色" in ws.get_workspace(ids[1])["turns"][-1]["assistantText"]


def test_project_settings_live_in_composer(workspace_env,monkeypatch):
    monkeypatch.setattr(ws,"workspace_settings",lambda: {"projectsRoot":str(workspace_env["projects"]),"defaultPermission":"full"})
    item=ws.create_workspace({"title":"画幅","width":720,"height":1280,"fps":24,"durationSeconds":6})
    workspace_env["workspaces"].append(item["id"])
    assert item["permission"] == "auto"
    assert (item["width"], item["height"]) == (720,1280)
    index=(ws.workspace_dir(item["id"])/"index.html").read_text()
    assert 'data-fps="24"' in index and 'data-duration="6.0"' in index
    started=[]
    monkeypatch.setattr(hyperframes_worker,"start_render",lambda *args,**kwargs: started.append(kwargs) or {"id":"fake"})
    ws.start_workspace_render(item["id"])
    assert started[0]["fps"]==24
    ws.cancel_workspace_render(item["id"])
    other=_create(workspace_env,permission="approval")
    assert other["permission"]=="approval"
    assert ws.get_workspace(item["id"])["permission"]=="auto"


def test_history_includes_read_only_conversations_and_search(workspace_env):
    from backend.app import app
    from fastapi.testclient import TestClient
    title = "history-" + uuid.uuid4().hex
    pid = _create(workspace_env, title=title)["id"]
    cid = uuid.uuid4().hex
    now = now_iso()
    with db() as conn:
        conn.execute("""INSERT INTO studio_conversations
            (id,title,provider_id,model_id,status,turn_count,created_at,updated_at)
            VALUES (?, '归档对话','legacy','legacy','idle',1,?,?)""", (cid,now,now))
        conn.execute("""INSERT INTO studio_turns
            (id,conversation_id,seq,user_text,status,provider_id,model_id,assistant_text,created_at,updated_at)
            VALUES (?,?,1,'原始需求','succeeded','legacy','legacy',?,?,?)""",
            (uuid.uuid4().hex,cid,title,now,now))
    try:
        client = TestClient(app)
        result = client.get("/api/workspaces/history",params={"q":title}).json()
        assert result["total"]==2
        assert {i["id"]:i["archived"] for i in result["items"]} == {pid:False,cid:True}
        second = client.get("/api/workspaces/history",params={"q":title,"offset":1,"limit":1}).json()
        assert second["items"]==result["items"][1:]
        assert client.get(f"/api/studio/conversations/{cid}").json()["turns"][0]["assistantText"]==title
    finally:
        with db() as conn:
            conn.execute("DELETE FROM studio_conversations WHERE id=?",(cid,))


def test_codex_connection_create_edit_activate_and_runtime(workspace_env, tmp_path, monkeypatch):
    from backend.app import app
    from fastapi.testclient import TestClient
    from backend.db import get_setting, set_setting
    fake = _install_fake_app_server(tmp_path,monkeypatch,"ok")
    command = tmp_path/"codex"
    command.symlink_to(tmp_path/"fake-app-server")
    config = tmp_path/"home"
    config.mkdir()
    (config/"config.toml").write_text('model = "test-codex"\n')
    client=TestClient(app)
    route="/api/workspaces/agent/connections"
    with db() as conn:
        previous=get_setting(conn,"workspace_codex_connections",None)
        conn.execute("DELETE FROM settings WHERE key='workspace_codex_connections'")
    try:
        assert client.post(route,json={"name":"错误路径","command":"relative"}).status_code==400
        assert client.post(route,json={"name":"不支持","command":"/bin/echo"}).status_code==400
        original=client.get("/api/workspaces/agent").json()
        assert len(original["connections"])==1
        data={"name":"测试连接","command":str(command),"home":str(config)}
        added=client.post(route,json=data).json()
        assert len(added["connections"])==2 and added["active"]=="local"
        identity=added["connections"][-1]["id"]
        updated=client.put(route+"/"+identity,json={**data,"name":"第二个 Codex"}).json()
        assert updated["connections"][-1]["name"]=="第二个 Codex"
        active=client.post(route+"/"+identity+"/activate").json()
        assert active["localModel"]=="test-codex" and active["executable"]==str(command)
        pid=_create(workspace_env)["id"]
        ws.start_workspace_turn(pid,message="你好")
        _wait(lambda: not ws.get_workspace(pid)["running"])
        assert ws.get_workspace(pid)["turns"][0]["status"]=="succeeded"
        assert workspace_agent._sessions[pid].connection["id"]==identity
        assert client.post(route+"/local/activate").json()["active"]=="local"
        ws.start_workspace_turn(pid,message="切换后再发")
        _wait(lambda: not ws.get_workspace(pid)["running"])
        assert workspace_agent._sessions[pid].connection["id"]=="local"
    finally:
        with db() as conn:
            if previous is None:
                conn.execute("DELETE FROM settings WHERE key='workspace_codex_connections'")
            else:
                set_setting(conn,"workspace_codex_connections",previous)


def test_smart_duration_survives_resume_fork_and_restore(workspace_env, tmp_path, monkeypatch):
    from backend.app import app
    from backend.services import workspace_chat as chat
    from fastapi.testclient import TestClient
    log = _install_fake_app_server(tmp_path, monkeypatch, "ok")
    client = TestClient(app)
    response = client.post("/api/workspaces", json={
        "prompt": "做一段竖屏动画", "width": 720, "height": 1280, "fps": 24, "durationMode": "auto",
    })
    assert response.status_code == 200
    project = response.json()
    pid = project["id"]
    workspace_env["workspaces"].append(pid)
    url = "/api/workspaces/" + pid
    root = ws.project_dir(pid)
    spec = {"durationMode": "auto", "durationSeconds": None, "width": 720, "height": 1280, "fps": 24}
    assert project["videoSpec"] == spec == json.loads((root / "project.json").read_text())["videoSpec"]
    assert project["durationPending"] and project["durationSeconds"] is None
    assert client.post(url + "/render", json={}).status_code == 409
    index = root / "workspace/index.html"
    index.write_text(ws._starter_index_html("自主选时", 720, 1280, 8.75, 24))
    ws.start_workspace_turn(pid, message="让节奏适合内容")
    detail = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    first = detail["currentRevision"]
    assert detail["durationSeconds"] == 8.75 and not detail["specError"]
    assert detail["videoSpec"] == spec and not detail["durationPending"]
    assert ws._load_manifest(pid, first)["composition"]["durationSeconds"] == 8.75
    assert detail["turns"][-1]["userText"] == "让节奏适合内容"
    fixed = {**spec, "durationMode": "fixed", "durationSeconds": 6.5}
    assert client.patch(url, json={"videoSpec": fixed}, headers={"X-PMH-Actor": "agent"}).status_code == 403
    changed = client.patch(url, json={"videoSpec": fixed}).json()
    assert changed["currentRevision"] != first
    assert changed["videoSpec"] == fixed and "6.5 秒" in changed["specError"]
    assert ws.workspace_diff(pid, first, changed["currentRevision"])["specChange"] == {"before": spec, "after": fixed}
    assert client.post(url + "/render", json={}).status_code == 409
    workspace_agent.shutdown_all()
    index.write_text(ws._starter_index_html("指定时长", 720, 1280, 6.5, 24))
    ws.start_workspace_turn(pid, message="修改节奏")
    updated = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    assert updated["durationSeconds"] == 6.5 and not updated["specError"]
    calls = [json.loads(line) for line in log.read_text().splitlines()]
    instructions = next(c["params"]["developerInstructions"] for c in calls if c.get("method") == "thread/start")
    turns = [c["params"]["input"][0]["text"] for c in calls if c.get("method") == "turn/start"]
    assert "智能时长" in instructions and "自主决定" in instructions
    assert "智能时长" in turns[0] and "固定时长 6.5 秒" in turns[1]
    assert all("720×1280" in text and "24 fps" in text and "9:16" in text for text in turns)
    assert "10 秒" not in turns[0]
    child = chat.fork_project(pid, detail["turns"][-1]["id"])
    workspace_env["workspaces"].append(child["id"])
    assert child["videoSpec"] == spec and child["durationSeconds"] == 8.75
    ws.restore_revision(pid, first)
    assert ws.get_workspace(pid)["durationSeconds"] == 8.75
    assert ws.project_spec(pid) == spec == json.loads((root / "project.json").read_text())["videoSpec"]
    ws.restore_revision(pid, project["currentRevision"])
    assert ws.get_workspace(pid)["durationPending"]


def test_video_spec_checks_root_and_preview_before_render(workspace_env, monkeypatch):
    p = _create(workspace_env, durationSeconds=7)
    pid = p["id"]
    root = ws.project_dir(pid)
    index = root / "workspace/index.html"
    start = index.read_text()
    for old, new, error in (
        ('data-width="1920"', 'data-width="1280"', '宽度'),
        ('data-height="1080"', 'data-height="720"', '高度'),
        ('data-duration="7.0"', 'data-duration="3"', '时长'),
        ('data-fps="30"', 'data-fps="24"', '帧率'),
        ('data-fps="30"', '', 'data-fps'),
        ('data-duration="7.0"', 'data-duration="NaN"', 'data-duration'),
    ):
        index.write_text('<!-- data-duration="7.0" --><div data-duration="7"></div>' + start.replace(old, new, 1))
        ws.create_snapshot(pid)
        assert error in ws.get_workspace(pid)["specError"]
        with pytest.raises(ValueError, match=error):
            ws.start_workspace_render(pid)
    ws.restore_revision(pid, p["currentRevision"])
    with pytest.raises(ValueError, match="帧率"):
        ws.start_workspace_render(pid, fps=60)
    with pytest.raises(ValueError, match="分辨率"):
        ws.start_workspace_render(pid, resolution="720p")
    preview = root / "preview" / ws.current_revision(pid)["id"] / "index.html"
    preview.write_text(preview.read_text().replace('data-fps="30"', 'data-fps="50"'))
    with pytest.raises(ValueError, match="帧率"):
        ws.start_workspace_render(pid)
    assert not ws.latest_render(pid)


def test_smart_render_checks_result_against_exact_snapshot(workspace_env, monkeypatch):
    p = _create(workspace_env, durationMode="auto", durationSeconds=99)
    pid = p["id"]
    root = ws.project_dir(pid)
    index = root / "workspace/index.html"
    index.write_text(ws._starter_index_html("过长", duration=301))
    ws.create_snapshot(pid)
    with pytest.raises(ValueError, match="智能时长"):
        ws.start_workspace_render(pid)
    index.write_text(ws._starter_index_html("有效", duration=7.25))
    first = ws.create_snapshot(pid)
    output = root / "renders/result.mp4"
    output.write_bytes(b"mock video")
    state = workspace_env["render_state"]
    probe = {"duration": 7.25, "width": 1920, "height": 1080, "fps": 30}
    monkeypatch.setattr(ws, "probe_video", lambda path: probe)
    for key, wrong in (("width", 1280), ("height", 720), ("fps", 25), ("duration", 7.5), ("video_duration", 6)):
        old = probe.get(key)
        probe[key] = wrong
        state.update(status="succeeded", output=str(output))
        render = ws.start_workspace_render(pid)
        result = _wait(lambda: (r := ws.get_render(pid, render["id"])) and r["status"] != "running" and r)
        assert result["status"] == "failed" and result["stage"] == "spec_error"
        assert "成片规格不符" in result["error"] and not result["output_path"]
        probe[key] = old
    assert not any(a["kind"] == "render" for a in ws.get_workspace(pid)["artifacts"])
    state.update(status="running")
    good = ws.start_workspace_render(pid)
    index.write_text(ws._starter_index_html("新版本", duration=12))
    ws.create_snapshot(pid)
    assert ws.get_workspace(pid)["durationSeconds"] == 12
    probe["duration"] = 7.267
    state.update(status="succeeded", output=str(output))
    saved = _wait(lambda: (r := ws.get_render(pid, good["id"])) and r["status"] == "succeeded" and r)
    assert saved["revision_id"] == first["id"]


def test_video_spec_bad_inputs_and_legacy_project(workspace_env):
    for payload in ({"durationMode": "bad"}, {"durationSeconds": -2}, {"durationSeconds": float("nan")},
                    {"fps": 45}, {"width": 5000}, {"durationSeconds": 301}):
        with pytest.raises(ValueError):
            _create(workspace_env, **payload)
    p = _create(workspace_env, width=1080, height=1920, fps=60, durationSeconds=8)
    pid = p["id"]
    path = ws.project_dir(pid) / "snapshots" / (p["currentRevision"] + ".json")
    manifest = json.loads(path.read_text())
    for name in ("videoSpec", "composition", "starterIndexHash"):
        del manifest[name]
    path.write_text(json.dumps(manifest))
    (ws.project_dir(pid) / "project.json").write_text("{}")
    assert ws.get_workspace(pid)["videoSpec"] == p["videoSpec"]
    (ws.workspace_dir(pid) / "index.html").write_text(ws._starter_index_html("不应覆盖规格"))
    ws.create_snapshot(pid)
    assert ws.project_spec(pid) == p["videoSpec"]
    assert "宽度" in ws.get_workspace(pid)["specError"]
