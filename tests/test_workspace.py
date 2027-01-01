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
    monkeypatch.setattr(hyperframes_worker, "check", lambda *args, **kwargs: {
        "ok": True, "result": {"craft": {"enabled": True, "samples": 36, "findings": []}}
    })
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


def test_artifacts_list_live_files_before_snapshot_and_after_interruption(category_env, tmp_path):
    from fastapi.testclient import TestClient
    from backend.app import app

    client = TestClient(app)
    project = _create(category_env)
    pid = project["id"]
    root = ws.workspace_dir(pid)
    url = f"/api/workspaces/{pid}"
    notes = root / "notes"
    file = notes / "分镜 #2.md"
    file.write_text("# 开头\n", encoding="utf-8")
    (notes / "分镜.html").write_text("<h1>片头</h1>")
    (root / ".hyperframes").mkdir()
    (root / ".hyperframes" / "cache.json").write_text("{}")
    (root / ".hidden").write_text("skip")
    (notes / "alias").symlink_to(root / "index.html")
    (root / "nested").symlink_to(notes, target_is_directory=True)
    items = client.get(url + "/files").json()["items"]
    names = {item["path"] for item in items}
    assert {"index.html", "notes/分镜 #2.md", "notes/分镜.html"} <= names
    assert not any(name.startswith((".", "nested/")) or name == "notes/alias" for name in names)
    assert ws.current_revision(pid)["id"] == project["currentRevision"]
    for name in (".hidden", ".hyperframes/cache.json", "notes/alias", "nested/分镜.html",
                 "../project.json", str(file)):
        assert client.get(url + "/file", params={"path": name}).status_code == 404
    meta = next(item for item in items if item["path"] == "notes/分镜 #2.md")
    assert meta["size"] == file.stat().st_size and meta["modified"] > 0
    file.write_text("# 保存的分镜", encoding="utf-8")
    ws.create_snapshot(pid, reason="turn", incomplete=True, force=True)
    result = client.get(url + "/file", params={"path": meta["path"], "text": True})
    assert result.json() == {"text": "# 保存的分镜", "truncated": False}
    download = client.get(url + "/file", params={"path": "notes/分镜.html"})
    assert download.content == (notes / "分镜.html").read_bytes()
    assert download.headers["content-disposition"].startswith("attachment;")
    assert download.headers["content-type"] == "application/octet-stream"
    file.write_bytes(b"a" * (512 * 1024 + 1))
    assert client.get(url + "/file", params={"path": meta["path"], "text": True}).json()["truncated"]
    file.unlink()
    assert client.get(url + "/file", params={"path": meta["path"]}).status_code == 404
    assert client.get("/api/workspaces/unknown/files").status_code == 404


def test_platform_bgm_is_project_ready_for_new_and_existing_workspaces(category_env, tmp_path):
    from backend.services import workspace_chat as chat, creation_categories as categories
    from backend.services.agent_tools import execute_agent_tool

    existing = _create(category_env)
    audio = tmp_path / "audio.wav"
    audio.write_bytes(b"fixture")
    ids = []
    for origin, status in (("upload", "active"), ("url", "active"), ("generated", "pending")):
        bgm = background_music.create_background_music(
            audio, original_name="test.wav", origin=origin, library_status=status,
        )
        assert bgm["canUseInProject"] and "license" not in bgm
        category_env["bgm"].append(bgm["id"])
        ids.append(bgm["id"])
    fresh = _create(category_env, categoryId=categories.VIBE)
    root = ws.project_dir(fresh["id"])
    folder = root / "materials"
    catalog = json.loads((folder / "catalog.json").read_text())
    for group in (catalog["bgms"], json.loads((folder / "bgm.json").read_text())):
        assert {item["id"] for item in group if item["canUseInProject"]} == set(ids)
    for path in (folder / "README.md", root / "workspace" / "AGENTS.md"):
        assert background_music.WORKSPACE_MUSIC_RULE in path.read_text()
    for project in (existing, fresh):
        context = chat.project_context(project["id"], categories.detail(project["categoryId"]), project["currentRevision"])
        assert context["pmh_music"]["value"] == background_music.WORKSPACE_MUSIC_RULE
        assert "许可符合用途" not in context["pmh_category"]["value"]
    assert [m["id"] for m in ws._validate_credits(fresh["id"], {"bgm": ids})["bgm"]] == ids
    search = execute_agent_tool("search_bgm", {"query": "test"})
    assert {s["id"] for s in search["items"] if s["canUseInProject"]} == set(ids)
    with pytest.raises(ValueError, match="不存在的背景音乐"):
        ws._validate_credits(fresh["id"], {"bgm": ["missing"]})
    assert background_music.get_background_music(ids[-1])["libraryStatus"] == "pending"


@pytest.mark.parametrize("version", [1, 2, 6, 7])
def test_vibe_v8_upgrade_preserves_pinned_and_custom_prompts(category_env, monkeypatch, version):
    from backend.services import creation_categories as categories

    cid = categories.VIBE
    old = f"历史分类 v{version} 的选曲与视觉规范"
    monkeypatch.setitem(categories._VIBE_PREDECESSORS, version, hashlib.sha256(old.encode()).hexdigest())
    with db() as conn:
        conn.execute("UPDATE workspace_categories SET version=? WHERE id=?", (version, cid))
    categories._write(cid, version, "我自己写的选曲标准")
    categories.upgrade_builtin_vibe_prompt()
    assert categories.detail(cid)["prompt"] == "我自己写的选曲标准"
    assert not categories._path(cid, 8).exists()

    categories._write(cid, version, old)
    pinned = categories.detail(cid)
    categories.upgrade_builtin_vibe_prompt()
    categories.upgrade_builtin_vibe_prompt()
    current = categories.detail(cid)
    assert current["version"] == 8
    assert "notes/storyboard.json" in current["prompt"]
    assert current["prompt"] == (categories.DEFAULTS / f"{cid}.md").read_text().strip()
    assert "最低 120 秒" in current["prompt"] and "analysisFile" in current["prompt"]
    assert categories.detail(cid, version) == pinned
    assert old in categories.instructions(pinned)
    assert categories.update(cid, version=8, prompt="新的选曲标准")["version"] == 9
    categories.upgrade_builtin_vibe_prompt()
    assert categories.detail(cid)["prompt"] == "新的选曲标准"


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


@pytest.mark.parametrize("with_saved_provider", [True, False])
def test_codex_rename_keeps_configured_cli_and_home(tmp_path, monkeypatch, with_saved_provider):
    from backend.providers import codex, codex_app_server, config_store
    from backend.providers.registry import build_provider

    init_db()
    client = "localcodex"
    home = tmp_path / f".{client}"
    home.mkdir()
    (home / "config.toml").write_text('model = "local-model"\n')
    for name in (client, "codex"):
        (tmp_path / name).symlink_to(sys.executable)
    saved = [{"id": client, "kind": client, "builtin": True, "config": {"home": str(home)}}]
    if not with_saved_provider:
        saved = []
        (home / "tcli").mkdir()
        (home / "tcli/models.json").write_text('{"models":[]}')
    monkeypatch.setattr(config_store, "get_setting", lambda conn, key, default: saved)
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("PATH", str(tmp_path))
    for key in ("PMH_CODEX_APP_SERVER_BIN", "PMH_CODEX_BIN", "PMH_CODEX_HOME", "CODEX_HOME"):
        monkeypatch.delenv(key, raising=False)
    profile = {"id": "local", "name": "本机 Codex", "command": "", "home": ""}
    monkeypatch.setattr(workspace_agent, "connections", lambda: {"active": "local", "items": [profile]})
    config_store.codex_cli_name.cache_clear()
    try:
        status = workspace_agent.session_status()
        assert status["executable"] == str(tmp_path / client)
        assert status["connections"][0]["resolvedHome"] == str(home)
        assert status["localModel"] == "local-model"
        assert ws._skill_targets()[0] == home / "skills/personal-motion-hub"
        assert codex_app_server.resolve_executable() == tmp_path / client
        provider = build_provider(config_store.load_provider_configs()[0])
        assert provider.descriptor.id == client and provider.descriptor.label == "Codex CLI"
        assert provider.executable == tmp_path / client and provider.codex_home == home
        assert codex.codex_home_env(home) == {"CODEX_HOME": str(home), "LOCALCODEX_HOME": str(home)}
        profile["command"] = str(tmp_path / "codex")
        assert workspace_agent.resolve_executable() == tmp_path / "codex"
        assert workspace_agent.connection_home() == tmp_path / ".codex"
        profile["home"] = str(home)
        assert workspace_agent.connection_home() == home
        profile["command"] = str(tmp_path / "missing" / "codex")
        assert workspace_agent.resolve_executable() is None
    finally:
        config_store.codex_cli_name.cache_clear()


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
    turns = [e["params"] for e in entries if e.get("method") == "turn/start"]
    assert [t["input"][0]["text"] for t in turns] == ["把标题改成你好", "再改一下"]
    selection = turns[1]["additionalContext"]["pmh_selection"]
    assert selection["kind"] == "untrusted" and "上移" in selection["value"]
    assert "1.25s" in selection["value"]
    assert any(e["type"] == "user.annotations" for e in ws.get_workspace(pid)["events"])
    assert any(
        entry.get("method") == "turn/start"
        and entry.get("params", {}).get("sandboxPolicy", {}).get("type") == "workspaceWrite"
        for entry in entries
    )


def test_codex_timing_survives_snapshot_and_fork(category_env, tmp_path, monkeypatch):
    from backend.services import workspace_chat as chat

    _install_fake_app_server(tmp_path, monkeypatch, "timed")
    project = _create(category_env)
    pid = project["id"]
    ws.start_workspace_turn(pid, message="修改")
    _wait(lambda: not ws.get_workspace(pid)["running"])
    turn = ws.get_workspace(pid)["turns"][-1]
    assert turn["status"] == "succeeded"
    assert turn["durationMs"] == 4_497_309
    assert turn["finishedAt"] == "2026-12-30T18:37:39+00:00"
    branch = chat.fork_project(pid, turn["id"])
    category_env["workspaces"].append(branch["id"])
    prior = branch["parent"]["history"][-1]
    assert prior["durationMs"] == turn["durationMs"]
    assert prior["finishedAt"] == turn["finishedAt"]


@pytest.mark.parametrize("finish", ["steer", "cancel", "exit"])
def test_long_silent_turn_has_no_runtime_limit(category_env, tmp_path, monkeypatch, finish):
    from types import SimpleNamespace
    from backend.services import workspace_chat as chat

    _install_fake_app_server(tmp_path, monkeypatch, "steer")
    pid = _create(category_env)["id"]
    session = workspace_agent._get_session(pid)
    # Advance only this service's clock, after the provider acknowledged turn/start.
    clock = SimpleNamespace(now=time.monotonic(), sleep=time.sleep)
    clock.monotonic = lambda: clock.now
    monkeypatch.setattr(workspace_agent, "time", clock)
    wait = session._turn_done.wait
    polls = []

    def simulate_long_wait(timeout=None):
        if not polls:
            clock.now += 48 * 60 * 60
        polls.append(clock.now)
        return wait(timeout)

    monkeypatch.setattr(session._turn_done, "wait", simulate_long_wait)
    started = ws.start_workspace_turn(pid, message="长任务")
    tid = started["turns"][-1]["id"]
    _wait(lambda: len(polls) >= 2 or session._closed)
    assert session.busy() and not session._closed
    assert session.idle_seconds() == 0
    assert ws.get_workspace(pid)["turns"][-1]["status"] == "running"

    if finish == "steer":
        chat.enqueue(pid, {"message": "接着做下一轮"})
        original_finalize = ws.finalize_turn
        saved = []

        def finalize(turn_id, **kwargs):
            if turn_id == tid:
                saved.append(session.idle_seconds())
            return original_finalize(turn_id, **kwargs)

        monkeypatch.setattr(ws, "finalize_turn", finalize)
        workspace_agent.steer_turn(pid, tid, "收尾", {})
        done = _wait(lambda: (p := ws.get_workspace(pid)) and len(p["turns"]) == 2 and not p["running"] and p)
        assert saved == [0] and not done["queue"]
        assert [t["status"] for t in done["turns"]] == ["succeeded", "succeeded"]
        _wait(lambda: not session._active_turn_db_id)
        clock.now += 30
        assert session.idle_seconds() == 30
    elif finish == "cancel":
        workspace_agent.cancel_turn(pid, tid)
        done = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
        assert done["turns"][-1]["status"] == "cancelled"
    else:
        session.process.terminate()
        done = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
        assert done["turns"][-1]["status"] == "failed"
        assert "意外退出" in done["turns"][-1]["error"]


def test_legacy_timeout_can_resume_without_auto_retry(category_env, tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    from backend.app import app

    log = _install_fake_app_server(tmp_path, monkeypatch, "fail")
    pid = _create(category_env, categoryId="vibe-knowledge")["id"]
    ws.start_workspace_turn(pid, message="做开头样片", attachments={"files": ["index.html"]})
    failed = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    last = failed["turns"][-1]
    assert not last["legacyTimeout"] and not last["streamDisconnected"]
    workspace_agent.shutdown_all()
    with db() as conn:
        conn.execute("UPDATE workspace_turns SET error='Agent 回合超时' WHERE id=?", (last["id"],))
    monkeypatch.setenv("PMH_FAKE_MODE", "ok")
    client = TestClient(app)
    url = f"/api/workspaces/{pid}"
    saved = client.get(url).json()
    assert len(saved["turns"]) == 1 and saved["turns"][0]["legacyTimeout"]
    payload = {"message": "继续上次中断的任务，保留已有进度。", "turnId": last["id"], "dispatch": "recover"}
    assert client.post(url + "/turns", json=payload).status_code == 200
    done = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    second = done["turns"][-1]
    assert second["status"] == "succeeded" and second["baseRevision"] == last["resultRevision"]
    assert second["category"]["stage"] == "sample"
    calls = [json.loads(line) for line in log.read_text().splitlines()]
    assert any(c.get("method") == "thread/resume" and c["params"]["threadId"] == last["threadId"] for c in calls)
    turns = [c["params"] for c in calls if c.get("method") == "turn/start"]
    assert len(turns) == 2 and "index.html" in turns[1]["additionalContext"]["pmh_selection"]["value"]
    assert client.post(url + "/turns", json=payload).status_code == 409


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


def test_stream_failure_reconnects_on_follow_up_without_replaying_tools(category_env, tmp_path, monkeypatch):
    log = _install_fake_app_server(tmp_path, monkeypatch, "disconnect-once")
    item = _create(category_env, categoryId="vibe-knowledge", durationMode="auto")
    pid = item["id"]
    context = {"effort": "high", "files": ["notes/README.md"]}
    ws.start_workspace_turn(pid, message="讲解日地距离", attachments=context, model_id="fake-model")
    first = _wait(lambda: (d := ws.get_workspace(pid)) and not d["running"] and d)
    failed = first["turns"][-1]
    assert failed["streamDisconnected"] and failed["status"] == "failed"
    assert first["revisions"][0]["incomplete"]
    assert first["currentRevision"] != item["currentRevision"]
    assert [e["payload"]["attempt"] for e in first["events"]
            if e["type"] == "agent.reconnecting"] == [1, 2, 3, 4, 5]
    assert [e["payload"]["message"] for e in first["events"] if e["type"] == "provider.error"] == [
        "stream disconnected before completion: stream closed before response.completed"
    ]
    assert len(first["turns"]) == 1
    ws.start_workspace_turn(pid, message="继续分镜", attachments={"effort": "high"})
    after = _wait(lambda: (d := ws.get_workspace(pid)) and not d["running"] and d)
    assert after["turns"][-1]["status"] == "succeeded"
    assert after["turns"][-1]["category"]["stage"] == "sample"
    assert after["threadId"] != failed["threadId"]
    assert (ws.workspace_dir(pid) / "notes/partial.md").read_text() == "已保存的分镜"
    ws.start_workspace_turn(pid, message="改一下颜色")
    final = _wait(lambda: (d := ws.get_workspace(pid)) and not d["running"] and d)
    assert final["threadId"] == after["threadId"]
    calls = [json.loads(line) for line in log.read_text().splitlines()]
    assert sum(c.get("method") == "initialize" for c in calls) == 2
    assert sum(c.get("method") == "thread/start" for c in calls) == 2
    assert not any(c.get("method") == "thread/resume" for c in calls)
    inputs = [c["params"] for c in calls if c.get("method") == "turn/start"]
    assert len(inputs) == 3
    assert inputs[1]["model"] == "fake-model" and inputs[1]["effort"] == "high"
    assert [p["input"][0]["text"] for p in inputs] == ["讲解日地距离", "继续分镜", "改一下颜色"]
    restored = inputs[1]["additionalContext"]
    assert restored["pmh_history"]["kind"] == "untrusted"
    assert all(t in restored["pmh_history"]["value"] for t in ("讲解日地距离", "notes/README.md"))
    assert "开头 12 秒" in restored["pmh_stage"]["value"]
    assert "动态可视化" in restored["pmh_category"]["value"]
    assert "智能时长" in restored["pmh_video_spec"]["value"]
    assert "pmh_history" not in inputs[2].get("additionalContext", {})


def test_stream_disconnect_without_changes_keeps_revision_after_restart(category_env, tmp_path, monkeypatch):
    log = _install_fake_app_server(tmp_path, monkeypatch, "disconnect")
    item = _create(category_env)
    pid = item["id"]
    for msg in ("开头做个动效", "继续"):
        ws.start_workspace_turn(pid, message=msg)
        project = _wait(lambda: (d := ws.get_workspace(pid)) and not d["running"] and d)
        assert project["turns"][-1]["streamDisconnected"]
        assert project["currentRevision"] == item["currentRevision"]
        assert len(project["revisions"]) == 1
        workspace_agent.shutdown_all()
    calls = [json.loads(line) for line in log.read_text().splitlines()]
    assert sum(c.get("method") == "thread/start" for c in calls) == 2
    assert not any(c.get("method") == "thread/resume" for c in calls)


def test_reconnect_button_keeps_attachments_and_confirmed_stage(category_env, tmp_path, monkeypatch):
    import io
    from fastapi.testclient import TestClient
    from backend.app import app
    from backend.services import workspace_chat as chat

    log = _install_fake_app_server(tmp_path, monkeypatch, "disconnect-once")
    client = TestClient(app)
    item = _create(category_env, categoryId="vibe-knowledge", durationSeconds=60)
    pid = item["id"]
    url = f"/api/workspaces/{pid}/turns"
    assert item["starterPreview"]
    (ws.workspace_dir(pid) / "index.html").write_text(ws._starter_index_html("已通过的样片", duration=60))
    sample = ws.create_snapshot(pid, stage="sample")
    file = chat.upload(pid, "脚本.txt", io.BytesIO(b"script"))
    assert client.post(url, json={
        "message": "确认样片并继续", "sampleRevision": sample["id"], "attachments": {"attachments": [file]},
    }).status_code == 200
    failed = _wait(lambda: (d := ws.get_workspace(pid)) and not d["running"] and d)
    assert not failed["starterPreview"]
    payload = {"dispatch": "recover", "turnId": failed["turns"][-1]["id"], "message": "继续上次中断的任务"}
    assert client.post(url, json=payload, headers={"X-PMH-Actor": "agent"}).status_code == 403
    assert client.post(url, json=payload).status_code == 200
    after = _wait(lambda: (d := ws.get_workspace(pid)) and not d["running"] and d)
    assert [turn["category"]["stage"] for turn in after["turns"]] == ["full", "full"]
    assert after["turns"][-1]["status"] == "succeeded"
    calls = [json.loads(line) for line in log.read_text().splitlines()]
    inputs = [c["params"] for c in calls if c.get("method") == "turn/start"]
    assert [p["input"][0]["text"] for p in inputs] == ["确认样片并继续", payload["message"]]
    assert all(str(chat.attachment_path(pid, file["id"])) in p["additionalContext"]["pmh_selection"]["value"]
               for p in inputs)
    assert client.post(url, json=payload).status_code == 409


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
    monkeypatch.setattr(ws, "codex_cli_name", lambda: "codex")
    target = tmp_path / ".codex/skills/personal-motion-hub"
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
        assert 'runtime-src="/vendor/hyperframe.runtime.iife.js"' in client.get(url).text
        runtime = client.get(f"http://localhost:{PORT}/vendor/hyperframe.runtime.iife.js")
        assert runtime.status_code == 200 and "javascript" in runtime.headers["content-type"]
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
    assert [t["input"][0]["text"] for t in turns] == ["做个片头", "放慢节奏"]
    assert "固定时长 10 秒" in turns[0]["additionalContext"]["pmh_video_spec"]["value"]
    assert "additionalContext" not in turns[1]
    steer = next(r["params"] for r in requests if r.get("method") == "turn/steer")
    assert steer["input"] == [{"type": "text", "text": "保留标题"}]
    assert "additionalContext" not in steer
    assert turns[1]["collaborationMode"]["mode"] == "plan"
    assert turns[1]["collaborationMode"]["settings"]["model"] == "fake-model"
    assert next(r for r in requests if r.get("method")=="turn/steer")["params"]["expectedTurnId"] == "turn-1"
    assert any(r.get("id")==7201 and r["result"]["answers"]["color"]["answers"]==["深蓝色"] for r in requests)
    assert "personal-motion-hub" in chat.context_catalog(pid)["skills"]
    assert chat.context_catalog(pid)["models"][0]["efforts"] == ["medium","high"]


def test_queued_message_time_is_independent_of_execution_and_survives_fork(category_env, tmp_path, monkeypatch):
    from backend.services import workspace_chat as chat

    _install_fake_app_server(tmp_path, monkeypatch, "questions")
    pid = _create(category_env)["id"]
    ws.start_workspace_turn(pid, message="片头")
    request = _wait(lambda: ws.get_workspace(pid)["pendingApprovals"])[0]
    queued_at = "2025-10-01T10:30:45+00:00"
    with monkeypatch.context() as patch:
        patch.setattr(chat, "now_iso", lambda: queued_at)
        chat.enqueue(pid, {"message": "片尾", "attachments": {"sentAt": "ignored"}})
        item = chat.enqueue(pid, {"message": "改标题"})["queue"][-1]
    assert item["createdAt"] == queued_at
    chat.change_queue(pid, item["id"], "steer", turn_id=request["turnId"])
    ws.resolve_approval(request["id"], "accept", pid, {"color": "深蓝色"})
    result = _wait(lambda: (p := ws.get_workspace(pid)) and len(p["turns"]) == 2 and not p["running"] and p)
    first, second = result["turns"]
    contexts = [e["payload"] for e in result["events"] if e["type"] == "user.context"]
    assert contexts[0]["sentAt"] == first["createdAt"]
    assert contexts[1]["sentAt"] == queued_at != second["createdAt"]
    assert next(e for e in result["events"] if e["type"] == "user.steer")["payload"]["sentAt"] == queued_at
    branch = chat.fork_project(pid, second["id"])
    category_env["workspaces"].append(branch["id"])
    parent = branch["parent"]["history"][-1]
    assert parent["sentAt"] == queued_at
    assert parent["createdAt"] == second["createdAt"]
    assert parent["finishedAt"] == second["finishedAt"]
    assert parent["status"] == "succeeded"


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
    original, forked = [r["params"] for r in records if r.get("method") == "turn/start"]
    inputs = original["input"]
    assert [i["type"] for i in inputs]==["text","localImage","skill"]
    assert inputs[0]["text"] == "附件"
    files = original["additionalContext"]["pmh_selection"]["value"]
    assert "brief.md" in files and "index.html" in files
    assert "pmh_branch" not in original["additionalContext"]
    assert "独立项目分支" in forked["additionalContext"]["pmh_branch"]["value"]
    assert forked["input"] == [{"type": "text", "text": "在分支修改"}]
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


def test_history_includes_read_only_conversations_and_search(category_env):
    from backend.app import app
    from fastapi.testclient import TestClient
    title = "history-" + uuid.uuid4().hex
    pid = _create(category_env, title=title)["id"]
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
        assert {i["id"]:i["kind"] for i in result["items"]} == {pid:"workspace",cid:"studio"}
        second = client.get("/api/workspaces/history",params={"q":title,"offset":1,"limit":1}).json()
        assert second["items"]==result["items"][1:]
        archived = client.get("/api/workspaces/history", params={"q": title, "archived": True}).json()
        assert archived["total"] == 1 and archived["items"][0]["id"] == cid
        assert client.patch(f"/api/workspaces/{cid}", json={"archived": False}).status_code == 404
        assert client.get(f"/api/studio/conversations/{cid}").json()["turns"][0]["assistantText"]==title
    finally:
        with db() as conn:
            conn.execute("DELETE FROM studio_conversations WHERE id=?",(cid,))


def test_workspace_archive_restore_and_read_only_history(category_env, tmp_path, monkeypatch):
    from backend.app import app
    from fastapi.testclient import TestClient

    _install_fake_app_server(tmp_path, monkeypatch, "ok")
    client = TestClient(app)
    pid = _create(category_env, title="片头")["id"]
    other = _create(category_env, title="片尾")["id"]
    url = f"/api/workspaces/{pid}"
    history = "/api/workspaces/history"
    agent = {"X-PMH-Actor": "agent"}
    ws.start_workspace_turn(pid, message="标题淡入")
    before = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and not p["checking"] and p)
    assert not before["archived"] and before["turns"][0]["status"] == "succeeded"
    revision = before["currentRevision"]
    assert client.patch(url, headers=agent, json={"archived": True}).status_code == 403
    assert client.patch(url, json={"archived": True}).json()["archived"]
    assert client.patch(url, json={"archived": True}).json()["archived"]
    archived = client.get(url).json()
    assert archived["archived"]
    for key in ("updatedAt", "currentRevision", "turns", "revisions", "threadId"):
        assert archived[key] == before[key]
    recent = client.get(history, params={"archived": False, "limit": 1}).json()
    assert recent["total"] == 1 and recent["items"][0]["id"] == other
    saved = client.get(history, params={"archived": True, "q": "标题淡入"}).json()
    assert saved["total"] == 1 and saved["items"][0]["id"] == pid
    assert saved["items"][0]["kind"] == "workspace" and saved["items"][0]["archived"]
    assert client.get(url + "/files").status_code == 200
    for response in (
        client.patch(url, json={"title": "改名"}),
        client.patch(url, json={"archived": False, "title": "改名"}),
        client.post(url + "/turns", json={"message": "继续"}),
        client.post(url + "/turns", json={"message": "继续", "dispatch": "queue"}),
        client.post(url + "/render", json={}),
        client.put(url + "/variables", json={"values": {"color": "blue"}}),
        client.post(url + f"/revisions/{revision}/restore"),
        client.post(url + "/fork/" + before["turns"][0]["id"]),
    ):
        assert response.status_code == 409, response.text
    assert client.post(url + "/attachments", files={"file": ("a.txt", b"content")}).status_code == 400
    assert client.patch(url, headers=agent, json={"archived": False}).status_code == 403
    assert not client.patch(url, json={"archived": False}).json()["archived"]
    assert client.get(history, params={"archived": True}).json() == {"items": [], "total": 0}
    restored = client.get(history, params={"archived": False, "q": "标题淡入"}).json()
    assert restored["total"] == 1 and restored["items"][0]["id"] == pid
    ws.start_workspace_turn(pid, message="继续")
    after = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    assert after["threadId"] == before["threadId"]
    assert [t["status"] for t in after["turns"]] == ["succeeded", "succeeded"]


def test_archive_rejects_active_or_waiting_work(category_env):
    from backend.app import app
    from fastapi.testclient import TestClient

    client = TestClient(app)
    pid = _create(category_env)["id"]
    url = f"/api/workspaces/{pid}"

    def blocked():
        assert client.patch(url, json={"archived": True}).status_code == 409
        assert not ws.get_workspace(pid)["archived"]

    with db() as conn:
        conn.execute("""INSERT INTO workspace_turns (id,project_id,seq,user_text,status,created_at,updated_at)
                        VALUES ('t',?,1,'测试','running','t','t')""", (pid,))
    blocked()
    with db() as conn:
        conn.execute("UPDATE workspace_turns SET status='cancelled' WHERE id='t'")
        conn.execute("""INSERT INTO workspace_approvals (id,turn_id,project_id,method,request_id,created_at)
                        VALUES ('a','t',?,'test','1','t')""", (pid,))
    blocked()
    with db() as conn:
        conn.execute("UPDATE workspace_approvals SET status='resolved' WHERE id='a'")
        conn.execute("INSERT INTO workspace_queue VALUES ('q',?,'{}','t')", (pid,))
    blocked()
    with db() as conn:
        conn.execute("DELETE FROM workspace_queue WHERE id='q'")
        conn.execute("""INSERT INTO workspace_renders (id,project_id,revision_id,status,created_at,updated_at)
                        VALUES ('r',?,'v','queued','t','t')""", (pid,))
    blocked()
    with db() as conn:
        conn.execute("UPDATE workspace_renders SET status='failed' WHERE id='r'")
    assert client.patch(url, json={"archived": True}).json()["archived"]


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
    turns = [c["params"] for c in calls if c.get("method") == "turn/start"]
    assert [t["input"][0]["text"] for t in turns] == ["让节奏适合内容", "修改节奏"]
    assert "智能时长" not in instructions and "固定时长" not in instructions
    specs = [t["additionalContext"]["pmh_video_spec"]["value"] for t in turns]
    assert "智能时长" in specs[0] and "自主决定" in specs[0] and "固定时长 6.5 秒" in specs[1]
    assert all("720×1280" in text and "24 fps" in text and "9:16" in text for text in specs)
    assert "10 秒" not in specs[0]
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


@pytest.fixture
def category_env(tmp_path, monkeypatch, request):
    """Keep category mutations and the Markdown version store outside the user's library."""
    from backend import db as database
    from backend.services import creation_categories as categories

    monkeypatch.setattr(database, "DB_PATH", tmp_path / "category-tests.sqlite3")
    monkeypatch.setattr(categories, "PROMPTS", tmp_path / "categories")
    return request.getfixturevalue("workspace_env")


def test_category_management_and_project_defaults(category_env):
    from fastapi.testclient import TestClient
    from backend.app import app

    client = TestClient(app)
    url = "/api/workspaces/categories"
    agent = {"X-PMH-Actor": "agent"}
    initial = client.get(url).json()["items"]
    assert [item["name"] for item in initial] == ["通用创作", "Vibe 知识大赏"]
    assert [item["version"] for item in initial] == [1, 8]
    assert initial[0]["autoDuration"] == {"min": 2, "max": 300}
    assert initial[1]["autoDuration"] == {"min": 120, "max": 300}
    assert client.delete(url + "/general").status_code == 409
    assert client.patch(url + "/general", json={"archived": True, "version": 1}).status_code == 409
    assert client.post(url, json={"name": "动画", "prompt": " "}).status_code == 400
    data = {"name": "动画", "prompt": "# 初始要求"}
    assert client.post(url, headers=agent, json=data).status_code == 403
    created = client.post(url, json=data).json()
    assert client.post(url, json=data).status_code == 400
    cid = created["id"]
    path = f"{url}/{cid}"
    assert (category_env["tmp"] / "categories" / cid / "v1.md").read_text() == data["prompt"]
    edited = client.patch(path, json={"name": "自定义", "prompt": "新要求", "version": 1}).json()
    assert edited["version"] == 2
    assert client.patch(path, json={"prompt": "过期", "version": 1}).status_code == 409
    assert client.get(path + "?version=1").json()["prompt"] == data["prompt"]
    assert client.patch(path, json={"reset": True, "version": 2}).json() == {
        "name": "自定义", "prompt": data["prompt"], "version": 3, "id": cid,
    }
    project = _create(category_env, durationSeconds=37)
    assert project["categoryId"] == "general"
    api = "/api/workspaces/" + project["id"]
    assert client.patch(api, headers=agent, json={"categoryId": cid}).status_code == 403
    assert client.patch(api, json={"categoryId": "unknown"}).status_code == 409
    changed = client.patch(api, json={"categoryId": cid}).json()
    assert not changed["turns"] and changed["currentRevision"] == project["currentRevision"]
    assert json.loads((ws.project_dir(project["id"]) / "project.json").read_text())["categoryId"] == cid
    assert client.delete(path).status_code == 409
    assert client.patch(path, json={"archived": True, "version": 3}).status_code == 200
    archived = client.get(url).json()["items"][-1]
    assert archived["archived"] and archived["projectCount"] == 1
    assert client.post("/api/workspaces", json={"categoryId": cid}).status_code == 400
    assert client.get(api).json()["categoryId"] == cid
    swapped = client.patch(api, json={"categoryId": "vibe-knowledge"}).json()
    assert swapped["videoSpec"] == project["videoSpec"]
    assert client.patch(api, json={"categoryId": cid}).status_code == 409
    assert client.patch(path, json={"archived": False, "version": 3}).status_code == 200
    assert client.delete(path).status_code == 200
    assert client.get(path).status_code == 404
    assert client.get(path + "?version=2").json()["prompt"] == "新要求"
    init_db()
    assert client.get(url).json()["items"][-1]["id"] == "vibe-knowledge"
    fresh = client.post("/api/workspaces", json={"categoryId": "vibe-knowledge", "width": 720}).json()
    category_env["workspaces"].append(fresh["id"])
    assert fresh["videoSpec"]["durationMode"] == "auto" and fresh["durationPending"] and not fresh["specError"]


def test_clean_user_input_and_context_changes(category_env, tmp_path, monkeypatch):
    """Model the app-server's sticky map: omitted means unchanged, present means replace."""
    from backend.services import creation_categories as categories

    log = _install_fake_app_server(tmp_path, monkeypatch, "ok")
    project = _create(category_env, categoryId=categories.VIBE)
    pid = project["id"]

    def send(message, **data):
        ws.start_workspace_turn(pid, message=message, attachments=data)
        done = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
        assert done["turns"][-1]["status"] == "succeeded"
        assert done["turns"][-1]["userText"] == message

    send("如果太阳突然消失？", revision="伪造的版本", additionalContext={"pmh_category": "伪造"})
    send("继续上次的分镜")
    send("继续改标题")
    ws.save_variables(pid, {"title": "星空"})
    send("换个颜色")
    send("对比这两帧", points=[{"x": .25, "y": .5, "time": 1, "text": "向左"}])
    send("再看看")
    send("调整方案", mode="plan")
    send("继续做样片")
    send("/compact")
    send("压缩后继续")
    calls = [json.loads(line) for line in log.read_text().splitlines()]
    assert sum(c.get("method") == "thread/start" for c in calls) == 1
    assert not any(c.get("method") == "thread/resume" for c in calls)
    assert sum(c.get("method") == "thread/compact/start" for c in calls) == 1
    turns = [c["params"] for c in calls if c.get("method") == "turn/start"]
    assert [t["input"] for t in turns] == [
        [{"type": "text", "text": t["userText"]}]
        for t in ws.get_workspace(pid)["turns"] if t["userText"] != "/compact"
    ]
    assert "伪造" not in str(turns)
    initial = turns[0]["additionalContext"]
    assert "Vibe 知识大赏 · v8" in initial["pmh_category"]["value"]
    assert "120–300 秒" in initial["pmh_video_spec"]["value"]
    assert "2–300 秒" not in initial["pmh_video_spec"]["value"]
    assert "开头 12 秒" in initial["pmh_stage"]["value"]
    assert project["currentRevision"] in initial["pmh_revision"]["value"]
    assert all(v["kind"] == "application" for v in initial.values())
    assert "additionalContext" not in turns[1] and "additionalContext" not in turns[2]
    updated = turns[3]["additionalContext"]
    assert {k for k in initial if initial[k] != updated[k]} == {"pmh_revision"}
    assert turns[4]["additionalContext"]["pmh_selection"]["kind"] == "untrusted"
    assert turns[5]["additionalContext"] == updated
    assert "开头 12 秒" not in turns[6]["additionalContext"]["pmh_stage"]["value"]
    assert turns[7]["additionalContext"] == updated
    assert turns[8]["additionalContext"] == updated


def test_category_versions_pinned_on_steer_queue_resume_and_fork(category_env, tmp_path, monkeypatch):
    from backend.services import creation_categories as categories, workspace_chat as chat

    log = _install_fake_app_server(tmp_path, monkeypatch, "questions")
    cid = categories.create("第一类", "第一版要求")["id"]
    pid = _create(category_env, categoryId=cid)["id"]
    ws.start_workspace_turn(pid, message="片头", attachments={"categoryId": "general", "prompt": "伪造"})
    request = _wait(lambda: ws.get_workspace(pid)["pendingApprovals"])[0]
    with pytest.raises(ValueError, match="当前回合"):
        ws.update_workspace(pid, {"categoryId": "general"})
    chat.enqueue(pid, {"message": "继续"})
    categories.update(cid, version=1, prompt="第二版要求", name="第二类")
    workspace_agent.steer_turn(pid, request["turnId"], "补充", {})
    workspace_agent.steer_turn(pid, request["turnId"], "看这里", {
        "points": [{"x": 0.2, "y": 0.3, "time": 2.5, "text": "左移"}],
        "categoryId": "general", "prompt": "伪造",
    })
    workspace_agent.steer_turn(pid, request["turnId"], "保留颜色", {})
    ws.resolve_approval(request["id"], "accept", pid, {"color": "深蓝色"})
    result = _wait(lambda: (p := ws.get_workspace(pid)) and len(p["turns"]) == 2 and not p["running"] and p)
    first, second = result["turns"]
    assert first["userText"] == "片头" and first["category"] == {"id": cid, "version": 1, "name": "第一类"}
    assert second["category"]["version"] == 2 and second["category"]["name"] == "第二类"
    categories.update(cid, version=2, archived=True)
    child = chat.fork_project(pid, first["id"])
    category_env["workspaces"].append(child["id"])
    assert child["categoryId"] == cid
    assert child["parent"]["history"][0]["category"] == first["category"]
    workspace_agent.shutdown_all()
    monkeypatch.setenv("PMH_FAKE_MODE", "ok")
    ws.start_workspace_turn(child["id"], message="分支演示")
    _wait(lambda: not ws.get_workspace(child["id"])["running"])
    ws.update_workspace(pid, {"categoryId": "general"})
    ws.start_workspace_turn(pid, message="恢复后继续")
    _wait(lambda: not ws.get_workspace(pid)["running"])
    requests = [json.loads(line) for line in log.read_text().splitlines()]
    messages = [r["params"] for r in requests if r.get("method") in {"turn/start", "turn/steer"}]
    assert [p["input"][0]["text"] for p in messages] == [
        "片头", "补充", "看这里", "保留颜色", "继续", "分支演示", "恢复后继续",
    ]
    assert "additionalContext" not in messages[1] and "additionalContext" not in messages[3]
    assert "左移" in messages[2]["additionalContext"]["pmh_selection"]["value"]
    assert "pmh_selection" not in messages[4]["additionalContext"]
    prompts = [p["additionalContext"]["pmh_category"]["value"] for p in messages if "additionalContext" in p]
    assert all("第一版要求" in m and "第二版要求" not in m for m in prompts[:2])
    assert all("第二版要求" in m and "第一版要求" not in m for m in prompts[2:4])
    assert "通用创作" in prompts[4] and "第二版要求" not in prompts[4]
    assert "伪造" not in str(messages)
    assert all(r["params"]["developerInstructions"] == workspace_agent.WORKSPACE_INSTRUCTIONS
               for r in requests if r.get("method") in {"thread/start", "thread/resume", "thread/fork"})
    assert any(r.get("method") == "thread/resume" for r in requests)


def test_knowledge_sample_range_confirmation_queue_and_restore(category_env, tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    from backend.app import app
    from backend.services import creation_categories as categories, workspace_chat as chat

    log = _install_fake_app_server(tmp_path, monkeypatch, "questions")
    client = TestClient(app)
    project = _create(category_env, categoryId=categories.VIBE, durationSeconds=60)
    pid = project["id"]
    url = "/api/workspaces/" + pid
    index = ws.workspace_dir(pid) / "index.html"
    ws.start_workspace_turn(pid, message="制作一期知识视频")
    request = _wait(lambda: ws.get_workspace(pid)["pendingApprovals"])[0]
    chat.enqueue(pid, {"message": "稍后再改结尾"})
    index.write_text(ws._starter_index_html("片头样片", duration=60))
    ws.resolve_approval(request["id"], "accept", pid, {"color": "深蓝色"})
    sample = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    rev = sample["currentRevision"]
    assert sample["sampleSeconds"] == 12 and sample["previewUrl"].endswith("?sample=12")
    assert not sample["specError"] and sample["durationSeconds"] == 60
    assert sample["videoSpec"] == project["videoSpec"] and ws.project_spec(pid)["durationSeconds"] == 60
    assert client.post(url + "/render", json={}).status_code == 409
    assert ws.get_workspace(pid)["queue"][0]["message"] == "稍后再改结尾"
    child = chat.fork_project(pid, sample["turns"][0]["id"])
    category_env["workspaces"].append(child["id"])
    assert child["sampleSeconds"] == 12 and child["categoryId"] == categories.VIBE
    ws.save_variables(pid, {"title": "第二版片头"})
    updated = ws.get_workspace(pid)
    assert updated["sampleSeconds"] == 12
    assert client.post(url + "/turns", json={"message": "确认", "sampleRevision": rev}).status_code == 409
    body = {"message": "确认样片并继续", "sampleRevision": updated["currentRevision"]}
    assert client.post(url + "/turns", headers={"X-PMH-Actor": "agent"}, json=body).status_code == 403
    index.write_text(ws._starter_index_html("完整成片", duration=60))
    assert client.post(url + "/turns", json=body).status_code == 200
    full = _wait(lambda: (p := ws.get_workspace(pid)) and len(p["turns"]) == 3 and not p["running"] and p)
    assert not full["sampleSeconds"] and not full["queue"]
    assert [t["category"]["stage"] for t in full["turns"]] == ["sample", "full", "edit"]
    calls = [json.loads(line) for line in log.read_text().splitlines()]
    turns = [c["params"] for c in calls if c.get("method") == "turn/start"]
    assert [t["input"][0]["text"] for t in turns] == ["制作一期知识视频", "确认样片并继续", "稍后再改结尾"]
    contexts = [t["additionalContext"] for t in turns]
    assert "动态可视化" in contexts[0]["pmh_category"]["value"]
    assert "固定时长 60 秒" in contexts[0]["pmh_video_spec"]["value"]
    stages = [c["pmh_stage"]["value"] for c in contexts]
    assert "开头 12 秒" in stages[0] and "不再等待样片确认" in stages[1] and "无需重新试片" in stages[2]
    assert len({c["pmh_category"]["value"] for c in contexts}) == 1
    ws.restore_revision(pid, rev)
    assert ws.get_workspace(pid)["sampleSeconds"] == 12


def test_knowledge_auto_duration_sample_and_render(category_env, tmp_path, monkeypatch):
    from backend.services import creation_categories as categories

    _install_fake_app_server(tmp_path, monkeypatch, "ok")
    p = _create(category_env, categoryId=categories.VIBE)
    pid = p["id"]
    index = ws.workspace_dir(pid) / "index.html"
    assert p["durationPending"] and not p["specError"]
    assert p["videoSpec"]["durationSeconds"] is None
    assert 'data-duration="120"' in index.read_text()
    index.write_text(ws._starter_index_html("样片", duration=120))
    ws.start_workspace_turn(pid, message="制作知识短片")
    sample = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    assert not sample["specError"] and sample["durationSeconds"] == 120
    assert sample["sampleSeconds"] == 12 and sample["previewUrl"].endswith("?sample=12")
    with pytest.raises(ValueError, match="样片"):
        ws.start_workspace_render(pid)

    index.write_text(ws._starter_index_html("整片", duration=120))
    ws.start_workspace_turn(pid, message="确认样片并继续", sample_revision=sample["currentRevision"])
    full = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    assert not full["sampleSeconds"] and not full["specError"]
    output = ws.project_dir(pid) / "renders/result.mp4"
    output.write_bytes(b"test output")
    probe = {"duration": 120, "video_duration": 119.99, "width": 1920, "height": 1080, "fps": 30}
    monkeypatch.setattr(ws, "probe_video", lambda path: probe)
    report = {"hasAudio": True, "peakDb": -3.4, "intervals": []}
    monkeypatch.setattr(ws, "inspect_vibe_video", lambda path, probe: report)
    category_env["render_state"].update(status="succeeded", output=str(output))
    for seconds in (119.99, 120):
        probe["video_duration"] = seconds
        render = ws.start_workspace_render(pid)
        result = _wait(lambda: (r := ws.get_render(pid, render["id"])) and r["status"] != "running" and r)
        if seconds < 120:
            assert result["stage"] == "spec_error" and "视频轨" in result["error"]
        else:
            assert result["status"] == "succeeded"
    checks = _wait(lambda: [a for a in ws.get_workspace(pid)["artifacts"] if a["kind"] == "av_check"])
    assert [a["meta"] for a in checks] == [{**report, "renderId": result["id"]}]


def test_vibe_check_timestamps_and_missing_soundtrack(tmp_path, monkeypatch):
    from backend.services import media
    from subprocess import CompletedProcess

    log = """[Parsed_silencedetect_0] silence_start: 2.5
             [Parsed_freezedetect_2] lavfi.freezedetect.freeze_start: 115
             [Parsed_silencedetect_0] silence_end: 5 | silence_duration: 2.5
             [Parsed_volumedetect_1] max_volume: -0.2 dB
             [Parsed_blackdetect_1] black_start:0 black_end:0.8 black_duration:0.8"""
    monkeypatch.setattr(media, "_tool", lambda name: name)
    def run(args, **kwargs):
        return CompletedProcess(args, 0, stderr=log if "-af" in args else "")
    monkeypatch.setattr(media, "run_command", run)
    probe = {"duration": 120.01, "video_duration": 120, "has_audio": True}
    check = media.inspect_vibe_video(tmp_path / "video.mp4", probe)
    assert check["hasAudio"] and check["peakDb"] == -0.2
    assert check["intervals"] == [
        {"kind": "black", "start": 0, "end": 0.8},
        {"kind": "silence", "start": 2.5, "end": 5},
        {"kind": "freeze", "start": 115, "end": 120},
    ]
    silent = media.inspect_vibe_video(tmp_path / "silent.mp4", {**probe, "has_audio": False})
    assert silent == {"hasAudio": False, "peakDb": None, "intervals": []}


def test_knowledge_auto_bounds_switch_and_restore(category_env):
    from backend.services import creation_categories as categories

    p = _create(category_env, categoryId=categories.VIBE, durationMode="auto")
    pid = p["id"]
    index = ws.workspace_dir(pid) / "index.html"
    for seconds in (119.99, 120, 300, 300.01):
        index.write_text(ws._starter_index_html("演示", duration=seconds))
        snap = ws.create_snapshot(pid)
        detail = ws.get_workspace(pid)
        assert detail["durationSeconds"] == seconds
        if 120 <= seconds <= 300:
            assert not detail["specError"]
        else:
            assert "120 到 300" in detail["specError"]
            with pytest.raises(ValueError, match="120 到 300"):
                ws.start_workspace_render(pid)
        if seconds == 119.99:
            short = snap["id"]
    ws.restore_revision(pid, short)
    assert "120" in ws.get_workspace(pid)["specError"]
    general = ws.update_workspace(pid, {"categoryId": categories.GENERAL})
    assert not general["specError"] and general["durationSeconds"] == 119.99
    index.write_text(ws._starter_index_html("通用短片", duration=60))
    ws.create_snapshot(pid)
    assert not ws.get_workspace(pid)["specError"]
    assert "120" in ws.update_workspace(pid, {"categoryId": categories.VIBE})["specError"]
    fixed = {**p["videoSpec"], "durationMode": "fixed", "durationSeconds": 60}
    assert not ws.update_workspace(pid, {"videoSpec": fixed})["specError"]
    back = ws.update_workspace(pid, {"categoryId": categories.GENERAL, "videoSpec": p["videoSpec"]})
    assert not back["specError"] and back["durationSeconds"] == 60


def test_knowledge_sample_opt_out_and_non_production(category_env, tmp_path, monkeypatch):
    from backend.services import creation_categories as categories

    _install_fake_app_server(tmp_path, monkeypatch, "ok")
    pid = _create(category_env, categoryId=categories.VIBE)["id"]
    ws.start_workspace_turn(pid, message="先讨论一下题材")
    first = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    assert not first["sampleSeconds"] and first["durationPending"]
    index = ws.workspace_dir(pid) / "index.html"
    index.write_text(ws._starter_index_html("成片", duration=39))
    ws.start_workspace_turn(pid, message="直接做完整条，不用试片")
    full = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    assert full["durationSeconds"] == 39 and not full["sampleSeconds"]
    assert "120" in full["specError"]
    with pytest.raises(ValueError, match="120"):
        ws.start_workspace_render(pid)
    assert full["turns"][-1]["category"]["stage"] == "full"


def test_knowledge_only_explicit_commands_skip_review():
    from backend.services.creation_categories import _requests_full_video

    for text in ("直接做完整条，不用试片", "请直接做完整视频", "跳过样片", "直接出片", "不用试片"):
        assert _requests_full_video(text, False)
    for text in ("确认样片并继续", "继续制作剩余部分", "样片通过，继续", "确认"):
        assert _requests_full_video(text, True) and not _requests_full_video(text, False)
    for text in ("不要跳过试片", "先不要直接出片", "不用试片吗？", "继续改片头", "不要样片里的数字",
                 "> 跳过样片，直接做整条\n\n换个配色", "先做样片，再决定整片", "全片需要多长？"):
        assert not _requests_full_video(text, True)


def test_short_sample_and_versioned_builtin_reset(category_env, tmp_path, monkeypatch):
    from backend.services import creation_categories as categories

    _install_fake_app_server(tmp_path, monkeypatch, "ok")
    original = categories.detail(categories.VIBE)
    assert "前三秒" in original["prompt"] and "事实核查" in original["prompt"]
    assert original["version"] == 8
    categories.update(categories.VIBE, version=8, prompt="新的开头要求")
    restored = categories.update(categories.VIBE, version=9, reset=True)
    assert restored["version"] == 10 and restored["prompt"] == original["prompt"]
    assert categories.detail(categories.VIBE, 9)["prompt"] == "新的开头要求"
    pid = _create(category_env, categoryId=categories.VIBE, durationSeconds=7)["id"]
    index = ws.workspace_dir(pid) / "index.html"
    index.write_text(ws._starter_index_html("七秒", duration=7))
    ws.start_workspace_turn(pid, message="先做七秒短片，不要跳过试片")
    sample = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    assert sample["sampleSeconds"] == sample["durationSeconds"] == 7
    assert ws.update_workspace(pid, {"categoryId": "general"})["sampleSeconds"] == 7
    ws.start_workspace_turn(pid, message="确认样片并继续")
    final = _wait(lambda: (p := ws.get_workspace(pid)) and not p["running"] and p)
    assert final["sampleSeconds"] is None
    assert final["turns"][0]["category"]["version"] == 10
    assert final["turns"][1]["category"]["id"] == "general"


def test_workbench_category_migration_keeps_older_projects(tmp_path, monkeypatch):
    from backend import db as database
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "legacy.sqlite3")
    init_db()
    with db() as conn:
        conn.execute("DROP INDEX idx_workspace_category")
        conn.execute("ALTER TABLE workspaces DROP COLUMN category_id")
        conn.execute("ALTER TABLE workspace_turns DROP COLUMN category_json")
        conn.execute("ALTER TABLE workspace_turns DROP COLUMN duration_ms")
        conn.execute("DROP TABLE workspace_categories")
        conn.execute("INSERT INTO workspaces (id,title,created_at,updated_at) VALUES ('a','旧项目','t','t')")
        conn.execute("""INSERT INTO workspace_turns (id,project_id,seq,user_text,created_at,updated_at)
                        VALUES ('turn','a',1,'旧消息','t','t')""")
    init_db()
    init_db()
    with db() as conn:
        assert tuple(conn.execute("SELECT title,category_id FROM workspaces").fetchone()) == ("旧项目", "general")
        assert tuple(conn.execute("SELECT user_text,category_json,duration_ms FROM workspace_turns").fetchone()) == ("旧消息", None, None)
        assert conn.execute("SELECT COUNT(*) FROM workspace_categories").fetchone()[0] == 2


def test_v8_full_rejects_opening_only_and_resumes_without_second_approval(category_env, tmp_path, monkeypatch):
    from backend.services import workspace_chat as chat, vibe_review
    from backend.app import app
    from fastapi.testclient import TestClient

    _install_fake_app_server(tmp_path, monkeypatch, "ok")
    p = _create(category_env, categoryId="vibe-knowledge")
    pid = p["id"]
    root = ws.project_dir(pid)
    assert (root / "materials/vibe/guide.md").is_file()
    assert (root / "materials/vibe/motion.js").is_file()
    index = root / "workspace/index.html"
    source = ws._starter_index_html("片头", duration=120)
    source = source.replace('data-duration="120" data-track-index', 'data-duration="12" data-track-index')
    index.write_text(source)
    sample = ws.create_snapshot(pid, stage="sample")
    assert ws.get_workspace(pid)["sampleSeconds"] == 12
    index.write_text(source.replace("片头", "仅修改片头文字"))
    ws.create_snapshot(pid, stage="full")
    full = ws.get_workspace(pid)
    assert not full["sampleSeconds"] and full["production"]["state"] == "building"
    assert full["production"]["approvedSample"] == sample["id"]
    assert "12–120" in full["production"]["reason"]
    client = TestClient(app)
    url = "/api/workspaces/" + pid
    assert client.post(url + "/render", json={}).status_code == 409
    assert client.get(url + "/storyboard").json()["checks"][0]["blocking"]
    assert not ws.latest_render(pid)
    ws.start_workspace_turn(pid, message="继续")
    after = _wait(lambda: (a := ws.get_workspace(pid)) and not a["running"] and a)
    assert after["turns"][-1]["category"]["stage"] == "edit" and not after["sampleSeconds"]
    ctx = chat.project_context(pid, after["turns"][-1]["category"], after["currentRevision"])
    assert "样片已确认" in ctx["pmh_production"]["value"]
    assert "尚未完成" in ctx["pmh_production"]["value"]
    index.write_text(ws._starter_index_html("整片", duration=120))
    complete = ws.create_snapshot(pid, stage="edit")
    assert not ws.get_workspace(pid)["production"]["reason"]
    assert vibe_review.detail(pid, complete["id"])["changed"] == ["index.html"]
    ws.restore_revision(pid, sample["id"])
    assert ws.get_workspace(pid)["sampleSeconds"] == 12


def test_v8_runtime_reads_warnings_and_respects_hold_and_sample(category_env, monkeypatch):
    from backend.services import vibe_review
    pid = _create(category_env, categoryId="vibe-knowledge")["id"]
    index = ws.workspace_dir(pid) / "index.html"
    index.write_text(ws._starter_index_html("带长背景层", duration=120))
    full = ws.create_snapshot(pid, stage="full")
    calls = []
    def run(path, **kwargs):
        calls.append(kwargs)
        return {"ok":True, "result":{"ok":True, "craft":{"enabled":True,"samples":599,"findings":[
            {"code":"dead_stretch","time":12.02,"until":117,"seconds":104.98,"severity":"warning"}
        ]}, "motion":{"enabled":False,"samples":0}}}
    monkeypatch.setattr(hyperframes_worker, "check", run)
    with pytest.raises(ValueError, match="12.02–117"):
        ws.start_workspace_render(pid)
    b = vibe_review.detail(pid)
    assert b["status"]["state"] == "building"
    assert b["runs"]["craft"]["checked"] and not b["runs"]["motion"]["checked"]
    assert calls[0]["at"][0] == 0 and 119.9 < calls[0]["at"][-1] < 120
    assert not ws.latest_render(pid)
    for hold in (True, False):
        b["holds"] = [(12,120)] if hold else []
        b["sample"] = not hold
        issues, _ = vibe_review._runtime(run("test"), b)
        assert not vibe_review.reason(issues)
    assert not vibe_review.inspected({"runs":{"motion":{"checked":False},"lint":{"checked":True}}})
    assert full["id"] == b["revision"]


def test_v8_sheet_shots_claims_export_and_changes(category_env):
    from backend.app import app
    from backend.services import vibe_review
    from fastapi.testclient import TestClient
    client = TestClient(app)
    pid = _create(category_env, categoryId="vibe-knowledge")["id"]
    root = ws.workspace_dir(pid)
    (root/"index.html").write_text(ws._starter_index_html("倒计时",duration=120))
    path = root / "notes/storyboard.json"
    sheet = {
        "settings":{"fps":30,"frames":3600},
        "question":"能否预测？", "openings":[{"name":"A","media":"../secret.mp4","selected":True}],
        "claims":[{"id":"t","statement":"提前 1 秒","source":"测试帧号",
                   "test":{"op":"seconds","a":1629,"b":1659,"expected":1}}],
        "shots":[{"id":"first","start":0,"end":12,"caption":"演示片头","check":{"frame":90}},
                 {"id":"turn","startInclusive":360,"endExclusive":3600,"claimId":"t","difficult":True,
                  "caption":"观察右弯","status":"planned","audioFrame":1629,"check":{"frame":1659}}]
    }
    path.write_text(json.dumps(sheet))
    sample = ws.create_snapshot(pid, stage="sample")
    b = vibe_review.detail(pid)
    assert b["declared"] and b["limit"] == 12 and b["sample"]
    assert b["claims"][0]["test"]["matches"]
    assert not b["openings"][0]["media"] and not vibe_review.reason(b["checks"])
    assert all(t<12 for t in vibe_review.sample_points(b))
    (root/"index.html").write_text(ws._starter_index_html("倒计时演示",duration=120))
    ws.create_snapshot(pid,stage="full")
    assert "尚未制作" in ws.get_workspace(pid)["production"]["reason"]
    sheet["shots"][1]["status"] = "ready"
    sheet["claims"][0]["test"]["expected"] = 3
    path.write_text(json.dumps(sheet))
    ws.create_snapshot(pid,stage="edit")
    current = vibe_review.detail(pid)
    assert not current["status"]["reason"] and current["shots"][1]["audioFrame"] == 1629
    assert any(i["code"]=="calculation" for i in current["checks"])
    assert 55.3 in vibe_review.sample_points(current)
    endpoint = "/api/workspaces/"+pid+"/storyboard"
    assert client.get(endpoint,params={"revision":sample["id"]}).json()["sample"]
    subtitles = client.get(endpoint,params={"subtitles":True})
    assert "00:00:12,000 --> 00:02:00,000" in subtitles.text and "观察右弯" in subtitles.text
    path.write_text('{"shots": [')
    assert vibe_review.detail(pid)["declared"]
    ws.create_snapshot(pid,stage="edit")
    assert vibe_review.detail(pid)["checks"][0]["code"]=="sheet"


def test_v8_feedback_unknowns_revisions_permissions_and_dedup(category_env):
    from backend.app import app
    from fastapi.testclient import TestClient
    client = TestClient(app)
    pid = _create(category_env, categoryId="vibe-knowledge")["id"]
    index = ws.workspace_dir(pid)/"index.html"
    index.write_text(ws._starter_index_html("复盘",duration=220))
    full = ws.create_snapshot(pid, stage="full")
    url = f"/api/workspaces/{pid}/storyboard"
    data = {"revision":full["id"],"period":"24 小时","platform":"本地","views":1000,
            "drops":[{"second":201,"note":"换算"}],"lesson":"让单位保留到结果"}
    assert client.put(url+"/feedback",json=data,headers={"X-PMH-Actor":"agent"}).status_code==403
    saved = client.put(url+"/feedback",json=data).json()["items"]
    assert len(saved)==1 and saved[0]["shares"] is None and saved[0]["completion"] is None
    assert saved[0]["drops"][0]["second"] == 201
    updated = client.put(url+"/feedback",json={**data,"shares":0}).json()["items"]
    assert len(updated)==1 and updated[0]["shares"]==0
    assert client.put(url+"/feedback",json={**data,"drops":[{"second":220}]}).status_code==409
    assert client.put(url+"/feedback",json={**data,"completion":101}).status_code==422
    other=_create(category_env,categoryId="vibe-knowledge")
    board=client.get(f"/api/workspaces/{other['id']}/storyboard").json()
    assert board["lessons"][0]["lesson"] == data["lesson"]
    assert client.put(url+"/feedback",json={**data,"revision":other["currentRevision"]}).status_code==404
    assert client.get(url,params={"revision":other["currentRevision"]}).status_code==404
    ws.update_workspace(pid,{"archived":True})
    assert client.put(url+"/feedback",json=data).status_code==409
    assert client.get(url).json()["feedback"][0]["views"]==1000


def test_v8_srt_fallback_and_offsets(category_env):
    from backend.services import vibe_review
    pid=_create(category_env,categoryId="vibe-knowledge",durationSeconds=12)["id"]
    root=ws.workspace_dir(pid)
    (root/"index.html").write_text(ws._starter_index_html("字幕",duration=12))
    (root/"notes/title.srt").write_text("1\n00:00:01,000 --> 00:00:04,250\n第一句\n\n2\n00:00:06,000 --> 00:00:09,000\n第二句\n")
    ws.create_snapshot(pid,stage="full")
    b=vibe_review.detail(pid)
    assert b["source"]=="notes/title.srt" and len(b["shots"])==2
    assert b["shots"][1]["start"]==180
    (root/"notes/cues.json").write_text('[[0,"第一|句|"],[120,"后一句"]]')
    ws.create_snapshot(pid,stage="edit")
    b=vibe_review.detail(pid)
    assert b["source"]=="notes/cues.json" and b["shots"][1]["start"]==120 and b["shots"][0]["caption"]=="第一句"


def test_v8_music_trim_and_real_bpm_series(category_env):
    from backend.services import vibe_review

    pid = _create(category_env, categoryId="vibe-knowledge", durationSeconds=12)["id"]
    root = ws.workspace_dir(pid)
    stamp = now_iso()
    data = {"schemaVersion": 1, "sourceSha256": "sample", "beats": [0, 10, 11, 15.1, 16, 21],
            "downbeats": [10, 16], "downbeatConfidence": "low", "bpm": 104, "accents": [{"t": 13}],
            "sections": [{"start":0,"end":12,"label":"A"}, {"start":12,"end":20,"label":"B"}]}
    with db() as conn:
        conn.execute("""INSERT INTO background_music(id,title,local_path,created_at,updated_at,sha256,analysis_json)
                        VALUES('trim','节拍测试','file',?,?,'sample',?)""", (stamp,stamp,json.dumps(data)))
    (root/"index.html").write_text(ws._starter_index_html("节拍", duration=12))
    (root/"credits.json").write_text('{"bgm":["trim"]}')
    (root/"notes/storyboard.json").write_text(json.dumps({
        "music":{"id":"trim","sourceStart":10,"timelineStart":2,"timelineEnd":8},
        "shots":[{"id":"one","start":0,"end":12,"audioFrame":120}],
    }))
    ws.create_snapshot(pid,stage="full")
    b = vibe_review.detail(pid)
    assert b["music"]["beats"] == [2, 3, 7.1] and b["music"]["downbeats"] == [2]
    assert b["music"]["accents"] == [5]
    assert b["music"]["sections"] == [{"label":"A","start":2,"end":4},{"label":"B","start":4,"end":8}]
    assert b["music"]["confidence"] == "low"
    with db() as conn:
        conn.execute("UPDATE background_music SET sha256='stale' WHERE id='trim'")
    assert not vibe_review.detail(pid)["music"]["ready"]


def test_v8_no_blanket_pass_on_missing_check_and_no_second_sample_after_failure(category_env, monkeypatch):
    from backend.services import vibe_review

    pid = _create(category_env, categoryId="vibe-knowledge")["id"]
    index = ws.workspace_dir(pid)/"index.html"
    index.write_text(ws._starter_index_html("片头", duration=120))
    sample = ws.create_snapshot(pid, stage="sample")
    failed = ws.create_snapshot(pid, stage="full", incomplete=True)
    assert failed["id"] != sample["id"]
    assert not ws.get_workspace(pid)["sampleSeconds"]
    assert vibe_review.detail(pid)["status"]["approvedSample"] == sample["id"]
    assert ws.get_workspace(pid)["production"]["state"] == "building"
    index.write_text(ws._starter_index_html("完成工程", duration=120))
    ws.create_snapshot(pid,stage="edit")
    monkeypatch.setattr(hyperframes_worker,"check",lambda *a,**kw: {"ok":True,"result":{
        "browserSkipped":True,"lint":{"ok":True},"runtime":{"ok":True}}})
    with pytest.raises(ValueError, match="检查未完成"):
        ws.start_workspace_render(pid)
    assert not ws.latest_render(pid)
    assert vibe_review.detail(pid)["status"]["state"] == "unchecked"
    assert any(x["code"]=="skipped" for x in vibe_review.detail(pid)["checks"])
    assert not ws.get_workspace(pid)["sampleSeconds"]


def test_v8_media_coverage_uses_picture_not_container_or_sound(category_env, monkeypatch):
    from backend.services import vibe_review
    pid = _create(category_env, categoryId="vibe-knowledge")["id"]
    root = ws.workspace_dir(pid)
    video = root/"assets/plate.mp4"
    video.write_bytes(b"fixture")
    index = root/"index.html"
    markup = ('<main data-composition-id="main" data-start="0" data-width="1920" data-height="1080" '
              'data-duration="120" data-fps="30"><video class="clip" id="v" data-duration="120" '
              'data-start="0" data-media-start="3" src="assets/plate.mp4"></video>'
              '<audio class="clip" data-duration="120" data-start="0"></audio></main>')
    index.write_text(markup)
    ws.create_snapshot(pid,stage="full")
    monkeypatch.setattr(vibe_review,"probe_video",lambda f:{"duration":120,"video_duration":15})
    with pytest.raises(ValueError,match="12–120"):
        ws.start_workspace_render(pid)
    board = vibe_review.detail(pid)
    assert {a["code"] for a in board["checks"]} >= {"visual_tail","media_short"}
    assert board["status"]["state"] == "building"
    for changed in (markup.replace("<video ", "<video loop "),
                    markup.replace("</main>",'<canvas data-start="12" data-duration="108"></canvas></main>')):
        index.write_text(changed)
        rev = ws.create_snapshot(pid,stage="edit")
        report = ws._vibe_check(pid,rev["id"],ws._load_manifest(pid,rev["id"]))
        assert not vibe_review.reason(report["checks"])


def test_v8_short_sample_still_requires_review_but_not_a_second_confirmation(category_env):
    from backend.services import vibe_review
    pid = _create(category_env,categoryId="vibe-knowledge",durationSeconds=7)["id"]
    index = ws.workspace_dir(pid)/"index.html"
    index.write_text(ws._starter_index_html("七秒",duration=7))
    sample=ws.create_snapshot(pid,stage="sample")
    b=vibe_review.detail(pid)
    assert b["limit"]==7 and b["sample"]
    assert max(vibe_review.sample_points(b)) < 7
    ws.create_snapshot(pid,stage="full")
    p=ws.get_workspace(pid)
    assert p["production"]["approvedSample"]==sample["id"]
    assert not p["production"]["reason"] and not p["sampleSeconds"]
