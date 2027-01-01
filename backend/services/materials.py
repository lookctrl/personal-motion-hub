from __future__ import annotations

import json
import os
import re
import shutil
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from ..config import (
    BGM_AUDIO_DIR,
    COLLECTED_DIR,
    JXD_DIR,
    REMOCN_THUMB_DIR,
    ROOT,
    SHOTCRAFT_MEDIA_DIR,
    SHOTCRAFT_POSTER_DIR,
)
from ..db import db, json_loads, now_iso
from .background_music import WORKSPACE_MUSIC_RULE
from .music_analysis import analysis_status, summarize_analysis


MEDIA_MOUNTS: tuple[tuple[str, Path], ...] = (
    ("/media/upstream/jxd/", JXD_DIR),
    ("/media/upstream/remocn/thumbs/", REMOCN_THUMB_DIR),
    ("/media/upstream/shotcraft/media/", SHOTCRAFT_MEDIA_DIR),
    ("/media/upstream/shotcraft/posters/", SHOTCRAFT_POSTER_DIR),
    ("/media/bgm/audio/", BGM_AUDIO_DIR),
    ("/media/collected/", COLLECTED_DIR),
)


def safe_name(value: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "__", str(value or "")).strip("_")
    return cleaned[:120] or "item"


def media_url_to_path(url: str | None) -> Path | None:
    if not url:
        return None
    for prefix, root in MEDIA_MOUNTS:
        if url.startswith(prefix):
            candidate = (root / url[len(prefix):]).resolve()
            if candidate.is_file() and candidate.is_relative_to(root.resolve()):
                return candidate
    return None


def link_or_copy(source: Path, destination: Path) -> bool:
    if not source.is_file():
        return False
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists():
        try:
            if destination.stat().st_ino == source.stat().st_ino:
                return True
        except OSError:
            pass
        destination.unlink(missing_ok=True)
    try:
        os.link(source, destination)
    except OSError:
        shutil.copy2(source, destination)
    return True


def link_tree(source: Path, destination: Path, *, max_files: int = 400) -> int:
    if not source.is_dir():
        return 0
    count = 0
    for path in sorted(source.rglob("*")):
        if count >= max_files:
            break
        if not path.is_file() or path.is_symlink():
            continue
        relative = path.relative_to(source)
        if any(part in {"node_modules", ".git", "__pycache__"} for part in relative.parts):
            continue
        if link_or_copy(path, destination / relative):
            count += 1
    return count


def _motion_row(row: dict[str, Any]) -> dict[str, Any]:
    params = json_loads(row.get("params_json"), {}) or {}
    files = json_loads(row.get("files_json"), []) or []
    return {
        "id": row["id"],
        "title": row.get("title") or "",
        "summary": row.get("summary") or "",
        "looksLike": row.get("looks_like") or "",
        "useFor": row.get("use_for") or "",
        "avoidFor": row.get("avoid_for") or "",
        "intention": row.get("intention") or "",
        "category": row.get("category") or "",
        "categoryLabel": row.get("category_label") or "",
        "tags": json_loads(row.get("tags_json"), []) or [],
        "durationSeconds": row.get("duration_seconds"),
        "license": row.get("license") or "",
        "licenseUrl": row.get("license_url") or "",
        "attribution": row.get("attribution") or "",
        "source": row.get("source") or "",
        "sourceUrl": row.get("source_url") or "",
        "upstreamRevision": row.get("upstream_revision") or "",
        "status": row.get("status") or "candidate",
        "referenceOnly": row.get("status") != "adopted",
        "runtimeStatus": row.get("runtime_status") or "unverified",
        "runtimeMode": row.get("runtime_mode") or "recipe",
        "runtimeEntry": row.get("runtime_entry") or "",
        "runtimeExport": row.get("runtime_export") or "",
        "runtimeNote": row.get("runtime_note") or "",
        "smokeRenderedAt": row.get("smoke_rendered_at"),
        "previewUrl": row.get("preview_url"),
        "posterUrl": row.get("poster_url"),
        "prompt": row.get("prompt") or "",
        "instructions": row.get("instructions") or "",
        "params": params,
        "files": files,
        "localDir": row.get("local_dir") or "",
    }


def _style_row(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "title": row.get("title_zh") or row.get("title") or row["id"],
        "group": row.get("group_key") or "atlas",
        "category": row.get("category") or "",
        "summary": row.get("summary") or "",
        "prompt": row.get("prompt") or "",
        "palette": json_loads(row.get("palette_json"), {}) or {},
        "tokens": json_loads(row.get("tokens_json"), {}) or {},
        "license": row.get("license") or "",
        "licenseUrl": row.get("license_url") or "",
        "attribution": row.get("attribution") or "",
        "posterUrl": row.get("poster_url"),
    }


def _font_row(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "family": row.get("family") or "",
        "title": row.get("title") or row.get("family") or row["id"],
        "category": row.get("category") or "",
        "description": row.get("description_zh") or row.get("description") or "",
        "version": row.get("version") or "",
        "call": json_loads(row.get("call_json"), {}) or {},
        "mediaUrl": row.get("media_url") or "",
        "bundled": bool(row.get("media_url")),
        "license": row.get("license") or "",
        "licenseUrl": row.get("license_url") or "",
        "attribution": row.get("attribution") or "",
    }


def _sound_row(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "title": row.get("title_zh") or row.get("title") or row["id"],
        "titleEn": row.get("title") or "",
        "category": row.get("category") or "",
        "categoryLabel": row.get("category_label") or "",
        "durationSeconds": row.get("duration_seconds"),
        "local": bool(row.get("local")),
        "fileUrl": row.get("file_url") or "",
        "previewUrl": row.get("preview_url") or "",
        "pageUrl": row.get("page_url") or "",
        "author": row.get("author") or "",
        "credit": row.get("credit") or "",
        "license": row.get("license") or "",
        "licenseUrl": row.get("license_url") or "",
        "sha256": row.get("sha256") or "",
    }


def _bgm_row(row: dict[str, Any]) -> dict[str, Any]:
    raw_analysis = json_loads(row.get("analysis_json"), {}) or {}
    status = analysis_status(raw_analysis, row.get("sha256") or "")
    analysis_file = (
        f"bgm/{safe_name(row['id'])}.analysis.json" if status == "ready" else None
    )
    return {
        "id": row["id"],
        "title": row["title"],
        "artist": row.get("artist") or "",
        "origin": row.get("origin") or "upload",
        "durationSeconds": row.get("duration_seconds"),
        "mimeType": row.get("mime_type") or "",
        "libraryStatus": row.get("library_status") or "active",
        "canUseInProject": True,
        "tags": json_loads(row.get("tags_json"), []) or [],
        "notes": row.get("notes") or "",
        "sha256": row.get("sha256") or "",
        "localPath": row.get("local_path") or "",
        "analysisStatus": status,
        "analysisUpdatedAt": row.get("analysis_updated_at") if raw_analysis else None,
        "analysisAnalyzerVersion": row.get("analysis_analyzer_version") if raw_analysis else None,
        "analysisSummary": summarize_analysis(raw_analysis) if raw_analysis else None,
        "analysisFile": analysis_file,
    }


def _reference_row(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "title": row.get("title") or "",
        "platform": row.get("platform_label") or row.get("platform") or "",
        "sourceUrl": row.get("source_url") or "",
        "duration": row.get("duration"),
        "width": row.get("width"),
        "height": row.get("height"),
        "fps": row.get("fps"),
        "tags": json_loads(row.get("tags_json"), []) or [],
        "notes": row.get("notes") or "",
        "analysis": json_loads(row.get("analysis_json"), {}) or {},
        "analyzedAt": row.get("analyzed_at"),
    }


def build_catalog() -> dict[str, Any]:
    with db() as conn:
        motions = [dict(r) for r in conn.execute("SELECT * FROM motions ORDER BY status='adopted' DESC, title").fetchall()]
        styles = [dict(r) for r in conn.execute("SELECT * FROM styles ORDER BY group_key, title").fetchall()]
        fonts = [dict(r) for r in conn.execute("SELECT * FROM fonts ORDER BY title").fetchall()]
        sounds = [dict(r) for r in conn.execute("SELECT * FROM sounds ORDER BY local DESC, title").fetchall()]
        bgms = [dict(r) for r in conn.execute("SELECT * FROM background_music ORDER BY title").fetchall()]
        references = [dict(r) for r in conn.execute("SELECT * FROM collected_videos ORDER BY id DESC").fetchall()]

    formal = [_motion_row(row) for row in motions if row.get("status") == "adopted"]
    candidates = [_motion_row(row) for row in motions if row.get("status") != "adopted"]
    return {
        "generatedAt": now_iso(),
        "motions": {"formal": formal, "candidate": candidates},
        "styles": [_style_row(row) for row in styles],
        "fonts": [_font_row(row) for row in fonts],
        "sounds": [_sound_row(row) for row in sounds],
        "bgms": [_bgm_row(row) for row in bgms],
        "references": [_reference_row(row) for row in references],
        "counts": {
            "motionsFormal": len(formal),
            "motionsCandidate": len(candidates),
            "styles": len(styles),
            "fonts": len(fonts),
            "sounds": len(sounds),
            "bgms": len(bgms),
            "references": len(references),
        },
    }


README = f"""# Materials

这是平台为本项目生成的只读素材目录，不要修改。需要检索时可直接读 `catalog.json`，或使用平台 CLI/MCP。

目录：
- `motions/formal/<id>/`：正式动效，可直接使用。含 `motion.json`、预览图/片段、`source/`（若有源码）。
- `motions/candidate/<id>/`：候选动效，仅作参考（`referenceOnly: true`），不能把候选片段直接放进成片；可以学习后自己重写，并在 `submissions/` 里记录 `derivedFrom`。
- `fonts/`：字体文件与 `fonts.json`，注意许可。
- `sounds/`：本地音效与 `sounds.json`；在线索引只有元数据。
- `bgm/`、`bgm.json` 与 `bgm/*.analysis.json` 提供项目配乐及已保存的曲目信号分析。{WORKSPACE_MUSIC_RULE}
- `styles.json`：视觉风格、配色与令牌。
- `references/`：优秀视频集参考元数据、关键帧和分析；参考视频只能提炼抽象风格，不能复用画面/音轨/文案。
- `catalog.json`：完整索引与计数。

记录约定：
- 在 `workspace/credits.json` 登记实际使用的素材 ID。动效、字体、音效保留各自的许可信息。
- 用户可调的参数写进 `workspace/variables.json`，并在 HTML 里用 `window.__hyperframes.getVariables()` 读取。
- 新创作或改编的可复用动效放到 `workspace/submissions/<motion_id>/`，包含 `motion.json`、`index.html`、预览与源码。
"""


def _write_motion(target: Path, bucket: str, item: dict[str, Any]) -> None:
    target.mkdir(parents=True, exist_ok=True)
    preview_source = media_url_to_path(item.get("previewUrl"))
    poster_source = media_url_to_path(item.get("posterUrl"))
    preview_name = None
    poster_name = None
    if preview_source:
        preview_name = f"preview{preview_source.suffix or '.webp'}"
        link_or_copy(preview_source, target / preview_name)
    if poster_source:
        poster_name = f"poster{poster_source.suffix or '.webp'}"
        link_or_copy(poster_source, target / poster_name)
    local_dir = item.get("localDir")
    source_files = 0
    if bucket == "formal" and local_dir and Path(local_dir).is_dir():
        source_files = link_tree(Path(local_dir), target / "source")
    entry = {
        **{k: v for k, v in item.items() if k not in {"files", "params"}},
        "params": item.get("params") or {},
        "files": item.get("files") or [],
        "previewFile": preview_name,
        "posterFile": poster_name,
        "sourceFiles": source_files,
        "materializedDir": f"motions/{bucket}/{safe_name(item['id'])}",
    }
    (target / "motion.json").write_text(json.dumps(entry, ensure_ascii=False, indent=2), encoding="utf-8")


def _write_text_if_changed(path: Path, text: str) -> bool:
    if path.is_file():
        try:
            if path.read_text(encoding="utf-8") == text:
                return False
        except OSError:
            pass
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f".{path.name}.tmp")
    try:
        temporary.write_text(text, encoding="utf-8")
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)
    return True


def _write_bgm_materials(materials_dir: Path, *, update_catalog: bool) -> list[dict[str, Any]]:
    with db() as conn:
        rows = [
            dict(row)
            for row in conn.execute(
                "SELECT * FROM background_music ORDER BY title"
            ).fetchall()
        ]
    bgm_dir = materials_dir / "bgm"
    bgm_dir.mkdir(parents=True, exist_ok=True)
    expected: set[str] = set()
    bgm_catalog: list[dict[str, Any]] = []
    for row in rows:
        item = _bgm_row(row)
        source = Path(item["localPath"]) if item.get("localPath") else None
        file_name = None
        if source and source.is_file():
            file_name = f"{safe_name(item['id'])}{source.suffix or '.mp3'}"
            link_or_copy(source, bgm_dir / file_name)
            expected.add(file_name)
        item["file"] = file_name
        raw_analysis = json_loads(row.get("analysis_json"), {}) or {}
        if item["analysisStatus"] == "ready":
            analysis_name = f"{safe_name(item['id'])}.analysis.json"
            _write_text_if_changed(
                bgm_dir / analysis_name,
                json.dumps(raw_analysis, ensure_ascii=False, indent=2),
            )
            item["analysisFile"] = f"bgm/{analysis_name}"
            expected.add(analysis_name)
        else:
            item["analysisFile"] = None
        bgm_catalog.append(item)
    for child in bgm_dir.iterdir():
        if child.is_file() and child.name not in expected:
            child.unlink(missing_ok=True)
    _write_text_if_changed(
        materials_dir / "bgm.json",
        json.dumps(bgm_catalog, ensure_ascii=False, indent=2),
    )
    if update_catalog:
        catalog_path = materials_dir / "catalog.json"
        if catalog_path.is_file():
            try:
                existing = json.loads(catalog_path.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                existing = None
            if isinstance(existing, dict):
                counts = existing.get("counts") if isinstance(existing.get("counts"), dict) else {}
                if existing.get("bgms") != bgm_catalog or counts.get("bgms") != len(bgm_catalog):
                    existing["bgms"] = bgm_catalog
                    existing["counts"] = {**counts, "bgms": len(bgm_catalog)}
                    _write_text_if_changed(
                        catalog_path,
                        json.dumps(existing, ensure_ascii=False),
                    )
    return bgm_catalog


def sync_vibe_materials(project_root: Path) -> None:
    path = project_root / "materials" / "vibe"
    for name in ("motion.js", "guide.md", "storyboard.example.json"):
        source = ROOT / "web" / "public" / "vibe" / name
        _write_text_if_changed(path / name, source.read_text(encoding="utf-8"))


def sync_bgm_materials(project_root: Path) -> dict[str, Any]:
    """Refresh only the BGM catalog, audio links and saved analyses of a project."""
    materials_dir = Path(project_root) / "materials"
    if not materials_dir.is_dir():
        return {"ok": False, "reason": "materials-missing", "bgms": 0, "analyzed": 0}
    _write_text_if_changed(materials_dir / "README.md", README)
    items = _write_bgm_materials(materials_dir, update_catalog=True)
    return {
        "ok": True,
        "bgms": len(items),
        "analyzed": len([item for item in items if item.get("analysisStatus") == "ready"]),
        "syncedAt": now_iso(),
    }


def materialize_materials(project_id: str, project_root: Path) -> dict[str, Any]:
    """Build the read-only materials directory for one workspace project."""
    catalog = build_catalog()
    materials_dir = project_root / "materials"
    if materials_dir.exists():
        shutil.rmtree(materials_dir)
    materials_dir.mkdir(parents=True, exist_ok=True)
    (materials_dir / "README.md").write_text(README, encoding="utf-8")

    # Group by output path so colliding safe names still run in catalog order.
    # Building thousands of independent directories serially dominates the first send.
    groups: dict[Path, list[dict]] = {}
    for bucket in ("formal", "candidate"):
        for item in catalog["motions"][bucket]:
            target = materials_dir / "motions" / bucket / safe_name(item["id"])
            groups.setdefault(target, []).append(item)

    def write_group(target: Path) -> None:
        for item in groups[target]:
            _write_motion(target, target.parent.name, item)

    with ThreadPoolExecutor(max_workers=6, thread_name_prefix="pmh-materials") as workers:
        for _ in workers.map(write_group, groups):
            pass  # Propagate any failure before the project is made visible.

    # Fonts.
    fonts_dir = materials_dir / "fonts"
    fonts_dir.mkdir(exist_ok=True)
    font_catalog = []
    for item in catalog["fonts"]:
        source = media_url_to_path(item.get("mediaUrl"))
        file_name = None
        if source:
            file_name = f"{safe_name(item['id'])}{source.suffix or '.woff2'}"
            link_or_copy(source, fonts_dir / file_name)
        font_catalog.append({**item, "file": file_name})
    (materials_dir / "fonts.json").write_text(json.dumps(font_catalog, ensure_ascii=False, indent=2), encoding="utf-8")

    # Sounds.
    sounds_dir = materials_dir / "sounds"
    sounds_dir.mkdir(exist_ok=True)
    sound_catalog = []
    for item in catalog["sounds"]:
        source = media_url_to_path(item.get("fileUrl")) if item.get("local") else None
        file_name = None
        if source:
            file_name = f"{safe_name(item['id'])}{source.suffix or '.mp3'}"
            link_or_copy(source, sounds_dir / file_name)
        sound_catalog.append({**item, "file": file_name})
    (materials_dir / "sounds.json").write_text(json.dumps(sound_catalog, ensure_ascii=False, indent=2), encoding="utf-8")

    # BGM audio, saved analyses and catalog rows.
    catalog["bgms"] = _write_bgm_materials(materials_dir, update_catalog=False)

    (materials_dir / "styles.json").write_text(
        json.dumps(catalog["styles"], ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # Collected references: metadata, cover, frames, analysis.
    ref_root = materials_dir / "references"
    ref_root.mkdir(exist_ok=True)
    for item in catalog["references"]:
        target = ref_root / str(item["id"])
        target.mkdir(parents=True, exist_ok=True)
        (target / "meta.json").write_text(json.dumps(item, ensure_ascii=False, indent=2), encoding="utf-8")
        if item.get("analysis"):
            (target / "analysis.json").write_text(
                json.dumps(item["analysis"], ensure_ascii=False, indent=2), encoding="utf-8"
            )

    summary = {
        "generatedAt": catalog["generatedAt"],
        "counts": catalog["counts"],
        "catalogFile": "catalog.json",
    }
    (materials_dir / "catalog.json").write_text(
        json.dumps({**summary, **catalog}, ensure_ascii=False), encoding="utf-8"
    )
    return summary
