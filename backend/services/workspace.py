from __future__ import annotations

import hashlib
import html
from functools import wraps
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from ..config import DATA_DIR, ROOT, WORKS_COVER_DIR, WORKS_ORIGINAL_DIR, WORKS_PROXY_DIR
from ..db import db, get_setting, json_dumps, json_loads, now_iso, set_setting, transaction
from ..providers.config_store import codex_cli_name
from . import creation_categories as categories, hyperframes_worker, video_specs, vibe_review
from .activity import log_activity
from .background_music import WORKSPACE_MUSIC_RULE, get_background_music
from .collected import get_collected
from .media import MediaError, extract_reference_frames, inspect_vibe_video, make_cover, make_proxy, probe_video
from .materials import materialize_materials, safe_name, sync_bgm_materials, sync_vibe_materials
from .motions import get_motion
from .works import publish_work


DEFAULT_PROJECTS_ROOT = str(ROOT.parent / "projects")
PERMISSIONS = ("auto", "approval", "full")
HF_CLI_PATH = ROOT / "hf-worker" / "node_modules" / ".bin" / "hyperframes"
GSAP_SOURCE = (
    ROOT
    / "hf-worker"
    / "node_modules"
    / "hyperframes"
    / "dist"
    / "vendor"
    / "npm"
    / "gsap@3.15.0"
    / "dist"
    / "gsap.min.js"
)

# Serialize mutations of the same project, without blocking unrelated projects.
_project_locks = [threading.RLock() for _ in range(128)]


def _serialized(fn):
    @wraps(fn)
    def locked(project_id: str, *args, **kwargs):
        with _project_locks[hash(project_id) % len(_project_locks)]:
            return fn(project_id, *args, **kwargs)
    return locked


def _editable(fn):
    """Check the archive state under the same lock as the operation."""
    @_serialized
    @wraps(fn)
    def checked(project_id: str, *args, **kwargs):
        with db() as conn:
            row = conn.execute("SELECT status FROM workspaces WHERE id=?", (project_id,)).fetchone()
        if not row:
            raise KeyError(project_id)
        if row["status"] == "archived":
            raise ValueError("对话已归档，请先恢复对话")
        return fn(project_id, *args, **kwargs)
    return checked


def _require_idle(project_id: str) -> None:
    with db() as conn:
        active = conn.execute(
            "SELECT 1 FROM workspace_turns WHERE project_id=? AND status IN ('queued','running')",
            (project_id,),
        ).fetchone()
    if active:
        raise ValueError("请先等待当前回合结束或停止本轮")


def _has_active_render(project_id: str) -> bool:
    with db() as conn:
        return conn.execute(
            "SELECT 1 FROM workspace_renders WHERE project_id=? AND status IN ('queued','running') LIMIT 1",
            (project_id,),
        ).fetchone() is not None


_event_seq_lock = threading.Lock()


# ---------------------------------------------------------------------------
# Settings and paths
# ---------------------------------------------------------------------------


def workspace_settings() -> dict[str, Any]:
    with db() as conn:
        stored = get_setting(conn, "workspace_settings", {}) or {}
    root = str(stored.get("projectsRoot") or os.environ.get("PMH_PROJECTS_ROOT") or DEFAULT_PROJECTS_ROOT)
    return {"projectsRoot": root}


def save_workspace_settings(payload: dict[str, Any]) -> dict[str, Any]:
    current = workspace_settings()
    root_value = str(payload.get("projectsRoot") or current["projectsRoot"]).strip()
    root = Path(root_value).expanduser()
    if not root.is_absolute():
        raise ValueError("项目根目录必须是绝对路径")
    root.mkdir(parents=True, exist_ok=True)
    if not root.is_dir() or not os.access(root, os.W_OK):
        raise ValueError("项目根目录不可写")
    with db() as conn:
        if root.resolve() != Path(current["projectsRoot"]).expanduser().resolve():
            if _checking:
                raise ValueError("请等待关键帧生成结束后再修改根目录")
            if conn.execute("SELECT 1 FROM workspace_renders WHERE status IN ('running','queued')").fetchone():
                raise ValueError("请等待渲染结束后再修改根目录")
            # Keep existing projects at their original locations when changing the default.
            previous = get_setting(conn, "workspace_locations", {})
            for row in conn.execute("SELECT id FROM workspaces"):
                previous.setdefault(row["id"], str(Path(current["projectsRoot"]).expanduser().resolve()))
            set_setting(conn, "workspace_locations", previous)
        set_setting(conn, "workspace_settings", {"projectsRoot": str(root)})
    if str(root) != str(Path(current["projectsRoot"]).expanduser()):
        # The sidecar serves previews from its own root; restart it so the new
        # root takes effect immediately.
        try:
            hyperframes_worker.ensure_sidecar_running()
        except Exception:
            pass
    log_activity("settings", "workspace", message=f"更新动效工作台设置：根目录 {root}")
    return workspace_settings()


def projects_root() -> Path:
    root = Path(workspace_settings()["projectsRoot"]).expanduser()
    root.mkdir(parents=True, exist_ok=True)
    return root


def _valid_project_id(project_id: str) -> bool:
    return bool(re.fullmatch(r"[a-f0-9]{16,40}", str(project_id or "")))


def project_dir(project_id: str) -> Path:
    if not _valid_project_id(project_id):
        raise KeyError(project_id)
    with db() as conn:
        location = get_setting(conn, "workspace_locations", {}).get(project_id)
    root = Path(location).resolve() if location else projects_root().resolve()
    directory = (root / project_id).resolve()
    if directory.parent != root or directory.name != project_id:
        raise KeyError(project_id)
    return directory


def workspace_dir(project_id: str) -> Path:
    return project_dir(project_id) / "workspace"


def _ensure_project_dirs(directory: Path) -> None:
    for name in ("workspace", "materials", "reference", "snapshots", "preview", "runs", "renders", "artifacts"):
        (directory / name).mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# Content-addressed snapshots
# ---------------------------------------------------------------------------


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _clone_or_copy(source: Path, target: Path) -> None:
    """Copy a file into the object store / preview without sharing its inode.

    Hard links would let an in-place edit of the workspace file mutate the
    content-addressed object and every materialized preview. On APFS we use a
    copy-on-write clone (``cp -c``) to keep the space savings; elsewhere a
    regular copy is used.
    """
    target.parent.mkdir(parents=True, exist_ok=True)
    if sys.platform == "darwin":
        result = subprocess.run(
            ["cp", "-c", str(source), str(target)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        if result.returncode == 0:
            return
    shutil.copy2(source, target)


def _ignored_workspace_part(relative: Path) -> bool:
    return any(
        part in {".hyperframes", "node_modules", ".git", "__pycache__", ".DS_Store"}
        for part in relative.parts
    )


def _store_object(project_root: Path, source: Path, digest: str) -> None:
    objects_dir = project_root / ".store" / "objects" / digest[:2]
    target = objects_dir / digest
    if target.exists():
        return
    _clone_or_copy(source, target)


def _object_path(project_root: Path, digest: str) -> Path:
    return project_root / ".store" / "objects" / digest[:2] / digest


def compute_manifest(project_root: Path) -> dict[str, Any]:
    workspace = project_root / "workspace"
    files: dict[str, dict[str, Any]] = {}
    for path in sorted(workspace.rglob("*")):
        if not path.is_file() or path.is_symlink():
            continue
        relative = path.relative_to(workspace)
        if _ignored_workspace_part(relative):
            continue
        digest = _sha256_file(path)
        _store_object(project_root, path, digest)
        files[relative.as_posix()] = {"sha256": digest, "size": path.stat().st_size}
    canonical = json.dumps(files, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    content_hash = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    return {"version": 1, "files": files, "hash": content_hash}


def _materialize_manifest(project_root: Path, manifest: dict[str, Any], destination: Path) -> None:
    files = manifest.get("files") or {}
    for entry in files.values():
        if not _object_path(project_root, entry["sha256"]).is_file():
            raise ValueError("版本文件不完整，无法恢复")
    if destination.exists():
        shutil.rmtree(destination)
    destination.mkdir(parents=True, exist_ok=True)
    for relative, entry in (manifest.get("files") or {}).items():
        source = _object_path(project_root, entry["sha256"])
        target = destination / relative
        if source.is_file():
            _clone_or_copy(source, target)


def _materialize_preview(root: Path, manifest: dict[str, Any], preview: Path) -> None:
    """Build a derived, self-contained player/CLI input. Never edit the stored source."""
    _materialize_manifest(root, manifest, preview)
    values = _read_json_file(preview / "variables.json", {})
    index = preview / "index.html"
    if not isinstance(values, dict) or not index.is_file():
        return
    # The snapshot CLI has no --variables option. Install overrides before
    # composition scripts, including when the player loads its runtime later.
    encoded = json_dumps(values).replace("<", "\\u003c")
    bootstrap = (
        '<script data-pmh-variables>window.__hfVariables=' + encoded + ';'
        'window.__hyperframes=window.__hyperframes||{};'
        'window.__hyperframes.getVariables??=()=>{const defaults={};'
        'for(const node of document.querySelectorAll("[data-composition-variables]")){'
        'try{for(const v of JSON.parse(node.dataset.compositionVariables))defaults[v.id]=v.default}catch{}}'
        'return {...defaults,...window.__hfVariables}};</script>'
    )
    source = index.read_text(encoding="utf-8")
    head = re.search(r"<head\b[^>]*>", source, re.I) or re.match(r"\s*<!doctype[^>]*>", source, re.I)
    offset = head.end() if head else 0
    index.write_text(source[:offset] + bootstrap + source[offset:], encoding="utf-8")


def _revision_dict(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "projectId": row["project_id"],
        "parentId": row.get("parent_id"),
        "reason": row["reason"],
        "turnId": row.get("turn_id"),
        "contentHash": row.get("content_hash") or "",
        "fileCount": row.get("file_count") or 0,
        "totalBytes": row.get("total_bytes") or 0,
        "incomplete": bool(row.get("incomplete")),
        "createdAt": row["created_at"],
    }


def current_revision(project_id: str) -> dict[str, Any] | None:
    with db() as conn:
        project = conn.execute("SELECT current_revision FROM workspaces WHERE id=?", (project_id,)).fetchone()
        if not project:
            return None
        revision_id = project["current_revision"]
        if not revision_id:
            return None
        row = conn.execute("SELECT * FROM workspace_revisions WHERE id=?", (revision_id,)).fetchone()
    return _revision_dict(dict(row)) if row else None


def _saved_spec(root: Path, manifest: dict) -> dict:
    if "videoSpec" in manifest:
        return video_specs.normalize(manifest["videoSpec"])
    # Older projects have no saved constraints. Infer from that immutable version, never
    # from the working copy that the agent may already have modified.
    digest = manifest.get("files", {}).get("index.html", {}).get("sha256")
    if digest:
        try:
            actual = video_specs.composition(_object_path(root, digest), legacy=True)
            return video_specs.normalize({**actual, "durationSeconds": actual["duration"]})
        except ValueError:
            pass
    return video_specs.normalize({})


def project_spec(project_id: str) -> dict:
    revision = current_revision(project_id)
    if not revision:
        raise ValueError("项目还没有可用的视频规格")
    return _saved_spec(project_dir(project_id), _load_manifest(project_id, revision["id"]))


def _store_project_metadata(root: Path, **fields: Any) -> None:
    path = root / "project.json"
    data = _read_json_file(path, {})
    if not isinstance(data, dict):
        data = {}
    if all(data.get(k) == v for k, v in fields.items()):
        return
    data.update(fields)
    temp = root / f".project-{uuid.uuid4().hex}.json"
    try:
        temp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def _production_files(manifest: dict) -> dict[str, str]:
    return {name: entry["sha256"] for name, entry in manifest["files"].items()
            if not name.startswith("notes/") and name not in {"AGENTS.md", "credits.json"}}


def _composition_state(root: Path, manifest: dict, spec: dict, *, auto_min: int = video_specs.MIN_SECONDS) -> dict:
    digest = manifest.get("files", {}).get("index.html", {}).get("sha256")
    state = {"durationSeconds": None, "specError": "", "durationPending": False}
    if not digest:
        return {**state, "specError": "工程缺少 index.html"}
    try:
        actual = video_specs.composition(_object_path(root, digest), legacy="videoSpec" not in manifest)
        state.update(width=actual["width"], height=actual["height"], fps=actual["fps"])
        if spec["durationMode"] == "auto" and digest == manifest.get("starterIndexHash"):
            state["durationPending"] = True
        else:
            state["durationSeconds"] = actual["duration"]
        # An untouched starter is only a playable placeholder, never a duration decision.
        video_specs.validate(spec, actual, auto_min=video_specs.MIN_SECONDS if state["durationPending"] else auto_min)
    except ValueError as exc:
        state["specError"] = f"工程规格不符，{exc}"
    return state


@_editable
def create_snapshot(
    project_id: str,
    *,
    reason: str = "turn",
    turn_id: str | None = None,
    incomplete: bool = False,
    force: bool = False,
    parent_override: str | None = None,
    video_spec: dict | None = None,
    category_id: str | None = None,
    stage: str = "",
    fork_sample: float | None = None,
    fork_draft: bool = False,
    fork_issue: str = "",
) -> dict[str, Any]:
    root = project_dir(project_id)
    manifest = compute_manifest(root)
    current = current_revision(project_id)
    base = _load_manifest(project_id, parent_override or current["id"]) if current else {}
    spec = video_specs.normalize(video_spec) if video_spec else _saved_spec(root, base)
    manifest["videoSpec"] = spec
    if reason == "create":
        manifest["starterIndexHash"] = manifest["files"]["index.html"]["sha256"]
    elif base.get("starterIndexHash"):
        manifest["starterIndexHash"] = base["starterIndexHash"]
    elif current and current["reason"] == "create" and "videoSpec" not in base:
        manifest["starterIndexHash"] = base.get("files", {}).get("index.html", {}).get("sha256")
    if category_id is None:
        with db() as conn:
            category_id = conn.execute("SELECT category_id FROM workspaces WHERE id=?", (project_id,)).fetchone()[0]
    if spec["durationMode"] == "auto":
        manifest["autoMinSeconds"] = categories.auto_min_seconds(category_id)
    manifest["composition"] = _composition_state(
        root, manifest, spec, auto_min=manifest.get("autoMinSeconds", video_specs.MIN_SECONDS),
    )
    # Keep the review range with this immutable revision, independently of the
    # full composition duration. Notes-only turns must not create a sample.
    sample = fork_sample if reason == "fork" else base.get("sampleSeconds")
    index = manifest["files"].get("index.html", {}).get("sha256")
    if fork_draft or (incomplete and stage == "sample"):
        manifest["sampleDraft"] = True
    elif not stage and base.get("sampleDraft"):
        manifest["sampleDraft"] = True
    elif not incomplete:
        if stage == "sample" and index and index != manifest.get("starterIndexHash"):
            sample = categories.SAMPLE_SECONDS
        elif sample and stage in {"full", "edit"}:
            # A successful chat reply alone cannot turn an opening into a full film.
            total = base["composition"].get("durationSeconds")
            if (_production_files(manifest) != _production_files(base)
                    or (stage == "full" and total is not None and total <= sample)):
                sample = None
    if category_id == categories.VIBE:
        manifest["vibe"] = True
        if base.get("approvedSample"):
            manifest["approvedSample"] = base["approvedSample"]
        if stage == "full" and base.get("sampleSeconds"):
            # Approval is durable even if a full turn later fails or makes no progress.
            manifest["approvedSample"] = current["id"]
            sample = None
        if stage == "full" and incomplete:
            manifest["assemblyIssue"] = "整片制作中断，可继续完成剩余镜头"
        elif fork_issue:
            manifest["assemblyIssue"] = fork_issue
        elif base.get("assemblyIssue") and (incomplete or (
              _production_files(manifest) == _production_files(base)
              and all(base["files"].get(p) == manifest["files"].get(p) for p in vibe_review.SHEETS))):
            manifest["assemblyIssue"] = base["assemblyIssue"]
        elif (stage == "full" and base.get("sampleSeconds")
              and (manifest["composition"]["durationSeconds"] or 0) > base["sampleSeconds"]
              and _production_files(manifest) == _production_files(base)):
            manifest["assemblyIssue"] = "样片已确认，尚未制作后续镜头"
    if sample:
        manifest["sampleSeconds"] = min(sample, manifest["composition"]["durationSeconds"] or sample)
    if manifest.get("vibe") and not sample and manifest["composition"]["durationSeconds"]:
        static_issue = vibe_review.reason(vibe_review.analyze(root, manifest, spec)["checks"])
        if static_issue:
            manifest["assemblyIssue"] = static_issue
    if (current and not force and (incomplete or not current["incomplete"])
            and current["contentHash"] == manifest["hash"] and base.get("videoSpec") == spec
            and all(base.get(k) == manifest.get(k) for k in
                    ("sampleSeconds", "sampleDraft", "assemblyIssue", "approvedSample"))):
        _store_project_metadata(root, videoSpec=spec)
        return {**current, "unchanged": True}
    with db() as conn:
        count = conn.execute(
            "SELECT COUNT(*) AS n FROM workspace_revisions WHERE project_id=?", (project_id,)
        ).fetchone()["n"]
    # Revision ids are global primary keys, so include the project prefix:
    # two projects can share identical initial content and therefore the same
    # content hash.
    revision_id = f"r{int(count) + 1:04d}-{project_id[:8]}-{manifest['hash'][:8]}"
    snapshots_dir = root / "snapshots"
    snapshots_dir.mkdir(parents=True, exist_ok=True)
    (snapshots_dir / f"{revision_id}.json").write_text(
        json.dumps(manifest, ensure_ascii=False), encoding="utf-8"
    )
    _materialize_preview(root, manifest, root / "preview" / revision_id)
    _store_project_metadata(root, videoSpec=spec)
    total_bytes = sum(int(entry.get("size") or 0) for entry in manifest["files"].values())
    parent_id = parent_override if parent_override is not None else (current["id"] if current else None)
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            INSERT INTO workspace_revisions(
              id, project_id, parent_id, reason, turn_id, manifest_path, content_hash,
              file_count, total_bytes, incomplete, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                revision_id,
                project_id,
                parent_id,
                reason,
                turn_id,
                f"snapshots/{revision_id}.json",
                manifest["hash"],
                len(manifest["files"]),
                total_bytes,
                1 if incomplete else 0,
                stamp,
            ),
        )
        conn.execute(
            "UPDATE workspaces SET current_revision=?, updated_at=? WHERE id=?",
            (revision_id, stamp, project_id),
        )
    return {
        "id": revision_id,
        "projectId": project_id,
        "parentId": parent_id,
        "reason": reason,
        "turnId": turn_id,
        "contentHash": manifest["hash"],
        "fileCount": len(manifest["files"]),
        "totalBytes": total_bytes,
        "incomplete": incomplete,
        "createdAt": stamp,
        "unchanged": False,
    }


def _load_manifest(project_id: str, revision_id: str) -> dict[str, Any]:
    if not re.fullmatch(r"[A-Za-z0-9_-]+", revision_id):
        raise KeyError(revision_id)
    path = project_dir(project_id) / "snapshots" / f"{revision_id}.json"
    if not path.is_file():
        raise KeyError(revision_id)
    return json.loads(path.read_text(encoding="utf-8"))


@_editable
def restore_revision(project_id: str, revision_id: str) -> dict[str, Any]:
    _require_idle(project_id)
    root = project_dir(project_id)
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM workspace_revisions WHERE id=? AND project_id=?", (revision_id, project_id)
        ).fetchone()
    if not row:
        raise KeyError(revision_id)
    manifest = _load_manifest(project_id, revision_id)
    workspace = root / "workspace"
    staging = root / f".restore-{uuid.uuid4().hex}"
    previous = root / f".previous-{uuid.uuid4().hex}"
    try:
        _materialize_manifest(root, manifest, staging)
        if workspace.exists():
            workspace.rename(previous)
        try:
            staging.rename(workspace)
        except OSError:
            if previous.exists():
                previous.rename(workspace)
            raise
    finally:
        shutil.rmtree(staging, ignore_errors=True)
    shutil.rmtree(previous, ignore_errors=True)
    for child in ("assets", "notes", "submissions"):
        (workspace / child).mkdir(exist_ok=True)
    revision = create_snapshot(project_id, reason="restore", parent_override=revision_id, force=True)
    log_activity("workspace", "restore", target_id=project_id, message=f"恢复到版本 {revision_id}")
    return revision


def workspace_diff(project_id: str, from_revision: str, to_revision: str) -> dict[str, Any]:
    root = project_dir(project_id)
    previous, current = (_load_manifest(project_id, rev) for rev in (from_revision, to_revision))
    before, after = previous["files"], current["files"]
    old_spec, new_spec = (_saved_spec(root, m) for m in (previous, current))
    added = [path for path in after if path not in before]
    removed = [path for path in before if path not in after]
    modified = [
        path
        for path in after
        if path in before and before[path]["sha256"] != after[path]["sha256"]
    ]
    return {
        "from": from_revision,
        "to": to_revision,
        "added": sorted(added),
        "modified": sorted(modified),
        "removed": sorted(removed),
        **({"specChange": {"before": old_spec, "after": new_spec}} if old_spec != new_spec else {}),
    }


# ---------------------------------------------------------------------------
# Scaffolding and project metadata
# ---------------------------------------------------------------------------


def _starter_index_html(title: str, width: int = 1920, height: int = 1080, duration: float = 10.0, fps: int = 30) -> str:
    safe_title = html.escape(json.dumps(title or "新作品", ensure_ascii=False), quote=False).replace("\x27", "&#39;")
    return f"""<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={width}, height={height}" />
    <script src="vendor/gsap.min.js"></script>
    <style>
      :root {{ --ground: #0b0c10; --ink: #f6f5f2; --accent: #ff7b52; }}
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ width: {width}px; height: {height}px; overflow: hidden; background: var(--ground); }}
      #root {{ position: relative; width: 100%; height: 100%; overflow: hidden; background: var(--ground); color: var(--ink); font-family: "PingFang SC", "Hiragino Sans GB", sans-serif; }}
      #title {{ position: absolute; left: 8%; top: 38%; font-size: {int(min(width, height) * 0.085)}px; font-weight: 800; line-height: 1.15; max-width: 78%; }}
      #rule {{ position: absolute; left: 8%; top: 31%; width: 120px; height: 8px; background: var(--accent); }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{duration}" data-width="{width}" data-height="{height}" data-fps="{fps}" data-composition-variables='[{{"id":"title","type":"string","label":"主标题","default":{safe_title}}}]'>
      <div id="rule" class="clip" data-start="0" data-duration="{duration}" data-track-index="0"></div>
      <h1 id="title" class="clip" data-start="0" data-duration="{duration}" data-track-index="1">{html.escape(title or "新作品")}</h1>
    </div>
    <script>
      const vars = (window.__hyperframes && window.__hyperframes.getVariables) ? window.__hyperframes.getVariables() : {{}};
      if (vars.title != null) document.getElementById("title").textContent = vars.title;
      const tl = gsap.timeline({{ paused: true }});
      tl.fromTo("#rule", {{ scaleX: 0, transformOrigin: "left center" }}, {{ scaleX: 1, duration: 0.6, ease: "power3.out" }}, 0);
      tl.fromTo("#title", {{ opacity: 0, y: 60 }}, {{ opacity: 1, y: 0, duration: 0.8, ease: "power3.out" }}, 0.2);
      tl.to("#title", {{ opacity: 1, duration: {max(0.2, duration - 1.2)} }}, 0.9);
      tl.to("#root", {{ opacity: 0, duration: 0.3, ease: "power2.in" }}, {max(0.5, duration - 0.3)});
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
"""


def _agents_md(project_id: str) -> str:
    return f"""# 动效工作台项目约定

你是 Personal Motion Hub 动效工作台的创作 Agent。当前目录 `workspace/` 是项目唯一可写目录；使用你自己的 skills、MCP 和工具自由创作 HyperFrames 视频。

## 目录
- `../materials/`：只读素材（`catalog.json`、动效、字体、音效、背景音乐、风格、参考元数据）。不要修改。
- `../reference/`：参考视频的抽象分析、关键帧与说明（若有）。参考只提炼风格，不复用画面、音轨、文案或镜头顺序。
- `workspace/`：HyperFrames 工程。入口 `index.html`；`AGENTS.md`、`credits.json`、`variables.json`、`notes/`、`submissions/` 都在这里。
- `../snapshots/`、`../renders/` 由平台管理，不需要手动修改。

## HyperFrames 契约
- 画面写在 `index.html`（或 `compositions/` 并挂载）。根节点必须有 `data-composition-id`、`data-start`、`data-duration`、`data-width`、`data-height`、`data-fps`。
- 每轮遵循工作台发来的最新视频规格（见只读 `../project.json` 的 `videoSpec`），重写入口时也要保留画幅、尺寸、帧率和固定时长。智能时长由你根据目标决定，初始模板秒数只用于预览。将实际总秒数写入根节点，并同步分镜、音轨和动画结束时间。
- 每个可见片段带 `class="clip"` 以及 `id`、`data-start`、`data-duration`、`data-track-index`。
- 动画时间线必须 `paused: true`，并注册到 `window.__timelines["<composition-id>"]`，不要依赖 `Date.now()`、未设种子的随机数或渲染中联网请求。
- 本地脚本/字体/图片/音视频放 `assets/` 或 `vendor/`。`vendor/gsap.min.js` 已提供。
- 本地 HyperFrames CLI：`{HF_CLI_PATH}`，可运行 `lint`、`check`、`snapshot --at 0,2,5` 自检；成片渲染由平台触发。

## 素材规则
- 正式动效（`materials/motions/formal/`）可直接使用；候选动效（`materials/motions/candidate/`）只读参考，不能把候选预览片段直接放进成片，需要改编后在 `submissions/` 里登记 `derivedFrom`。
- 在 `credits.json` 登记实际使用的素材 ID，格式为 `{{"motions":[],"fonts":[],"sounds":[],"bgm":[]}}`。字体、音效和动效保留各自的许可信息。
- {WORKSPACE_MUSIC_RULE}
- 用户可调参数写进 `variables.json`（key 为变量 id，value 为用户覆盖值），并在 HTML 根节点用 `data-composition-variables` 声明默认值，脚本用 `window.__hyperframes.getVariables()` 读取。
- 新创作或改编出的可复用动效放到 `submissions/<motion_id>/`，包含 `motion.json`（title、category、summary、license、derivedFrom、durationSeconds）与可运行的 `index.html`。
- 过程说明、脚本、分镜写进 `notes/`，方便用户回看。

## 禁止事项
- 不要发布作品、不要把动效转正、不要修改 `../materials/` 或 `../reference/`。
- 用户确认收录与转正由平台界面完成。
"""


def _scaffold_workspace(project_id: str, title: str, *, width: int = 1920, height: int = 1080, duration: float = 10.0, fps: int = 30) -> None:
    workspace = workspace_dir(project_id)
    (workspace / "vendor").mkdir(parents=True, exist_ok=True)
    (workspace / "assets").mkdir(parents=True, exist_ok=True)
    (workspace / "notes").mkdir(parents=True, exist_ok=True)
    (workspace / "submissions").mkdir(parents=True, exist_ok=True)
    if GSAP_SOURCE.is_file():
        shutil.copy2(GSAP_SOURCE, workspace / "vendor" / "gsap.min.js")
    (workspace / "index.html").write_text(_starter_index_html(title, width, height, duration, fps), encoding="utf-8")
    (workspace / "hyperframes.json").write_text(
        json.dumps(
            {
                "$schema": "https://hyperframes.heygen.com/schema/hyperframes.json",
                "registry": "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
                "paths": {"blocks": "compositions", "components": "compositions/components", "assets": "assets"},
                "media": {"autoProxy": True},
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    (workspace / "AGENTS.md").write_text(_agents_md(project_id), encoding="utf-8")
    (workspace / "credits.json").write_text(
        json.dumps({"motions": [], "fonts": [], "sounds": [], "bgm": []}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    (workspace / "variables.json").write_text("{}\n", encoding="utf-8")
    (workspace / "notes" / "README.md").write_text("# 创作笔记\n\n这里记录脚本、分镜和迭代说明。\n", encoding="utf-8")
    (workspace / "submissions" / "README.md").write_text(
        "# Submissions\n\n新创作或改编的可复用动效放在 `submissions/<motion_id>/`，包含 `motion.json` 和可运行的 `index.html`。\n",
        encoding="utf-8",
    )


def _project_dict(row: dict[str, Any]) -> dict[str, Any]:
    project_id = row["id"]
    revision_id = row.get("current_revision") or ""
    directory = project_dir(project_id)
    return {
        "id": project_id,
        "title": row["title"],
        "prompt": row.get("user_text") or "",
        "categoryId": row.get("category_id") or categories.GENERAL,
        "referenceMode": row.get("reference_mode") or "none",
        "status": row.get("status") or "active",
        "archived": row.get("status") == "archived",
        "permission": row.get("permission") or "auto",
        "modelId": row.get("model_id") or "",
        "threadId": row.get("thread_id") or "",
        "currentRevision": revision_id,
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "workspacePath": str(directory / "workspace"),
        "projectPath": str(directory),
        "previewUrl": hyperframes_worker.preview_url(project_id, revision_id or "workspace"),
        "livePreviewUrl": hyperframes_worker.preview_url(project_id, "workspace"),
    }


def conversation_history(
    query: str = "", offset: int = 0, limit: int = 30, archived: bool | None = None,
) -> dict[str, Any]:
    """List project conversations and historical Studio chats without loading projects."""
    sql = """
        SELECT w.id AS id,w.title AS title,w.updated_at AS updated_at,'workspace' AS kind,
               w.status='archived' AS archived,t.status AS status,
               substr(coalesce(t.user_text, w.user_text),1,160) AS last_text,
               EXISTS (SELECT 1 FROM workspace_approvals a WHERE a.project_id=w.id AND a.status='pending') AS pending,
               EXISTS (SELECT 1 FROM workspace_renders r WHERE r.project_id=w.id AND r.status IN ('running','queued')) AS rendering,
               (SELECT count(*) FROM workspace_queue q WHERE q.project_id=w.id) AS queued_count
        FROM workspaces w LEFT JOIN workspace_turns t ON t.id=(
            SELECT id FROM workspace_turns WHERE project_id=w.id ORDER BY seq DESC LIMIT 1
        )
        WHERE :term='' OR instr(lower(w.title),:term) OR instr(lower(w.user_text),:term)
        OR EXISTS (SELECT 1 FROM workspace_turns h WHERE h.project_id=w.id
                   AND (instr(lower(h.user_text),:term) OR instr(lower(h.assistant_text),:term)))
        UNION ALL
        SELECT c.id,c.title,c.updated_at,'studio',1,NULL,substr(t.user_text,1,160),0,0,0
        FROM studio_conversations c JOIN studio_turns t ON t.id=(
            SELECT id FROM studio_turns WHERE conversation_id=c.id ORDER BY seq DESC LIMIT 1
        )
        WHERE :term='' OR instr(lower(c.title),:term)
        OR EXISTS (SELECT 1 FROM studio_turns h WHERE h.conversation_id=c.id
                   AND (instr(lower(h.user_text),:term) OR instr(lower(h.assistant_text),:term)))
    """
    sql = f"SELECT * FROM ({sql}) WHERE :archived IS NULL OR archived=:archived"
    params = {"term": query.strip().lower(), "size": limit, "offset": offset, "archived": archived}
    with db() as conn:
        total = conn.execute(f"SELECT COUNT(*) FROM ({sql})",params).fetchone()[0]
        rows = conn.execute(sql+" ORDER BY updated_at DESC, id DESC LIMIT :size OFFSET :offset",params).fetchall()
    return {"total":total,"items":[{
        "id":row["id"], "kind":row["kind"], "title":row["title"], "updatedAt":row["updated_at"],
        "archived":bool(row["archived"]), "running":row["status"] in {"queued","running"},
        "pending":bool(row["pending"]), "rendering":bool(row["rendering"]),
        "queuedCount":row["queued_count"], "lastStatus":row["status"], "lastMessage":row["last_text"],
    } for row in rows]}


def list_workspaces(limit: int = 50, offset: int = 0) -> dict[str, Any]:
    with db() as conn:
        total = conn.execute("SELECT COUNT(*) AS n FROM workspaces").fetchone()["n"]
        rows = conn.execute(
            "SELECT * FROM workspaces ORDER BY updated_at DESC, created_at DESC LIMIT ? OFFSET ?",
            (limit, offset),
        ).fetchall()
        items = []
        for row in rows:
            project = _project_dict(dict(row))
            cover = conn.execute(
                """SELECT id FROM workspace_renders WHERE project_id=? AND revision_id=?
                   AND status='succeeded' AND cover_path IS NOT NULL ORDER BY rowid DESC LIMIT 1""",
                (row["id"], row["current_revision"]),
            ).fetchone()
            frame = conn.execute(
                """SELECT id FROM workspace_artifacts WHERE project_id=? AND revision_id=? AND kind='keyframe'
                   ORDER BY id DESC LIMIT 1 OFFSET 1""", (row["id"],row["current_revision"]),
            ).fetchone()
            prefix = f"/api/workspaces/{row['id']}"
            project["thumbnail"] = (f"{prefix}/renders/{cover['id']}/cover" if cover
                                    else f"{prefix}/artifacts/{frame['id']}" if frame else None)
            items.append(project)
    return {"items": items, "total": total}


def get_workspace(project_id: str) -> dict[str, Any] | None:
    if not _valid_project_id(project_id):
        return None
    with db() as conn:
        row = conn.execute("SELECT * FROM workspaces WHERE id=?", (project_id,)).fetchone()
        if not row:
            return None
        revisions = conn.execute(
            "SELECT * FROM workspace_revisions WHERE project_id=? ORDER BY created_at DESC, rowid DESC",
            (project_id,),
        ).fetchall()
        turns = conn.execute(
            "SELECT * FROM workspace_turns WHERE project_id=? ORDER BY seq DESC LIMIT 60",
            (project_id,),
        ).fetchall()
        turns = [dict(entry) for entry in turns]
        turn_ids = [turn["id"] for turn in turns]
        events: list[dict[str, Any]] = []
        if turn_ids:
            placeholders = ",".join("?" for _ in turn_ids)
            events = [
                dict(event)
                for event in conn.execute(
                    f"SELECT * FROM workspace_turn_events WHERE turn_id IN ({placeholders}) ORDER BY id",
                    turn_ids,
                ).fetchall()
            ]
        renders = conn.execute(
            "SELECT * FROM workspace_renders WHERE project_id=? ORDER BY created_at DESC, rowid DESC LIMIT 12",
            (project_id,),
        ).fetchall()
        renders = [dict(entry) for entry in renders]
        review = conn.execute(
            "SELECT * FROM workspace_reviews WHERE project_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1",
            (project_id,),
        ).fetchone()
        review = dict(review) if review else None
        mapping = conn.execute(
            "SELECT work_id FROM workspace_works WHERE project_id=?", (project_id,)
        ).fetchone()
        artifacts = conn.execute(
            "SELECT * FROM workspace_artifacts WHERE project_id=? ORDER BY id DESC LIMIT 80",
            (project_id,),
        ).fetchall()
        artifacts = [dict(entry) for entry in artifacts]
        approvals = conn.execute(
            "SELECT * FROM workspace_approvals WHERE project_id=? AND status='pending' ORDER BY created_at DESC",
            (project_id,),
        ).fetchall()
        submissions = conn.execute(
            "SELECT * FROM workspace_submissions WHERE project_id=? ORDER BY created_at DESC LIMIT 30",
            (project_id,),
        ).fetchall()
        submissions = [dict(entry) for entry in submissions]

    directory = project_dir(project_id)
    item = _project_dict(dict(row))
    item["revisions"] = [_revision_dict(dict(entry)) for entry in revisions]
    item["turns"] = [_turn_dict(turn) for turn in reversed(turns)]
    item["events"] = [
        {
            "id": event["id"],
            "turnId": event["turn_id"],
            "seq": event["seq"],
            "type": event["event_type"],
            "payload": json_loads(event["payload_json"], {}),
            "createdAt": event["created_at"],
        }
        for event in events
    ]
    item["renders"] = [
        {
            "id": render["id"],
            "projectId": render["project_id"],
            "revisionId": render["revision_id"],
            "kind": render["kind"],
            "status": render["status"],
            "stage": render["stage"],
            "progress": render["progress"],
            "message": render["message"],
            "error": render.get("error"),
            "videoUrl": f"/api/workspaces/{project_id}/renders/{render['id']}/video" if render.get("output_path") else None,
            "coverUrl": f"/api/workspaces/{project_id}/renders/{render['id']}/cover" if render.get("cover_path") else None,
            "durationSeconds": render.get("duration_seconds"),
            "width": render.get("width"),
            "height": render.get("height"),
            "fps": render.get("fps"),
            "filesize": render.get("filesize"),
            "sha256": render.get("sha256") or "",
            "createdAt": render["created_at"],
            "finishedAt": render.get("finished_at"),
        }
        for render in renders
    ]
    item["review"] = (
        {
            "id": review["id"],
            "renderId": review["render_id"],
            "revisionId": review["revision_id"],
            "renderHash": review["render_hash"],
            "status": review["status"],
            "confirmedByUser": bool(review["confirmed_by_user"]),
            "workId": review.get("work_id"),
            "credits": json_loads(review["credits_json"], {}),
            "promotionStatus": json_loads(review["promotion_status_json"], {}),
            "createdAt": review["created_at"],
            "approvedAt": review.get("approved_at"),
        }
        if review
        else None
    )
    item["workId"] = mapping["work_id"] if mapping else None
    item["artifacts"] = [
        {
            "id": artifact["id"],
            "turnId": artifact.get("turn_id"),
            "revisionId": artifact.get("revision_id"),
            "kind": artifact["kind"],
            "path": artifact["path"],
            "url": f"/api/workspaces/{project_id}/artifacts/{artifact['id']}",
            "meta": json_loads(artifact["meta_json"], {}),
            "createdAt": artifact["created_at"],
        }
        for artifact in artifacts
    ]
    item["pendingApprovals"] = [
        {
            "id": approval["id"],
            "turnId": approval["turn_id"],
            "method": approval["method"],
            "payload": json_loads(approval["payload_json"], {}),
            "createdAt": approval["created_at"],
        }
        for approval in approvals
    ]
    item["submissions"] = [
        {
            "id": submission["id"],
            "revisionId": submission["revision_id"],
            "title": submission["title"],
            "path": submission["path"],
            "status": submission["status"],
            "error": submission.get("error"),
            "motionId": submission.get("motion_id"),
            "createdAt": submission["created_at"],
        }
        for submission in submissions
    ]
    item["credits"] = _read_json_file(directory / "workspace" / "credits.json", None)
    if not isinstance(item["credits"], dict):
        item["creditsError"] = "请先修复 credits.json，确认素材署名"
        item["credits"] = {}
    try:
        item["resolvedCredits"] = _validate_credits(project_id, item["credits"])
    except (ValueError, TypeError) as exc:
        item["creditsError"] = str(exc)
    item["pendingSubmissions"] = _pending_submissions(project_id)
    item["pendingBgm"] = _pending_bgm(project_id)
    item["variables"] = _variables_state(project_id)
    item["reference"] = _reference_summary(project_id)
    manifest = _load_manifest(project_id, item["currentRevision"]) if item["currentRevision"] else {}
    spec = _saved_spec(directory, manifest)
    state = manifest.get("composition")
    # Changing category doesn't rewrite the snapshot. Recheck its immutable root
    # if the cached validation was performed under different duration rules.
    auto_min = categories.auto_min_seconds(item["categoryId"])
    if not state or (spec["durationMode"] == "auto" and manifest.get("autoMinSeconds", video_specs.MIN_SECONDS) != auto_min):
        state = _composition_state(directory, manifest, spec, auto_min=auto_min)
    item.update(videoSpec=spec, width=spec["width"], height=spec["height"], fps=spec["fps"])
    item.update(state)
    item["starterPreview"] = bool(manifest.get("starterIndexHash")) and (
        manifest["starterIndexHash"] == manifest.get("files", {}).get("index.html", {}).get("sha256")
    )
    item["sampleSeconds"] = manifest.get("sampleSeconds")
    if item["sampleSeconds"]:
        item["previewUrl"] += f"?sample={item['sampleSeconds']:g}"
    item["checking"] = (project_id, item["currentRevision"]) in _checking
    if item["categoryId"] == categories.VIBE:
        report = vibe_review.existing(project_id, item["currentRevision"])
        item["production"] = vibe_review.state_of(
            manifest, report, incomplete=bool(revisions and revisions[0]["incomplete"]),
        )
        if item["checking"] and item["production"]["state"] in ("review", "unchecked"):
            item["production"]["state"] = "checking"
    from . import workspace_chat
    item["queue"] = workspace_chat.queue_items(project_id)
    fork_info = _read_json_file(directory / "fork.json",None)
    if fork_info:
        item["parent"] = {k:fork_info.get(k) for k in ("title","projectId","revision","history")}
    item["running"] = any(turn["status"] in {"queued", "running"} for turn in turns)
    return item


def _pending_submissions(project_id: str) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    credits = _read_json_file(workspace_dir(project_id) / "credits.json", {})
    ids = {item["id"] for item in _credit_entries(credits.get("motions"))} if isinstance(credits, dict) else set()
    for directory in _submission_dirs(project_id):
        meta = _read_json_file(directory / "motion.json", {})
        if not isinstance(meta, dict) or str(meta.get("id") or directory.name) not in ids:
            continue
        items.append(
            {
                "id": str(meta.get("id") or directory.name),
                "title": str(meta.get("title") or directory.name),
                "derivedFrom": str(meta.get("derivedFrom") or meta.get("derived_from") or ""),
                "path": str(directory),
            }
        )
    return items


def _pending_bgm(project_id: str) -> list[dict[str, Any]]:
    credits = _read_json_file(workspace_dir(project_id) / "credits.json", {})
    ids = [entry["id"] for entry in _credit_entries(credits.get("bgm"))] if isinstance(credits, dict) else []
    if not ids:
        return []
    pending: list[dict[str, Any]] = []
    with db() as conn:
        for bgm_id in ids:
            row = conn.execute(
                "SELECT id, title, origin, library_status FROM background_music WHERE id=?",
                (bgm_id,),
            ).fetchone()
            if row and row["origin"] == "generated" and row["library_status"] == "pending":
                pending.append({"id": row["id"], "title": row["title"] or row["id"]})
    return pending


def _read_json_file(path: Path, default: Any) -> Any:
    if not path.is_file():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def _variables_state(project_id: str) -> dict[str, Any]:
    workspace = workspace_dir(project_id)
    declarations: list[dict[str, Any]] = []
    index_path = workspace / "index.html"
    if index_path.is_file():
        try:
            text = index_path.read_text(encoding="utf-8")
            match = re.search(r"data-composition-variables\s*=\s*'([^']+)'", text)
            if not match:
                match = re.search(r'data-composition-variables\s*=\s*"([^"]+)"', text)
            if match:
                parsed = json.loads(html.unescape(match.group(1)))
                if isinstance(parsed, list):
                    declarations = [entry for entry in parsed if isinstance(entry, dict)]
        except (OSError, ValueError):
            declarations = []
    schema = _read_json_file(workspace / "variables.schema.json", None)
    if isinstance(schema, list):
        declarations = [entry for entry in schema if isinstance(entry, dict)]
    overrides = _read_json_file(workspace / "variables.json", {})
    if not isinstance(overrides, dict):
        overrides = {}
    return {"declarations": declarations, "overrides": overrides}


@_editable
def save_variables(project_id: str, values: dict[str, Any]) -> dict[str, Any]:
    _require_idle(project_id)
    workspace = workspace_dir(project_id)
    current = _read_json_file(workspace / "variables.json", {})
    if not isinstance(current, dict):
        current = {}
    if any(not isinstance(v, (str, float, int, bool)) and v is not None for v in values.values()):
        raise ValueError("变量仅支持字符串、数字和布尔值")
    current.update(values or {})
    (workspace / "variables.json").write_text(
        json.dumps(current, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    revision = create_snapshot(project_id, reason="variables")
    return {"variables": _variables_state(project_id), "revision": revision}


def create_workspace(payload: dict[str, Any], *, inherit_category: bool = False) -> dict[str, Any]:
    title = str(payload.get("title") or "").strip()[:120] or "新动效项目"
    prompt = str(payload.get("prompt") or "").strip()[:20000]
    permission = str(payload.get("permission") or "auto")
    if permission not in PERMISSIONS:
        raise ValueError("无效的权限档位")
    model_id = str(payload.get("modelId") or "").strip()
    category_id = payload.get("categoryId", categories.GENERAL)
    with db() as conn:
        categories.require_available(conn, category_id, inherited=inherit_category)
    if category_id == categories.VIBE and "durationMode" not in payload and payload.get("durationSeconds") is None:
        payload = {**payload, "durationMode": "auto"}
    spec = video_specs.normalize(payload)
    # HyperFrames needs a playable duration even before the first agent turn.
    duration = spec["durationSeconds"] or max(video_specs.DEFAULT_SECONDS, categories.auto_min_seconds(category_id))

    project_id = uuid.uuid4().hex
    directory = project_dir(project_id)
    try:
        _ensure_project_dirs(directory)
        _scaffold_workspace(project_id, title, width=spec["width"], height=spec["height"],
                            duration=duration, fps=spec["fps"])

        reference_mode = "none"
        reference_payload = payload.get("reference") if isinstance(payload.get("reference"), dict) else {}
        if reference_payload and any(reference_payload.get(key) for key in ("videoId", "url", "filePath")):
            reference_mode = "abstract"
            prepare_reference(
                project_id,
                video_id=reference_payload.get("videoId"),
                url=reference_payload.get("url"),
                file_path=reference_payload.get("filePath"),
            )

        materialize_materials(project_id, directory)
        if category_id == categories.VIBE:
            sync_vibe_materials(directory)
        stamp = now_iso()
        with db() as conn:
            conn.execute("BEGIN IMMEDIATE")
            categories.require_available(conn, category_id, inherited=inherit_category)
            conn.execute(
                """INSERT INTO workspaces(
                    id, title, user_text, reference_mode, category_id, permission, model_id, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (project_id, title, prompt, reference_mode, category_id, permission, model_id, stamp, stamp),
            )
    except Exception:
        shutil.rmtree(directory, ignore_errors=True)
        raise
    (directory / "project.json").write_text(
        json.dumps(
            {
                "id": project_id,
                "title": title,
                "prompt": prompt,
                "referenceMode": reference_mode,
                "categoryId": category_id,
                "videoSpec": spec,
                "createdAt": stamp,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    create_snapshot(project_id, reason="create", force=True, video_spec=spec)
    log_activity("workspace", "create", target_id=project_id, message=f"创建动效工作区：{title}")
    item = get_workspace(project_id)
    assert item is not None
    return item


@_serialized
def update_workspace(project_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    project = get_workspace(project_id)
    if not project:
        raise KeyError(project_id)
    if "archived" in payload:
        if len(payload) != 1:
            raise ValueError("请单独归档或恢复对话")
        archived = payload["archived"]
        if archived == project["archived"]:
            return project
        if archived:
            _require_idle(project_id)
            if project["pendingApprovals"]:
                raise ValueError("请先处理等待回复的请求")
            if project["queue"]:
                raise ValueError("请先处理排队消息")
            if _has_active_render(project_id):
                raise ValueError("请等待渲染结束后再归档")
        # Filing a conversation does not change its last activity or revision.
        status = "archived" if archived else "active"
        with db() as conn:
            conn.execute("UPDATE workspaces SET status=? WHERE id=?", (status, project_id))
        from .workspace_chat import signal_project
        signal_project(project_id)
        return {**project, "status": status, "archived": archived}
    if project["archived"]:
        raise ValueError("对话已归档，请先恢复对话")
    category_id = payload.get("categoryId", project["categoryId"])
    if category_id != project["categoryId"]:
        _require_idle(project_id)
        with db() as conn:
            categories.require_available(conn, category_id)
    if "videoSpec" in payload:
        spec = video_specs.normalize(payload["videoSpec"])
        if spec != project["videoSpec"]:
            _require_idle(project_id)
            if _has_active_render(project_id):
                raise ValueError("请等待渲染结束后再调整视频规格")
            create_snapshot(project_id, reason="specs", force=True, video_spec=spec, category_id=category_id)
    updates: dict[str, Any] = {}
    if category_id != project["categoryId"]:
        updates["category_id"] = category_id
    if "title" in payload and str(payload.get("title") or "").strip():
        updates["title"] = str(payload["title"]).strip()[:120]
    if "permission" in payload and str(payload.get("permission")) in PERMISSIONS:
        updates["permission"] = str(payload["permission"])
    if "modelId" in payload:
        updates["model_id"] = str(payload.get("modelId") or "").strip()
    if not updates:
        return get_workspace(project_id) or {}
    updates["updated_at"] = now_iso()
    assignments = ", ".join(f"{key}=?" for key in updates)
    with db() as conn:
        if "category_id" in updates:
            conn.execute("BEGIN IMMEDIATE")
            categories.require_available(conn, category_id)
            _store_project_metadata(project_dir(project_id), categoryId=category_id)
        conn.execute(
            f"UPDATE workspaces SET {assignments} WHERE id=?",
            (*updates.values(), project_id),
        )
    if "category_id" in updates:
        from .workspace_chat import signal_project
        signal_project(project_id)
    return get_workspace(project_id) or {}


@_serialized
def delete_workspace(project_id: str) -> bool:
    _require_idle(project_id)
    if not get_workspace(project_id):
        return False
    if (latest_render(project_id) or {}).get("status") in {"queued", "running"}:
        raise ValueError("请先取消渲染")
    if any(k[0] == project_id for k in _checking.copy()):
        raise ValueError("请等待本轮检查结束")
    directory = project_dir(project_id)
    from . import workspace_agent
    workspace_agent.close_session(project_id)
    with db() as conn:
        conn.execute("DELETE FROM workspaces WHERE id=?", (project_id,))
        locations = get_setting(conn, "workspace_locations", {})
        if locations.pop(project_id, None):
            set_setting(conn, "workspace_locations", locations)
    if directory.is_dir() and directory.name == project_id:
        shutil.rmtree(directory, ignore_errors=True)
    log_activity("workspace", "delete", target_id=project_id, message="删除动效工作区")
    return True


# ---------------------------------------------------------------------------
# Reference video preprocessing
# ---------------------------------------------------------------------------


def _reference_summary(project_id: str) -> dict[str, Any] | None:
    reference = project_dir(project_id) / "reference"
    analysis = _read_json_file(reference / "analysis.json", None)
    meta = _read_json_file(reference / "meta.json", None)
    if not analysis and not meta:
        return None
    frames_dir = reference / "frames"
    frames = sorted(
        f"/api/workspaces/{project_id}/reference/frames/{path.name}"
        for path in frames_dir.glob("*")
        if path.is_file()
    ) if frames_dir.is_dir() else []
    return {"meta": meta or {}, "analysis": analysis or {}, "frames": frames}


def _analysis_markdown(meta: dict[str, Any], analysis: dict[str, Any]) -> str:
    lines = [
        f"# 参考视频分析：{meta.get('title') or meta.get('id') or '参考视频'}",
        "",
        "> 只提炼构图、配色、字体层级、节奏和转场意图；不要复用画面、音轨、文案或镜头顺序。",
        "",
        f"- 来源：{meta.get('platform') or '上传/链接'}",
        f"- 时长：{meta.get('duration')} 秒；尺寸：{meta.get('width')}×{meta.get('height')}；帧率：{meta.get('fps')}",
        f"- 分析方式：{analysis.get('source') or 'deterministic'}",
        "",
    ]
    if analysis.get("visualStyle"):
        lines += ["## 视觉风格", str(analysis["visualStyle"]), ""]
    if analysis.get("pacing"):
        lines += ["## 节奏", str(analysis["pacing"]), ""]
    if analysis.get("palette"):
        lines += ["## 主色板", ", ".join(str(value) for value in analysis["palette"]), ""]
    if analysis.get("cutTimestamps"):
        lines += ["## 镜头切点（秒）", ", ".join(str(value) for value in analysis["cutTimestamps"]), ""]
    if analysis.get("typography"):
        lines += ["## 字体与层级", str(analysis["typography"]), ""]
    if analysis.get("transitions"):
        lines += ["## 转场意图", str(analysis["transitions"]), ""]
    if analysis.get("safeTransferNotes"):
        lines += ["## 安全迁移", *[f"- {item}" for item in analysis["safeTransferNotes"]], ""]
    if analysis.get("warnings"):
        lines += ["## 注意", *[f"- {item}" for item in analysis["warnings"]], ""]
    lines += [
        "## 关键帧",
        "参考帧位于 `../reference/frames/`，请自行查看后再决定构图与节奏。",
        "",
    ]
    return "\n".join(lines)


def _write_reference(project_id: str, meta: dict[str, Any], analysis: dict[str, Any], frame_paths: list[Path], source_file: Path | None = None) -> None:
    reference = project_dir(project_id) / "reference"
    frames_dir = reference / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    for index, frame_path in enumerate(frame_paths):
        if frame_path.is_file():
            if frame_path.parent.resolve() == frames_dir.resolve():
                continue
            target = frames_dir / f"frame_{index:02d}{frame_path.suffix or '.jpg'}"
            if not target.exists():
                shutil.copy2(frame_path, target)
    if source_file and source_file.is_file():
        target = reference / f"source{source_file.suffix or '.mp4'}"
        if not target.exists():
            try:
                os.link(source_file, target)
            except OSError:
                shutil.copy2(source_file, target)
    (reference / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    (reference / "analysis.json").write_text(json.dumps(analysis, ensure_ascii=False, indent=2), encoding="utf-8")
    (reference / "analysis.md").write_text(_analysis_markdown(meta, analysis), encoding="utf-8")


def _wait_download_job(job_id: str, timeout: float = 300.0) -> dict[str, Any]:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        with db() as conn:
            row = conn.execute("SELECT * FROM download_jobs WHERE id=?", (job_id,)).fetchone()
        if not row:
            raise RuntimeError("下载任务不存在")
        if row["status"] == "success" and row["video_pk"]:
            video = get_collected(int(row["video_pk"]), include_frames=True)
            if video:
                return video
        if row["status"] == "failed":
            raise RuntimeError(row["message"] or "参考视频下载失败")
        time.sleep(0.5)
    raise RuntimeError("参考视频下载超时")


def prepare_reference(
    project_id: str,
    *,
    video_id: int | str | None = None,
    url: str | None = None,
    file_path: str | Path | None = None,
) -> dict[str, Any]:
    from .downloader import download_manager, extract_urls
    from .reference_analysis import _deterministic_analysis, analyze_reference_video

    directory = project_dir(project_id)
    reference = directory / "reference"
    reference.mkdir(parents=True, exist_ok=True)

    if file_path:
        source = Path(file_path).expanduser().resolve()
        if not source.is_file():
            raise ValueError("参考视频文件不存在")
        probe = probe_video(source)
        frames = extract_reference_frames(source, reference / "frames", count=8)
        video_payload = {
            "title": source.stem,
            "duration": probe.get("duration"),
            "width": probe.get("width"),
            "height": probe.get("height"),
            "fps": probe.get("fps"),
            "frames": [{"path": item["path"], "timestampSeconds": item["timestamp_seconds"]} for item in frames],
        }
        analysis = _deterministic_analysis(video_payload)
        meta = {
            "id": f"upload:{source.name}",
            "title": source.stem,
            "platform": "上传",
            "duration": probe.get("duration"),
            "width": probe.get("width"),
            "height": probe.get("height"),
            "fps": probe.get("fps"),
        }
        _write_reference(project_id, meta, analysis, [Path(item["path"]) for item in frames], source)
        return _reference_summary(project_id) or {}

    video: dict[str, Any] | None = None
    if video_id:
        video = get_collected(int(video_id), include_frames=True)
        if not video:
            raise ValueError("参考视频不存在")
    elif url:
        links = extract_urls(str(url))
        if not links:
            raise ValueError("请输入有效的参考视频链接")
        jobs = download_manager.enqueue(links[:1])
        if not jobs:
            raise RuntimeError("未能创建参考视频下载任务")
        video = _wait_download_job(str(jobs[0]["id"]))
    else:
        raise ValueError("缺少参考视频来源")

    if not video.get("frames") or not video.get("analysis"):
        video = analyze_reference_video(int(video["id"]))
    frames = video.get("frames") or []
    frame_paths: list[Path] = []
    for frame in frames:
        path_value = frame.get("path") or frame.get("imagePath")
        if path_value and Path(path_value).is_file():
            frame_paths.append(Path(path_value))
    meta = {
        "id": video.get("id"),
        "title": video.get("title") or "",
        "platform": video.get("platformLabel") or video.get("platform") or "",
        "sourceUrl": video.get("sourceUrl") or "",
        "duration": video.get("duration"),
        "width": video.get("width"),
        "height": video.get("height"),
        "fps": video.get("fps"),
    }
    analysis = video.get("analysis") or {}
    source_candidate = video.get("proxyPath") or video.get("localPath")
    source_file = Path(source_candidate) if source_candidate and Path(source_candidate).is_file() else None
    _write_reference(project_id, meta, analysis, frame_paths, source_file)
    log_activity("workspace", "reference", target_id=project_id, message="预处理参考视频分析")
    return _reference_summary(project_id) or {}


# ---------------------------------------------------------------------------
# Turns, events, approvals
# ---------------------------------------------------------------------------


def append_turn_event(turn_id: str, event_type: str, payload: dict[str, Any]) -> int:
    stamp = now_iso()
    with _event_seq_lock:
        with db() as conn:
            row = conn.execute("SELECT * FROM workspace_turns WHERE id=?", (turn_id,)).fetchone()
            if not row:
                return 0
            seq = int(
                conn.execute(
                    "SELECT COALESCE(MAX(seq), 0) + 1 AS seq FROM workspace_turn_events WHERE turn_id=?",
                    (turn_id,),
                ).fetchone()["seq"]
            )
            conn.execute(
                """
                INSERT INTO workspace_turn_events(turn_id, seq, event_type, payload_json, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (turn_id, seq, str(event_type)[:80], json_dumps(payload or {}), stamp),
            )
            conn.execute("UPDATE workspace_turns SET updated_at=? WHERE id=?", (stamp, turn_id))
    events_path = project_dir(row["project_id"]) / "runs" / turn_id / "events.jsonl"
    events_path.parent.mkdir(parents=True, exist_ok=True)
    with events_path.open("a", encoding="utf-8") as handle:
        handle.write(
            json.dumps({"seq": seq, "type": event_type, "payload": payload, "at": stamp}, ensure_ascii=False)
            + "\n"
        )
    from .workspace_chat import signal_project
    signal_project(row["project_id"])
    return seq


def stream_disconnected(error: Any) -> bool:
    # Older turns store a serialized app-server error. Its final code can be
    # "other" even when all the intermediate notices used responseStreamDisconnected.
    message = str(error or "").lower()
    return any(marker in message for marker in (
        "responsestreamdisconnected", "stream disconnected before completion",
        "stream closed before response.completed",
    ))


def _turn_dict(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "projectId": row["project_id"],
        "seq": row["seq"],
        "userText": row["user_text"],
        "category": json_loads(row.get("category_json")),
        "status": row["status"],
        "permission": row["permission"],
        "modelId": row["model_id"],
        "baseRevision": row.get("base_revision"),
        "resultRevision": row.get("result_revision"),
        "assistantText": row.get("assistant_text") or "",
        "error": row.get("error"),
        "streamDisconnected": row["status"] == "failed" and stream_disconnected(row.get("error")),
        "legacyTimeout": row["status"] == "failed" and row.get("error") == "Agent 回合超时",
        "durationMs": row.get("duration_ms"),
        "threadId": row.get("thread_id"),
        "turnId": row.get("turn_id"),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "finishedAt": row.get("finished_at"),
    }


@_editable
def start_workspace_turn(
    project_id: str,
    *,
    message: str,
    permission: str | None = None,
    model_id: str | None = None,
    attachments: dict[str, Any] | None = None,
    queued_id: str | None = None,
    sample_revision: str = "",
    recover_turn_id: str = "",
) -> dict[str, Any]:
    from . import workspace_agent, workspace_chat

    workspace = get_workspace(project_id)
    if not workspace:
        raise KeyError(project_id)
    if not message.strip():
        raise ValueError("请输入本轮需求")
    if workspace.get("running"):
        raise ValueError("当前项目已有正在执行的回合")
    if sample_revision and (sample_revision != workspace["currentRevision"] or not workspace["sampleSeconds"]
                            or workspace["specError"] or workspace["durationPending"]):
        raise ValueError("样片已更新或规格不符，请刷新并核对当前预览")
    resume_full = False
    if recover_turn_id:
        last = workspace["turns"][-1] if workspace["turns"] else None
        if (not last or last["id"] != recover_turn_id or not (last["streamDisconnected"] or last["legacyTimeout"])
                or last["resultRevision"] != workspace["currentRevision"] or last["userText"].strip() == "/compact"):
            raise ValueError("项目进度已变化，请刷新后查看最新消息")
        # A retry deliberately reuses the saved input, never a draft from another tab.
        original = next((e["payload"] for e in workspace["events"]
                         if e["turnId"] == recover_turn_id and e["type"] == "user.context"), {})
        previous = last.get("category") or {}
        resume_full = previous.get("id") == workspace["categoryId"] and previous.get("stage") == "full"
        attachments = {**original, "revision": workspace["currentRevision"],
                       "effort": (attachments or {}).get("effort", original.get("effort", ""))}
    attachments = workspace_chat.validate_context(project_id, attachments or {})
    if message.strip()=="/compact" and any(attachments[k] for k in ("files","skills","attachments","points")):
        raise ValueError("请先发送或移除附件，再压缩上下文")
    if message.strip()=="/compact" and not workspace.get("threadId"):
        raise ValueError("当前项目还没有可压缩的会话")
    try:
        if workspace["categoryId"] == categories.VIBE:
            sync_vibe_materials(project_dir(project_id))
        sync_bgm_materials(project_dir(project_id))
    except Exception as exc:
        log_activity(
            "workspace",
            "materials",
            target_id=project_id,
            message=f"同步工作区素材失败：{str(exc)[:300]}",
        )
    effective_permission = permission or workspace["permission"] or "auto"
    if effective_permission not in PERMISSIONS:
        effective_permission = "auto"
    effective_model = (model_id if model_id is not None else workspace.get("modelId") or "").strip()
    turn_id = uuid.uuid4().hex
    with db() as conn:
        seq = int(
            conn.execute(
                "SELECT COALESCE(MAX(seq), 0) + 1 AS seq FROM workspace_turns WHERE project_id=?",
                (project_id,),
            ).fetchone()["seq"]
        )
    base_revision = workspace.get("currentRevision") or ""
    manifest = _load_manifest(project_id, base_revision)
    starter = bool(manifest.get("sampleDraft")) or (
        manifest.get("starterIndexHash") == manifest.get("files", {}).get("index.html", {}).get("sha256")
    )
    if workspace["categoryId"] == categories.VIBE and (manifest.get("approvedSample") or manifest.get("assemblyIssue")):
        starter = False
    stamp = now_iso()
    with db() as conn:
        category = None if message.strip() == "/compact" else categories.pin(
            conn, workspace["categoryId"], message, starter=starter,
            pending=bool(workspace["sampleSeconds"]), confirmed=bool(sample_revision) or resume_full,
            planning=attachments["mode"] == "plan",
        )
        conn.execute(
            """
            INSERT INTO workspace_turns(
              id, project_id, seq, user_text, status, permission, model_id,
              base_revision, thread_id, events_path, created_at, updated_at, category_json
            ) VALUES (?, ?, ?, ?, 'queued', ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                turn_id,
                project_id,
                seq,
                message[:20000],
                effective_permission,
                effective_model,
                base_revision,
                workspace.get("threadId") or "",
                f"runs/{turn_id}/events.jsonl",
                stamp,
                stamp,
                json_dumps(category) if category else None,
            ),
        )
        conn.execute(
            "UPDATE workspaces SET updated_at=?, permission=?, model_id=? WHERE id=?",
            (stamp, effective_permission, effective_model, project_id),
        )
        if queued_id:
            queued = conn.execute(
                "DELETE FROM workspace_queue WHERE id=? AND project_id=? RETURNING created_at",
                (queued_id, project_id),
            ).fetchone()
            if not queued:
                raise ValueError("排队消息已被处理")
    # Preserve when the user sent a queued message without counting the time
    # it waited in the queue as execution time or adding metadata to model input.
    sent_at = queued["created_at"] if queued_id else stamp
    append_turn_event(turn_id, "user.context", {**attachments, "sentAt": sent_at})
    if attachments.get("points"):
        append_turn_event(turn_id, "user.annotations", {"points": attachments["points"][:20], "revision": base_revision})
    thread = threading.Thread(
        target=workspace_agent.run_turn,
        args=(turn_id, project_id),
        kwargs={"attachments": attachments or {}},
        name=f"pmh-workspace-{turn_id[:8]}",
        daemon=True,
    )
    thread.start()
    return get_workspace(project_id) or workspace


def finalize_turn(
    turn_id: str,
    *,
    status: str,
    assistant_text: str = "",
    error: str | None = None,
    thread_id: str | None = None,
    provider_turn_id: str | None = None,
    duration_ms: int | None = None,
    finished_at: str | None = None,
) -> dict[str, Any] | None:
    # Saving a large snapshot and extracting preview frames are post-processing.
    finished_at = finished_at or now_iso()
    with db() as conn:
        row = conn.execute("SELECT * FROM workspace_turns WHERE id=?", (turn_id,)).fetchone()
        if not row:
            return None
        project_id = row["project_id"]
    revision = create_snapshot(
        project_id,
        reason="turn",
        turn_id=turn_id,
        incomplete=status in {"failed", "cancelled"},
        # Keep partial edits, but a dropped connection with no changes should
        # leave the last usable preview and its review state in place.
        force=status == "cancelled" or (status == "failed" and not stream_disconnected(error)),
        stage=json_loads(row["category_json"], {}).get("stage", ""),
    )
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            "UPDATE workspace_approvals SET status='resolved',decision='decline',resolved_at=? WHERE turn_id=? AND status='pending'",
            (stamp, turn_id),
        )
        conn.execute(
            """
            UPDATE workspace_turns
            SET status=?, assistant_text=?, error=?, result_revision=?,
                thread_id=COALESCE(?, thread_id), turn_id=COALESCE(?, turn_id),
                updated_at=?, finished_at=?, duration_ms=?
            WHERE id=?
            """,
            (
                status,
                assistant_text[:40000],
                error[:2000] if error else None,
                revision["id"],
                thread_id,
                provider_turn_id,
                stamp,
                finished_at,
                duration_ms,
                turn_id,
            ),
        )
        conn.execute(
            "UPDATE workspaces SET updated_at=?, thread_id=COALESCE(?, thread_id) WHERE id=?",
            (stamp, thread_id, project_id),
        )
    if status == "succeeded":
        queue_checks(project_id, revision["id"], turn_id)
    append_turn_event(turn_id, "turn.finished", {"status":status, "revision":revision["id"]})
    return _turn_dict(dict(row)) | {
        "resultRevision": revision["id"], "status": status, "finishedAt": finished_at, "durationMs": duration_ms,
    }


_checking: set[tuple[str, str]] = set()
_checks_lock = threading.Lock()
_review_locks = [threading.Lock() for _ in range(64)]


def _vibe_check(project_id: str, revision: str, manifest: dict, *, refresh: bool = False) -> dict:
    with _review_locks[hash(revision) % len(_review_locks)]:
        if not refresh and (prior := vibe_review.existing(project_id, revision)) and vibe_review.inspected(prior):
            return prior
        root = project_dir(project_id)
        preview = root / "preview" / revision
        report = vibe_review.inspect(root, manifest, _saved_spec(root,manifest), run=preview)
        with db() as conn:
            conn.execute(
                """INSERT INTO workspace_artifacts(project_id,revision_id,kind,path,meta_json,created_at)
                   SELECT project_id,id,'vibe_check','',?,? FROM workspace_revisions WHERE project_id=? AND id=?""",
                (json_dumps(report),now_iso(),project_id,revision),
            )
        return report


def _require_complete(project: dict) -> None:
    if project["starterPreview"]:
        raise ValueError("请先完成创作，初始模板不能作为成片")
    if project["production"]["reason"]:
        raise ValueError(project["production"]["reason"])
    pid, rev = project["id"], project["currentRevision"]
    report = _vibe_check(pid, rev, _load_manifest(pid,rev))
    from .workspace_chat import signal_project
    signal_project(pid)
    if issue := vibe_review.reason(report["checks"]):
        raise ValueError(issue)
    if not vibe_review.inspected(report):
        raise ValueError("整片检查未完成，请在分镜中重新检查")


def queue_checks(project_id: str, revision_id: str, turn_id: str | None = None, *, refresh: bool = False) -> None:
    key = (project_id, revision_id)
    with _checks_lock:
        if key in _checking:
            return
        _checking.add(key)

    def run() -> None:
        try:
            _run_checks(project_id, revision_id, turn_id, refresh=refresh)
        finally:
            with _checks_lock:
                _checking.discard(key)
            from .workspace_chat import signal_project
            signal_project(project_id)

    threading.Thread(target=run, name=f"pmh-checks-{project_id[:8]}", daemon=True).start()


@_editable
def recheck_storyboard(project_id: str, revision: str) -> dict:
    row, _ = vibe_review._revision(project_id, revision)
    queue_checks(project_id, row["id"], refresh=True)
    return {"ok": True}


@_editable
def save_vibe_feedback(project_id: str, payload: dict) -> list:
    return vibe_review.save_feedback(project_id,payload)


def _run_checks(project_id: str, revision_id: str, turn_id: str | None, *, refresh: bool = False) -> None:
    root = project_dir(project_id)
    preview = root / "preview" / revision_id
    snap_dir = root / "artifacts" / (turn_id or revision_id) / "frames"

    def record(kind: str, meta: dict[str, Any], path: str = "") -> None:
        with db() as conn:
            conn.execute(
                """INSERT INTO workspace_artifacts(project_id, turn_id, revision_id, kind, path, meta_json, created_at)
                   SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS(SELECT 1 FROM workspaces WHERE id=?)""",
                (project_id, turn_id, revision_id, kind, path, json_dumps(meta), now_iso(), project_id),
            )

    manifest = _load_manifest(project_id, revision_id)
    with db() as conn:
        row = conn.execute("SELECT category_id FROM workspaces WHERE id=?", (project_id,)).fetchone()
    vibe = row and row[0] == categories.VIBE
    state = manifest.get("composition") or _composition_state(root, manifest, _saved_spec(root, manifest))
    if state["specError"]:
        record("spec_error", {"message": state["specError"]})
        if turn_id:
            append_turn_event(turn_id, "workspace.spec_error", {"message": state["specError"]})
    try:
        lint = hyperframes_worker.lint(preview)
    except Exception as exc:
        lint = {"ok": False, "stderr": str(exc)}
    record("lint", lint)
    if turn_id:
        append_turn_event(turn_id, "workspace.lint", {"message": "HyperFrames lint 完成", "ok": bool(lint.get("ok"))})
    report = {}
    if vibe and state["durationSeconds"] and not manifest.get("sampleDraft") and (
        not state["specError"] or refresh
    ):
        report = _vibe_check(project_id, revision_id, manifest, refresh=refresh)
        if turn_id:
            issue = vibe_review.reason(report["checks"])
            append_turn_event(turn_id, "workspace.vibe_check", {
                "message": issue or f"分镜检查 · {len(report['checks'])} 处可复查",
            })
    try:
        snap_dir.mkdir(parents=True, exist_ok=True)
        # Sample inside the timeline, avoiding the blank first and last fade frames.
        duration = manifest.get("sampleSeconds") or state["durationSeconds"] or 0
        samples = [round(duration * (i + 0.5) / 4, 3) for i in range(4)] if duration > 0 else None
        samples = report.get("points") or samples
        if vibe:
            snap_dir = snap_dir / uuid.uuid4().hex[:12]
            snap_dir.mkdir(parents=True)
        result = hyperframes_worker.snapshot(preview, snap_dir, at=samples, frames=4)
        images = sorted(snap_dir.glob("*.png"),key=lambda p: re.sub(r"\d+", lambda m: m[0].zfill(12), p.name))
        if not result.get("ok") or not images:
            raise RuntimeError((result.get("stderr") or result.get("stdout") or "未生成关键帧")[-700:])
        for i, image in enumerate(images):
            meta = {"name": image.name}
            if samples and len(images) == len(samples):
                meta["time"] = samples[i]
            record("keyframe", meta, str(image))
        if turn_id:
            append_turn_event(turn_id, "workspace.keyframes", {"message": "已生成关键帧"})
    except Exception as exc:
        if not root.exists():
            return
        record("snapshot_error", {"message": str(exc)})
        if turn_id:
            append_turn_event(turn_id, "workspace.snapshot_failed", {"message": f"关键帧失败 · {exc}"})


def create_approval(turn_id: str, project_id: str, method: str, request_id: Any, payload: dict[str, Any]) -> str:
    approval_id = uuid.uuid4().hex
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            INSERT INTO workspace_approvals(
              id, turn_id, project_id, method, request_id, payload_json, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
            """,
            (approval_id, turn_id, project_id, method, str(request_id), json_dumps(payload or {}), stamp),
        )
    append_turn_event(
        turn_id,
        "agent.approval_request",
        {"approvalId": approval_id, "method": method, "message": "等待用户审批", "payload": payload},
    )
    return approval_id


def resolve_approval(approval_id: str, decision: str, project_id: str | None = None, response: dict[str,Any] | None = None) -> dict[str, Any]:
    from . import workspace_agent, workspace_chat

    if decision not in {"accept", "acceptForSession", "decline", "cancel"}:
        raise ValueError("无效的审批选项")
    with db() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM workspace_approvals WHERE id=?", (approval_id,)).fetchone()
        if not row or (project_id and row["project_id"] != project_id):
            raise KeyError(approval_id)
        row = dict(row)
        if row["status"] != "pending":
            return {
                "id": row["id"],
                "status": row["status"],
                "decision": row.get("decision"),
            }
        reply = workspace_chat.prompt_reply(row, decision, response or {})
        stamp = now_iso()
        conn.execute(
            "UPDATE workspace_approvals SET status='resolved', decision=?, resolved_at=? WHERE id=?",
            (decision, stamp, approval_id),
        )
    event = {"approvalId": approval_id, "decision": decision, "message": f"已处理请求 · {decision}"}
    if row["method"] == "item/tool/requestUserInput" and decision == "accept" and reply:
        prompts = json_loads(row["payload_json"], {}).get("questions", [])
        event["answer"] = " · ".join(
            str(q.get("question") or "") + " " + "、".join(reply["answers"][q["id"]]["answers"])
            for q in prompts if not q.get("isSecret")
        )
    append_turn_event(
        row["turn_id"],
        "agent.approval_resolved",
        event,
    )
    workspace_agent.resolve_pending_approval(approval_id, decision, reply)
    return {"id": approval_id, "status": "resolved", "decision": decision}


# ---------------------------------------------------------------------------
# Renders
# ---------------------------------------------------------------------------


def _render_dict(row: dict[str, Any]) -> dict[str, Any]:
    project_id = row["project_id"]
    return {
        "id": row["id"],
        "projectId": project_id,
        "revisionId": row["revision_id"],
        "kind": row["kind"],
        "status": row["status"],
        "stage": row["stage"],
        "progress": row["progress"],
        "message": row["message"],
        "error": row.get("error"),
        "videoUrl": f"/api/workspaces/{project_id}/renders/{row['id']}/video" if row.get("output_path") else None,
        "coverUrl": f"/api/workspaces/{project_id}/renders/{row['id']}/cover" if row.get("cover_path") else None,
        "durationSeconds": row.get("duration_seconds"),
        "width": row.get("width"),
        "height": row.get("height"),
        "fps": row.get("fps"),
        "filesize": row.get("filesize"),
        "sha256": row.get("sha256") or "",
        "createdAt": row["created_at"],
        "finishedAt": row.get("finished_at"),
    }


def _update_render(render_id: str, **fields: Any) -> None:
    if not fields:
        return
    fields["updated_at"] = now_iso()
    assignments = ", ".join(f"{key}=?" for key in fields)
    with db() as conn:
        conn.execute(
            f"UPDATE workspace_renders SET {assignments} WHERE id=? AND status IN ('queued','running')",
            (*fields.values(), render_id),
        )


def get_render(project_id: str, render_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM workspace_renders WHERE id=? AND project_id=?", (render_id, project_id)
        ).fetchone()
    return dict(row) if row else None


def latest_render(project_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM workspace_renders WHERE project_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1",
            (project_id,),
        ).fetchone()
    return dict(row) if row else None


def _record_vibe_check(render: dict, output: Path, probe: dict) -> None:
    """Run after the MP4 is available. An advisory check cannot invalidate a render."""
    from .workspace_chat import signal_project
    try:
        report = inspect_vibe_video(output, probe)
    except (MediaError, OSError, subprocess.SubprocessError, ValueError):
        report = {"error": "视听检查未完成"}
    with db() as conn:
        conn.execute(
            """INSERT INTO workspace_artifacts(project_id, revision_id, kind, path, meta_json, created_at)
               SELECT project_id, revision_id, 'av_check', '', ?, ? FROM workspace_renders
               WHERE id=? AND status='succeeded'""",
            (json_dumps({"renderId": render["id"], **report}), now_iso(), render["id"]),
        )
    signal_project(render["project_id"])


def _watch_render(project_id: str, render_id: str, sidecar_job_id: str, expected: dict, category_id: str) -> None:
    failures = 0
    while True:
        time.sleep(0.6)
        record = get_render(project_id, render_id)
        if not record or record["status"] not in {"queued", "running"}:
            return
        try:
            job = hyperframes_worker.render_job(sidecar_job_id)
            failures = 0
        except Exception as exc:
            failures += 1
            if failures >= 8:
                _update_render(render_id, status="failed", stage="interrupted", progress=1,
                               message="与渲染进程失去连接", error=str(exc)[:500], finished_at=now_iso())
                return
            continue
        status = job.get("status")
        progress = float(job.get("progress") or 0)
        stage = str(job.get("stage") or "rendering")
        message = str(job.get("message") or "")
        if status in {"running", "queued"}:
            _update_render(
                render_id,
                status="running",
                stage=stage,
                progress=progress,
                message=message[:500],
            )
            continue
        if status == "succeeded":
            root = project_dir(project_id)
            output = Path(job.get("output") or "")
            if not output.is_file():
                _update_render(render_id, status="failed", stage="failed", progress=1, message="渲染文件缺失", error="渲染文件缺失", finished_at=now_iso())
                return
            try:
                probe = probe_video(output)
                try:
                    video_specs.validate(expected, probe, output=True, auto_min=categories.auto_min_seconds(category_id))
                except ValueError as exc:
                    _update_render(render_id, status="failed", stage="spec_error", progress=1,
                                   message="成片规格校验失败", error=f"成片规格不符，{exc}",
                                   finished_at=now_iso())
                    return
                digest = _sha256_file(output)
                cover = root / "renders" / f"{render_id}.jpg"
                try:
                    make_cover(output, cover, width=1280)
                except MediaError:
                    cover = Path("")
                _update_render(
                    render_id,
                    status="succeeded",
                    stage="done",
                    progress=1,
                    message="HyperFrames 渲染完成",
                    output_path=str(output),
                    cover_path=str(cover) if cover.is_file() else None,
                    duration_seconds=probe.get("duration"),
                    width=probe.get("width"),
                    height=probe.get("height"),
                    fps=probe.get("fps"),
                    filesize=output.stat().st_size,
                    sha256=digest,
                    finished_at=now_iso(),
                )
                with db() as conn:
                    conn.execute(
                        "INSERT INTO workspace_artifacts(project_id, revision_id, kind, path, meta_json, created_at) VALUES (?, ?, 'render', ?, ?, ?)",
                        (project_id, record["revision_id"], str(output), json_dumps({"renderId": render_id}), now_iso()),
                    )
            except Exception as exc:
                _update_render(render_id, status="failed", stage="failed", progress=1, message="登记成片失败", error=str(exc)[:1000], finished_at=now_iso())
                return
            if category_id == categories.VIBE and record["kind"] == "final":
                _record_vibe_check(record, output, probe)
            return
        _update_render(
            render_id,
            status="failed",
            stage=str(job.get("stage") or "failed"),
            progress=1,
            message=str(job.get("message") or "渲染失败")[:500],
            error=str(job.get("error") or "渲染失败")[:1500],
            finished_at=now_iso(),
        )
        return


@_editable
def start_workspace_render(
    project_id: str,
    *,
    kind: str = "final",
    quality: str = "looks",
    variables: dict[str, Any] | None = None,
    fps: int | None = None,
    resolution: str | None = None,
) -> dict[str, Any]:
    workspace = get_workspace(project_id)
    if not workspace:
        raise KeyError(project_id)
    if workspace["running"]:
        raise ValueError("请等待本轮完成后再渲染")
    if workspace["sampleSeconds"]:
        raise ValueError("请先确认样片并完成整片，再渲染")
    if _has_active_render(project_id):
        raise ValueError("当前项目已有渲染任务正在运行")
    revision_id = workspace["currentRevision"]
    if not revision_id:
        raise ValueError("项目还没有快照版本")
    if workspace["specError"]:
        raise ValueError(workspace["specError"] + "。请先让 Agent 调整工程或修改视频规格")
    if workspace["durationPending"]:
        raise ValueError("智能时长尚未确定，请先让 Agent 按创作目标完成视频")
    if workspace["categoryId"] == categories.VIBE:
        _require_complete(workspace)
    # Freeze this revision's resolved duration, even if the user starts a later turn
    # or restores a different version while the render is running.
    expected = {**workspace["videoSpec"], "durationSeconds": workspace["durationSeconds"]}
    auto_min = categories.auto_min_seconds(workspace["categoryId"])
    if fps is not None and fps != expected["fps"]:
        raise ValueError("渲染帧率与项目不符，请在视频规格中修改")
    fps = expected["fps"]
    if resolution:
        short = min(expected["width"], expected["height"])
        requested = "2160p" if resolution.lower() == "4k" else resolution.lower()
        if requested != f"{short}p":
            raise ValueError("渲染分辨率与项目不符，请在视频规格中修改")
        # The project's pixel dimensions already include the selected resolution.
        resolution = None
    root = project_dir(project_id)
    preview = root / "preview" / revision_id
    manifest = _load_manifest(project_id, revision_id)
    if not preview.is_dir():
        _materialize_preview(root, manifest, preview)
    try:
        for source in (root / "workspace", preview):
            actual = video_specs.composition(source / "index.html", legacy="videoSpec" not in manifest)
            video_specs.validate(expected, actual, auto_min=auto_min)
    except ValueError as exc:
        raise ValueError(f"待渲染版本的工程规格不符，{exc}") from exc
    merged_variables = _read_json_file(preview / "variables.json", {})
    if not isinstance(merged_variables, dict):
        raise ValueError("变量文件格式不正确")
    if variables and {**merged_variables, **variables} != merged_variables:
        raise ValueError("请先保存变量到新版本，再开始渲染")
    if kind not in {"draft", "final"}:
        raise ValueError("未知渲染类型")
    render_id = uuid.uuid4().hex[:16]
    output = root / "renders" / f"{render_id}-{revision_id}-{kind}.mp4"
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            INSERT INTO workspace_renders(
              id, project_id, revision_id, kind, status, stage, progress, message, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'queued', 'queued', 0, '等待渲染', ?, ?)
            """,
            (render_id, project_id, revision_id, kind, stamp, stamp),
        )
    try:
        job = hyperframes_worker.start_render(
            preview,
            output,
            quality=quality if kind == "final" else "draft",
            format="mp4",
            variables=merged_variables,
            fps=fps,
            resolution=resolution,
        )
    except Exception as exc:
        _update_render(render_id, status="failed", stage="failed", progress=1, message="启动渲染失败", error=str(exc)[:1500], finished_at=now_iso())
        raise
    _update_render(
        render_id,
        status="running",
        stage="rendering",
        progress=0.05,
        message="HyperFrames 渲染中",
        sidecar_job_id=str(job.get("id") or ""),
    )
    thread = threading.Thread(
        target=_watch_render,
        args=(project_id, render_id, str(job.get("id") or ""), expected, workspace["categoryId"]),
        name=f"pmh-render-watch-{render_id[:8]}",
        daemon=True,
    )
    thread.start()
    row = get_render(project_id, render_id)
    assert row is not None
    return _render_dict(row)


@_serialized
def cancel_workspace_render(project_id: str) -> dict[str, Any]:
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM workspace_renders WHERE project_id=? AND status IN ('queued','running') ORDER BY created_at DESC LIMIT 1",
            (project_id,),
        ).fetchone()
    if not row:
        raise ValueError("当前没有正在运行的渲染任务")
    sidecar_job_id = row["sidecar_job_id"]
    if sidecar_job_id:
        try:
            hyperframes_worker.cancel_render(sidecar_job_id)
        except Exception:
            pass
    _update_render(
        row["id"],
        status="failed",
        stage="cancelled",
        progress=1,
        message="渲染已取消",
        error="用户取消渲染",
        finished_at=now_iso(),
    )
    return _render_dict(get_render(project_id, row["id"]) or dict(row))


def recover_workspace_turns() -> None:
    with db() as conn:
        rows = conn.execute("SELECT id,project_id FROM workspace_turns WHERE status IN ('running','queued')").fetchall()
        conn.execute("UPDATE workspace_approvals SET status='resolved',decision='decline',resolved_at=? WHERE status='pending'", (now_iso(),))
    for row in rows:
        try:
            if not workspace_dir(row["project_id"]).is_dir():
                raise OSError("未找到工作区")
            finalize_turn(row["id"], status="failed", error="服务重启，本轮已中断")
        except (OSError, ValueError) as exc:
            with db() as conn:
                conn.execute("UPDATE workspace_turns SET status='failed', error=?, finished_at=? WHERE id=?", (str(exc), now_iso(), row["id"]))


def recover_workspace_renders() -> None:
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            UPDATE workspace_renders
            SET status='failed', stage='interrupted', progress=1,
                message='服务重启，渲染任务已中断', error='服务重启，渲染任务已中断',
                updated_at=?, finished_at=?
            WHERE status IN ('queued','running')
            """,
            (stamp, stamp),
        )


# ---------------------------------------------------------------------------
# Credits, submissions, final review
# ---------------------------------------------------------------------------


_review_lock = threading.Lock()


def _credit_entries(value: Any) -> list[dict[str, Any]]:
    if isinstance(value, str):
        return [{"id": part.strip()} for part in re.split(r"[,，\n]+", value) if part.strip()]
    if isinstance(value, dict):
        return [{**(val if isinstance(val, dict) else {"note": val}), "id": str(key)} for key, val in value.items()]
    if isinstance(value, list):
        entries: list[dict[str, Any]] = []
        for item in value:
            if isinstance(item, str) and item.strip():
                entries.append({"id": item.strip()})
            elif isinstance(item, dict) and isinstance(item.get("id"), str) and item["id"].strip():
                entries.append({**item, "id": item["id"].strip()})
        return entries
    return []


def _reference_hashes(project_id: str) -> set[str]:
    reference = project_dir(project_id) / "reference"
    hashes: set[str] = set()
    if not reference.is_dir():
        return hashes
    for path in reference.rglob("*"):
        if path.is_file() and path.suffix.lower() in {".mp4", ".mov", ".m4v", ".webm", ".mkv", ".jpg", ".jpeg", ".png", ".webp"}:
            try:
                hashes.add(_sha256_file(path))
            except OSError:
                continue
    return hashes


def _submission_dirs(project_id: str) -> list[Path]:
    submissions = workspace_dir(project_id) / "submissions"
    if not submissions.is_dir():
        return []
    return [
        child
        for child in sorted(submissions.iterdir())
        if child.is_dir() and not child.is_symlink() and (child / "motion.json").is_file()
    ]


def _validate_credits(project_id: str, credits: dict[str, Any]) -> dict[str, Any]:
    for key in ("motions", "fonts", "sounds", "bgm"):
        raw = credits.get(key, [])
        if not isinstance(raw, (list, dict, str)) or (isinstance(raw, list) and len(_credit_entries(raw)) != len(raw)):
            raise ValueError(f"请检查 credits.json 中的 {key} 署名")
    submission_ids = set()
    for directory in _submission_dirs(project_id):
        meta = _read_json_file(directory / "motion.json", {})
        if isinstance(meta, dict):
            submission_id = str(meta.get("id") or directory.name)
            if submission_id in submission_ids:
                raise ValueError(f"提交动效 ID 重复，请修改后重试 · {submission_id}")
            submission_ids.add(submission_id)
    resolved: dict[str, Any] = {"motions": [], "fonts": [], "sounds": [], "bgm": [], "warnings": []}
    for entry in _credit_entries(credits.get("motions")):
        motion_id = entry["id"]
        motion = get_motion(motion_id, include_adoption=True)
        if motion and motion.get("status") != "adopted":
            raise ValueError(f"候选动效只能参考，不能直接进入成片 · {motion_id}")
        if motion_id in submission_ids and (not motion or motion.get("source") == "workspace"):
            resolved["motions"].append({**entry, "kind": "submission"})
            continue
        if not motion:
            raise ValueError(f"credits.json 引用了不存在的动效 · {motion_id}")
        if not str(motion.get("license") or "").strip():
            raise ValueError(f"动效缺少许可信息 · {motion_id}")
        resolved["motions"].append(
            {
                "id": motion_id,
                "title": motion.get("title") or "",
                "license": motion.get("license") or "",
                "kind": "formal",
            }
        )
    with db() as conn:
        for entry in _credit_entries(credits.get("fonts")):
            row = conn.execute("SELECT id, title, license FROM fonts WHERE id=?", (entry["id"],)).fetchone()
            if not row:
                raise ValueError(f"credits.json 引用了不存在的字体：{entry['id']}")
            if not str(row["license"] or "").strip():
                raise ValueError(f"字体缺少许可信息 · {row['id']}")
            resolved["fonts"].append({"id": row["id"], "title": row["title"], "license": row["license"] or ""})
        for entry in _credit_entries(credits.get("sounds")):
            row = conn.execute("SELECT id, title, license FROM sounds WHERE id=?", (entry["id"],)).fetchone()
            if not row:
                raise ValueError(f"credits.json 引用了不存在的音效：{entry['id']}")
            if not str(row["license"] or "").strip():
                raise ValueError(f"音效缺少许可信息 · {row['id']}")
            resolved["sounds"].append({"id": row["id"], "title": row["title"], "license": row["license"] or ""})
    for entry in _credit_entries(credits.get("bgm")):
        bgm = get_background_music(entry["id"])
        if not bgm:
            raise ValueError(f"credits.json 引用了不存在的背景音乐：{entry['id']}")
        resolved["bgm"].append(
            {
                "id": bgm["id"],
                "title": bgm["title"],
                "origin": bgm.get("origin") or "",
                "libraryStatus": bgm.get("libraryStatus") or "active",
            }
        )
    return resolved


def _promote_submissions(project_id: str, revision_id: str, used: set[str]) -> dict[str, Any]:
    promoted: list[dict[str, str]] = []
    errors: list[dict[str, str]] = []
    library_root = DATA_DIR / "library" / "workspace-motions"
    library_root.mkdir(parents=True, exist_ok=True)
    for directory in _submission_dirs(project_id):
        meta = _read_json_file(directory / "motion.json", {})
        if not isinstance(meta, dict) or str(meta.get("id") or directory.name) not in used:
            continue
        title = str(meta.get("title") or directory.name).strip()[:120]
        slug = re.sub(r"[^a-z0-9]+", "-", str(meta.get("id") or directory.name).lower()).strip("-") or "motion"
        motion_id = str(meta.get("id") or f"workspace:{slug}")
        if not motion_id.startswith("workspace:"):
            motion_id = f"workspace:{slug}"
        if not re.fullmatch(r"workspace:[a-zA-Z0-9_.-]{1,100}",motion_id):
            motion_id = "workspace:" + slug[:100]
        submission_id = uuid.uuid4().hex
        stamp = now_iso()
        try:
            index_file = directory / "index.html"
            if not index_file.is_file() or any(path.is_symlink() for path in directory.rglob("*")):
                raise ValueError("提交动效需要独立的 index.html 和本地资源")
            lint_result = hyperframes_worker.lint(directory)
            if not lint_result.get("ok"):
                reason = lint_result.get("stderr") or lint_result.get("stdout") or ""
                raise RuntimeError(f"提交动效 lint 未通过 · {reason[-300:]}")
            existing = get_motion(motion_id, include_adoption=True)
            if existing and ((existing.get("adoption") or {}).get("projectId") != project_id
                             or (existing.get("adoption") or {}).get("sourceId") != str(meta.get("id") or directory.name)):
                raise ValueError(f"动效 ID 已被使用 · {motion_id}")
            # Copy into a fresh directory so failed imports never destroy a working entry.
            target_dir = library_root / safe_name(motion_id) / submission_id
            shutil.copytree(directory, target_dir)
            derived_from = meta.get("derivedFrom") or meta.get("derived_from") or ""
            summary = str(meta.get("summary") or "")[:2000]
            license_text = str(meta.get("license") or "workspace")[:120]
            with db() as conn:
                conn.execute(
                    """
                    INSERT INTO motions(
                      id, source, upstream_id, title, summary, category, category_label,
                      tags_json, duration_seconds, license, attribution, upstream_revision,
                      status, adopted_at, local_dir, adopted_manifest_json, runtime_status,
                      runtime_mode, runtime_entry, runtime_export, runtime_note,
                      created_at, updated_at
                    ) VALUES (?, 'workspace', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'adopted', ?, ?, ?, 'runnable', 'hyperframes', 'index.html', '', ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                      title=excluded.title, summary=excluded.summary, category=excluded.category,
                      category_label=excluded.category_label, tags_json=excluded.tags_json,
                      duration_seconds=excluded.duration_seconds, license=excluded.license,
                      attribution=excluded.attribution, local_dir=excluded.local_dir,
                      adopted_manifest_json=excluded.adopted_manifest_json,
                      runtime_status='runnable', runtime_mode='hyperframes',
                      runtime_entry='index.html', runtime_note=excluded.runtime_note,
                      status='adopted', adopted_at=excluded.adopted_at, updated_at=excluded.updated_at
                    """,
                    (
                        motion_id,
                        directory.name,
                        title,
                        summary,
                        str(meta.get("category") or "effects"),
                        str(meta.get("categoryLabel") or "工作台创作"),
                        json_dumps(meta.get("tags") if isinstance(meta.get("tags"), list) else []),
                        float(meta.get("durationSeconds") or 0) or None,
                        license_text,
                        str(meta.get("attribution") or "")[:300],
                        str(meta.get("version") or ""),
                        stamp,
                        str(target_dir),
                        json_dumps({"motionId": motion_id, "derivedFrom": derived_from, "submission": True, "projectId": project_id, "revisionId": revision_id, "sourceId": str(meta.get("id") or directory.name)}),
                        "工作台验收转正的 HyperFrames 动效",
                        stamp,
                        stamp,
                    ),
                )
                conn.execute(
                    """
                    INSERT INTO workspace_submissions(
                      id, project_id, revision_id, title, path, status, motion_id, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, 'promoted', ?, ?, ?)
                    """,
                    (submission_id, project_id, revision_id, title, str(directory), motion_id, stamp, stamp),
                )
            promoted.append({"id": motion_id, "title": title, "derivedFrom": str(derived_from or "")})
        except Exception as exc:
            with db() as conn:
                conn.execute(
                    """
                    INSERT INTO workspace_submissions(
                      id, project_id, revision_id, title, path, status, error, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, 'failed', ?, ?, ?)
                    """,
                    (submission_id, project_id, revision_id, title, str(directory), str(exc)[:1000], stamp, stamp),
                )
            errors.append({"title": title, "error": str(exc)[:500]})
    return {"promoted": promoted, "errors": errors, "status": "completed" if not errors else ("partial" if promoted else "failed")}


def _activate_bgm(bgm_ids: list[str], stamp: str) -> list[str]:
    activated: list[str] = []
    with db() as conn:
        for bgm_id in bgm_ids:
            row = conn.execute(
                "SELECT id FROM background_music WHERE id=? AND origin='generated' AND library_status='pending'",
                (bgm_id,),
            ).fetchone()
            if not row:
                continue
            conn.execute(
                "UPDATE background_music SET library_status='active', updated_at=? WHERE id=?",
                (stamp, bgm_id),
            )
            activated.append(bgm_id)
    return activated


def _update_work_video(
    work_id: int,
    source: Path,
    *,
    title: str,
    description: str,
    tags: list[str],
    project_title: str,
    prompt: str,
    script: str,
    motion_ids: list[str],
    project_id: str,
    revision_id: str,
) -> dict[str, Any]:
    from .works import get_work

    key = uuid.uuid4().hex[:12]
    original = WORKS_ORIGINAL_DIR / f"{key}{source.suffix.lower() or '.mp4'}"
    shutil.copy2(source, original)
    probe = probe_video(original)
    proxy = WORKS_PROXY_DIR / f"{key}.mp4"
    cover = WORKS_COVER_DIR / f"{key}.jpg"
    try:
        make_proxy(original, proxy, max_width=1440, crf=22, preset="veryfast")
    except MediaError:
        proxy = original
    try:
        make_cover(original, cover, width=1280)
    except MediaError:
        cover = None
    checksum = _sha256_file(original)
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            UPDATE works SET
              title=?, description=?, tags_json=?, project=?, script=?, prompt=?, project_path=?,
              local_path=?, proxy_path=?, cover_path=?, duration=?, width=?, height=?, fps=?,
              aspect_ratio=?, filesize=?, sha256=?, published_by='agent', updated_at=?
            WHERE id=?
            """,
            (
                title[:160],
                description,
                json_dumps(list(dict.fromkeys(tags))[:40]),
                project_title,
                script,
                prompt,
                str(project_dir(project_id) / "workspace"),
                str(original),
                str(proxy),
                str(cover) if cover else None,
                probe.get("duration"),
                probe.get("width"),
                probe.get("height"),
                probe.get("fps"),
                probe.get("aspect_ratio"),
                probe.get("filesize"),
                checksum,
                stamp,
                work_id,
            ),
        )
        conn.execute(
            "INSERT INTO work_versions(work_id, project_id, revision_id, output_path, sha256, title, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (work_id, project_id, revision_id, str(original), checksum, title[:160], stamp),
        )
        conn.execute("DELETE FROM work_motions WHERE work_id=?", (work_id,))
        for motion_id in dict.fromkeys(motion_ids):
            motion = conn.execute(
                "SELECT id, title, upstream_revision FROM motions WHERE id=?", (motion_id,)
            ).fetchone()
            if motion:
                conn.execute(
                    "INSERT OR IGNORE INTO work_motions(work_id, motion_id, motion_title, motion_version) VALUES (?, ?, ?, ?)",
                    (work_id, motion["id"], motion["title"], motion["upstream_revision"] or ""),
                )
    log_activity("works", "update", actor="user", target_id=str(work_id), message=f"更新作品版本：{title}")
    result = get_work(work_id)
    assert result is not None
    return result


@_editable
def approve_workspace(
    project_id: str,
    *,
    confirmed_by_user: bool,
    title: str = "",
    description: str = "",
    tags: list[str] | None = None,
    render_id: str | None = None,
) -> dict[str, Any]:
    if not confirmed_by_user:
        raise ValueError("只有用户确认满意并同意收录后才能发布作品")
    _require_idle(project_id)
    with _review_lock, transaction():
        workspace = get_workspace(project_id)
        if not workspace:
            raise KeyError(project_id)
        revision_id = workspace["currentRevision"]
        if not revision_id:
            raise ValueError("项目还没有版本")
        with db() as conn:
            if render_id:
                render_row = conn.execute(
                    "SELECT * FROM workspace_renders WHERE id=? AND project_id=?", (render_id, project_id)
                ).fetchone()
            else:
                render_row = conn.execute(
                    """
                    SELECT * FROM workspace_renders
                    WHERE project_id=? AND status='succeeded' AND revision_id=? AND kind='final'
                    ORDER BY created_at DESC, rowid DESC LIMIT 1
                    """,
                    (project_id, revision_id),
                ).fetchone()
        if not render_row:
            raise ValueError("当前版本还没有成功渲染的成片，请先渲染")
        render = dict(render_row)
        if render["status"] != "succeeded" or render["kind"] != "final":
            raise ValueError("请先成功渲染正式成片")
        if render["revision_id"] != revision_id:
            raise ValueError("成片不是最新版本，请重新渲染")
        source = Path(render.get("output_path") or "")
        if not source.is_file():
            raise ValueError("成片文件不存在")
        actual_hash = _sha256_file(source)
        if not render.get("sha256") or render["sha256"] != actual_hash:
            raise ValueError("成片哈希与渲染记录不一致")
        manifest = compute_manifest(project_dir(project_id))
        current = current_revision(project_id)
        if not current or manifest["hash"] != current["contentHash"]:
            raise ValueError("工作区有未快照的改动，请先完成当前回合或重新保存版本")
        workspace_hashes = {key: entry["sha256"] for key, entry in manifest["files"].items()}
        reference_hashes = _reference_hashes(project_id)
        copied = [path for path, digest in workspace_hashes.items() if digest in reference_hashes]
        if copied:
            raise ValueError(f"检测到直接复用参考视频文件：{', '.join(copied[:5])}")
        credits = _read_json_file(workspace_dir(project_id) / "credits.json", None)
        if not isinstance(credits, dict):
            raise ValueError("请先修复 credits.json，确认素材署名")
        review = workspace.get("review") or {}
        if review.get("renderId") == render["id"] and review.get("workId") and review.get("status") == "approved":
            from .works import get_work
            previous = get_work(review["workId"])
            if previous:
                return {"review": review, "work": previous, "workspace": workspace, "updatedExistingWork": True}
        if workspace["specError"]:
            raise ValueError(workspace["specError"])
        if workspace["categoryId"] == categories.VIBE:
            if workspace["sampleSeconds"] or workspace["production"]["reason"]:
                raise ValueError(workspace["production"]["reason"] or "请先完成整片")
        resolved_credits = _validate_credits(project_id, credits)
        clean_title = (title or "").strip() or workspace["title"]
        clean_tags = list(dict.fromkeys([*(tags or []), "动效工作台", "HyperFrames"]))
        promotion_status: dict[str, Any] = {}
        motion_ids = [entry["id"] for entry in resolved_credits["motions"] if entry.get("kind") == "formal"]
        script_payload = json.dumps(
            {
                "notes": [
                    path.name
                    for path in sorted((workspace_dir(project_id) / "notes").glob("*"))
                    if path.is_file()
                ]
            },
            ensure_ascii=False,
        )
        existing_work_id = workspace.get("workId")
        if existing_work_id:
            work = _update_work_video(
                int(existing_work_id),
                source,
                title=clean_title,
                description=description.strip() or workspace.get("prompt") or "",
                tags=clean_tags,
                project_title=workspace["title"],
                prompt=workspace.get("prompt") or "",
                script=script_payload,
                motion_ids=motion_ids,
                project_id=project_id,
                revision_id=revision_id,
            )
            reused = True
        else:
            work = publish_work(
                source,
                title=clean_title,
                published_by="agent",
                description=description.strip() or workspace.get("prompt") or "",
                tags=clean_tags,
                project=workspace["title"],
                tools=["HyperFrames", "Personal Motion Hub"],
                script=script_payload,
                prompt=workspace.get("prompt") or "",
                project_path=str(project_dir(project_id) / "workspace"),
                motion_ids=motion_ids,
            )
            reused = False
            with db() as conn:
                conn.execute(
                    "INSERT INTO workspace_works(project_id, work_id, updated_at) VALUES (?, ?, ?) ON CONFLICT(project_id) DO UPDATE SET work_id=excluded.work_id, updated_at=excluded.updated_at",
                    (project_id, work["id"], now_iso()),
                )
                conn.execute(
                    "INSERT INTO work_versions(work_id, project_id, revision_id, output_path, sha256, title, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (work["id"], project_id, revision_id, work["localPath"], work["sha256"], clean_title[:160], now_iso()),
                )
        used = {e["id"] for e in resolved_credits["motions"] if e["kind"] == "submission"}
        promotion_status["submissions"] = _promote_submissions(project_id, revision_id, used)
        if promotion_status["submissions"]["promoted"]:
            with db() as conn:
                for item in promotion_status["submissions"]["promoted"]:
                    conn.execute(
                        "INSERT OR IGNORE INTO work_motions(work_id, motion_id, motion_title, motion_version) VALUES (?, ?, ?, ?)",
                        (work["id"], item["id"], item["title"], revision_id),
                    )
            from .works import get_work
            work = get_work(work["id"]) or work
        bgm_ids = [entry["id"] for entry in resolved_credits["bgm"]]
        activated = _activate_bgm(bgm_ids, now_iso())
        if activated:
            promotion_status["music"] = {"status": "activated", "ids": activated}
        review_id = uuid.uuid4().hex
        approved_at = now_iso()
        with db() as conn:
            conn.execute(
                """
                INSERT INTO workspace_reviews(
                  id, project_id, render_id, revision_id, render_hash, status,
                  confirmed_by_user, work_id, credits_json, promotion_status_json,
                  created_at, approved_at
                ) VALUES (?, ?, ?, ?, ?, 'approved', 1, ?, ?, ?, ?, ?)
                """,
                (
                    review_id,
                    project_id,
                    render["id"],
                    revision_id,
                    actual_hash,
                    work["id"],
                    json_dumps(resolved_credits),
                    json_dumps(promotion_status),
                    approved_at,
                    approved_at,
                ),
            )
            conn.execute("UPDATE workspaces SET updated_at=? WHERE id=?", (approved_at, project_id))
        log_activity(
            "workspace",
            "approve",
            actor="user",
            target_id=project_id,
            message=f"用户确认并收录作品：{clean_title}",
            meta={"workId": work["id"], "revisionId": revision_id, "renderHash": actual_hash},
        )
        return {
            "review": {
                "id": review_id,
                "renderId": render["id"],
                "revisionId": revision_id,
                "renderHash": actual_hash,
                "status": "approved",
                "confirmedByUser": True,
                "workId": work["id"],
                "credits": resolved_credits,
                "promotionStatus": promotion_status,
                "approvedAt": approved_at,
            },
            "work": work,
            "workspace": get_workspace(project_id),
            "updatedExistingWork": reused,
        }


def recover_workspace_reviews() -> dict[str, int]:
    stamp = now_iso()
    with db() as conn:
        cursor = conn.execute(
            """
            UPDATE workspace_reviews
            SET status='failed', promotion_status_json=?
            WHERE status='publishing' AND work_id IS NULL
            """,
            (json_dumps({"error": "发布事务中断，请重新确认收录"}),),
        )
        count = cursor.rowcount or 0
    return {"failed": count, "at": stamp}


# ---------------------------------------------------------------------------
# Skill installation and old project conversion
# ---------------------------------------------------------------------------


def _skill_targets() -> tuple[Path, Path]:
    return (
        Path.home() / f".{codex_cli_name()}" / "skills" / "personal-motion-hub",
        Path.home() / ".agents" / "skills" / "personal-motion-hub",
    )


def skill_install_status() -> dict[str, Any]:
    source = ROOT / "skills" / "personal-motion-hub" / "SKILL.md"
    return {
        "source": str(source),
        "sourceExists": source.is_file(),
        "targets": [
            {"path": str(target), "installed": (target / "SKILL.md").is_file(),
             "current": source.is_file() and (target / "SKILL.md").is_file()
             and source.read_bytes() == (target / "SKILL.md").read_bytes()}
            for target in _skill_targets()
        ],
    }


def install_skill() -> dict[str, Any]:
    source_dir = ROOT / "skills" / "personal-motion-hub"
    if not (source_dir / "SKILL.md").is_file():
        raise RuntimeError("缺少 personal-motion-hub skill 文件")
    installed: list[str] = []
    for target in _skill_targets():
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.resolve() != source_dir.resolve():
            if target.is_symlink():
                raise ValueError(f"目标指向其他技能目录，请先检查 · {target}")
            shutil.copytree(source_dir, target, dirs_exist_ok=True)
        installed.append(str(target))
    log_activity("settings", "skill", message="安装 personal-motion-hub skill 到本地 Agent 技能目录")
    return {"installed": installed, **skill_install_status()}


def _old_plan_html(title: str, plan: dict[str, Any]) -> str:
    palette = plan.get("palette") or {}
    bg = palette.get("bg") or "#0b0c10"
    ink = palette.get("ink") or "#f6f5f2"
    accent = palette.get("accent") or "#ff7b52"
    scenes = plan.get("scenes") or []
    width = int(plan.get("width") or 1920)
    height = int(plan.get("height") or 1080)
    duration = float(plan.get("durationSeconds") or 10)
    blocks = []
    animations = []
    for index, scene in enumerate(scenes):
        start = float(scene.get("startMs") or 0) / 1000
        scene_duration = max(0.5, float(scene.get("durationMs") or 2000) / 1000)
        headline = html.escape(str(scene.get("headline") or ""))
        body = html.escape(str(scene.get("body") or ""))
        eyebrow = html.escape(str(scene.get("eyebrow") or f"{index + 1:02d}"))
        blocks.append(
            f'<section id="scene-{index + 1}" class="clip scene" data-start="{start:.3f}" data-duration="{scene_duration:.3f}" data-track-index="{index}">'
            f'<span class="eyebrow">{eyebrow}</span>'
            f'<h1>{headline}</h1>'
            f'<p>{body}</p></section>'
        )
        animations.append(
            f'tl.fromTo("#scene-{index + 1}", {{ opacity: 0, y: 48 }}, {{ opacity: 1, y: 0, duration: 0.55, ease: "power3.out" }}, {start:.3f});'
        )
        if index < len(scenes) - 1:
            animations.append(
                f'tl.to("#scene-{index + 1}", {{ opacity: 0, duration: 0.25, ease: "power2.in" }}, {max(start + 0.3, start + scene_duration - 0.25):.3f});'
            )
    return f"""<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={width}, height={height}" />
    <script src="vendor/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ width: {width}px; height: {height}px; overflow: hidden; background: {bg}; color: {ink}; font-family: "PingFang SC", "Hiragino Sans GB", sans-serif; }}
      #root {{ position: relative; width: 100%; height: 100%; overflow: hidden; background: {bg}; }}
      .scene {{ position: absolute; inset: 0; padding: 12% 8%; display: flex; flex-direction: column; justify-content: center; gap: 28px; opacity: 0; }}
      .eyebrow {{ color: {accent}; font-size: {int(min(width, height) * 0.022)}px; font-weight: 700; letter-spacing: 0.08em; }}
      h1 {{ font-size: {int(min(width, height) * 0.08)}px; line-height: 1.12; font-weight: 800; max-width: 86%; }}
      p {{ font-size: {int(min(width, height) * 0.028)}px; line-height: 1.6; max-width: 80%; opacity: 0.82; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{duration}" data-width="{width}" data-height="{height}" data-fps="{int(plan.get('fps') or 30)}">
      {''.join(blocks)}
    </div>
    <script>
      const tl = gsap.timeline({{ paused: true }});
      {''.join(animations)}
      tl.set("#root", {{ opacity: 1 }}, {duration});
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
"""


def convert_old_studio_project(old_project_id: str) -> dict[str, Any]:
    from . import studio as studio_service

    old = studio_service.get_project(old_project_id)
    if not old:
        raise KeyError(old_project_id)
    plan = old.get("plan") or {}
    workspace = create_workspace(
        {
            "title": old.get("title") or "旧项目转换",
            "prompt": old.get("prompt") or "",
            "permission": "auto",
            "width": int(plan.get("width") or 1920),
            "height": int(plan.get("height") or 1080),
            "fps": int(plan.get("fps") or 30),
            "durationSeconds": float(plan.get("durationSeconds") or 10),
        }
    )
    project_id = workspace["id"]
    directory = project_dir(project_id)
    (directory / "workspace" / "index.html").write_text(
        _old_plan_html(old.get("title") or "旧项目转换", plan), encoding="utf-8"
    )
    motions = []
    for item in plan.get("motions") or []:
        motion = get_motion(item["id"]) if item.get("id") else None
        if motion and motion["status"] == "adopted":
            motions.append(motion["id"])
    credits = {"motions": list(dict.fromkeys(motions))}
    for key, field in (("font", "fonts"), ("sound", "sounds"), ("bgm", "bgm")):
        asset_id = (plan.get(key) or {}).get("id") or old.get(f"{key}Id")
        credits[field] = [asset_id] if asset_id else []
    for key in ("script", "storyboard"):
        if plan.get(key):
            (directory / "workspace" / "notes" / f"{key}.json").write_text(
                json.dumps(plan[key], ensure_ascii=False, indent=2), encoding="utf-8"
            )
    (directory / "workspace" / "credits.json").write_text(
        json.dumps(credits, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    notes = directory / "workspace" / "notes" / "converted.md"
    notes.write_text(
        f"# {old.get('title')}\n\n{old.get('prompt') or ''}\n\n来自归档项目 {old_project_id}。\n",
        encoding="utf-8",
    )
    if plan.get("referenceStyleSummary"):
        (directory / "reference" / "analysis.json").write_text(
            json.dumps({"visualStyle": plan["referenceStyleSummary"]}, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        (directory / "reference" / "analysis.md").write_text(
            f"# 参考风格摘要\n\n{plan['referenceStyleSummary']}\n", encoding="utf-8"
        )
    create_snapshot(project_id, reason="convert", force=True)
    log_activity("workspace", "convert", target_id=project_id, message=f"从旧项目转换：{old.get('title')}")
    result = get_workspace(project_id)
    assert result is not None
    return result
