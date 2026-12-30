from __future__ import annotations

import hashlib
import json
import math
import re
import shutil
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx
import numpy as np

from ..config import (
    JXD_POSTER_DIR,
    JXD_SOURCE_DIR,
    LIBRARY_DIR,
    REMOCN_DOCS_URL,
    REMOCN_LICENSE_URL,
    SHOTCRAFT_MEDIA_DIR,
    SHOTCRAFT_POSTER_DIR,
    SHOTCRAFT_SOURCE_DIR,
)
from ..db import db, json_dumps, json_loads, now_iso
from .activity import log_activity
from .embeddings import embed_query, load_vectors, model_ready

QUERY_GLOSSARY: dict[str, str] = {
    "模糊": "blur blurry defocus",
    "清晰": "clear crisp resolve sharp focus",
    "对焦": "focus resolve",
    "淡入": "fade in",
    "淡出": "fade out",
    "逐字": "per character letter by letter",
    "一个个": "one by one stagger sequential",
    "逐个": "one by one stagger sequential",
    "文字": "text typography",
    "字幕": "caption subtitle",
    "标题": "title headline",
    "大字": "headline title big type",
    "上升": "rise upward",
    "升起": "rise up",
    "飘入": "float upward",
    "打字": "typing type typewriter",
    "键入": "typing",
    "输入框": "input prompt composer text field",
    "提示词": "prompt composer",
    "发送": "send submit",
    "光标": "cursor pointer",
    "鼠标": "cursor mouse",
    "指针": "pointer cursor",
    "点击": "click press tap",
    "柱状图": "bar chart bars bar graph",
    "条形图": "bar chart bars",
    "折线图": "line chart",
    "饼图": "pie chart",
    "环形图": "donut ring chart",
    "数字": "number counter count stat",
    "计数": "counter count",
    "增长": "grow rise growth increase",
    "长高": "grow rise bars",
    "数据": "data chart graph",
    "图表": "chart graph diagram",
    "卡片": "card",
    "翻转": "flip",
    "旋转": "rotate spin rotation",
    "放大": "zoom enlarge punch in",
    "推近": "zoom dolly in",
    "缩小": "shrink zoom out",
    "滑入": "slide in",
    "弹出": "pop spring bounce",
    "弹跳": "bounce spring",
    "震动": "shake",
    "抖动": "jitter shake",
    "闪烁": "flicker blink",
    "发光": "glow light shine",
    "渐变": "gradient",
    "遮罩": "mask",
    "揭示": "reveal",
    "擦除": "wipe",
    "转场": "transition",
    "切换": "transition switch",
    "故障": "glitch",
    "撕裂": "tear rip",
    "粒子": "particles",
    "星空": "starfield",
    "网格": "grid",
    "波纹": "ripple wave",
    "涟漪": "ripple",
    "镜头": "camera shot",
    "运镜": "camera move",
    "跟随": "follow tracking",
    "旋转木马": "carousel",
    "轮播": "carousel",
    "列表": "list",
    "时钟": "clock timer",
    "进度条": "progress bar",
    "加载": "loading spinner",
    "聊天": "chat message conversation",
    "对话框": "dialog message",
    "终端": "terminal console command",
    "命令行": "command line terminal",
    "代码": "code",
    "智能体": "agent",
    "标志": "logo mark",
    "竞速": "race",
    "开场": "opening intro",
    "片头": "intro opening",
    "结尾": "outro closing",
    "片尾": "outro ending",
    "背景": "background",
    "流体": "fluid liquid",
    "像素": "pixel",
    "三维": "3d depth perspective",
    "3d": "3d depth perspective",
}


def expand_query(query: str) -> str:
    lowered = query.lower()
    extras: list[str] = []
    for phrase, translation in QUERY_GLOSSARY.items():
        if phrase in lowered:
            extras.extend(translation.split())
    if not extras:
        return query
    return query + " " + " ".join(dict.fromkeys(extras))


def _decorate(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "source": row["source"],
        "upstreamId": row["upstream_id"],
        "variantKey": row["variant_key"],
        "title": row["title"],
        "summary": row["summary"] or "",
        "looksLike": row["looks_like"] or "",
        "useFor": row["use_for"] or "",
        "avoidFor": row["avoid_for"] or "",
        "intention": row["intention"] or "",
        "energy": row["energy"] or "",
        "category": row["category"] or "",
        "categoryLabel": row["category_label"] or "",
        "tags": json_loads(row["tags_json"], []),
        "vibe": row["vibe"] or "",
        "tier": row["tier"] or "",
        "durationText": row["duration_text"] or "",
        "durationFrames": row["duration_frames"],
        "fps": row["fps"],
        "durationSeconds": row["duration_seconds"],
        "dependencies": json_loads(row["dependencies_json"], []),
        "docsUrl": row["docs_url"],
        "sourceUrl": row["source_url"],
        "codeUrls": json_loads(row["code_urls_json"], []),
        "previewUrl": row["preview_url"],
        "posterUrl": row["poster_url"],
        "previewKind": row["preview_kind"] or "image",
        "license": row["license"] or "",
        "licenseUrl": row["license_url"] or "",
        "attribution": row["attribution"] or "",
        "upstreamRevision": row["upstream_revision"] or "",
        "status": row["status"],
        "adoptedAt": row["adopted_at"],
        "localDir": row["local_dir"],
        "prompt": row.get("prompt") or "",
        "instructions": row.get("instructions") or "",
        "params": json_loads(row.get("params_json"), {}),
        "files": json_loads(row.get("files_json"), []),
        "width": row.get("width"),
        "height": row.get("height"),
        "runtimeStatus": row.get("runtime_status") or "unverified",
        "runtimeMode": row.get("runtime_mode") or "recipe",
        "runtimeEntry": row.get("runtime_entry") or "",
        "runtimeExport": row.get("runtime_export") or "",
        "runtimeNote": row.get("runtime_note") or "",
        "runtimeAuditedAt": row.get("runtime_audited_at"),
        "smokeRenderedAt": row.get("smoke_rendered_at"),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def get_motion(motion_id: str, *, include_adoption: bool = False) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute("SELECT * FROM motions WHERE id=?", (motion_id,)).fetchone()
    if not row:
        return None
    item = _decorate(dict(row))
    if include_adoption and row["adopted_manifest_json"]:
        item["adoption"] = json_loads(row["adopted_manifest_json"], {})
    return item


def motion_facets() -> dict[str, Any]:
    with db() as conn:
        total = conn.execute("SELECT COUNT(*) AS n FROM motions").fetchone()["n"]
        adopted = conn.execute(
            "SELECT COUNT(*) AS n FROM motions WHERE status='adopted'"
        ).fetchone()["n"]
        sources = [
            {"key": r["source"], "count": r["n"]}
            for r in conn.execute(
                "SELECT source, COUNT(*) AS n FROM motions GROUP BY source ORDER BY source"
            ).fetchall()
        ]
        categories = [
            {
                "key": r["category"],
                "label": r["category_label"],
                "source": r["source"],
                "count": r["n"],
            }
            for r in conn.execute(
                """
                SELECT category, category_label, source, COUNT(*) AS n
                FROM motions GROUP BY category, category_label, source
                ORDER BY source, category
                """
            ).fetchall()
        ]
        vibes = [
            {"key": r["vibe"], "count": r["n"]}
            for r in conn.execute(
                "SELECT vibe, COUNT(*) AS n FROM motions WHERE vibe<>'' GROUP BY vibe ORDER BY n DESC, vibe"
            ).fetchall()
        ]
        runtime_rows = conn.execute(
            """
            SELECT runtime_status, COUNT(*) AS n
            FROM motions GROUP BY runtime_status
            """
        ).fetchall()
    return {
        "total": total,
        "adopted": adopted,
        "candidate": total - adopted,
        "sources": sources,
        "categories": categories,
        "vibes": vibes,
        "runtime": {
            row["runtime_status"] or "unverified": row["n"]
            for row in runtime_rows
        },
    }


def _query_tokens(query: str) -> list[str]:
    lowered = query.lower().strip()
    tokens = re.findall(r"[a-z0-9][a-z0-9\-]{1,}|[\u4e00-\u9fff]{2,}", lowered)
    out: list[str] = []
    for token in tokens:
        if re.fullmatch(r"[\u4e00-\u9fff]+", token):
            out.append(token)
            if len(token) > 2:
                out.extend(token[i : i + 2] for i in range(len(token) - 1))
        else:
            out.append(token)
    return list(dict.fromkeys(out))[:16]


def _lexical_score(query: str, item: dict[str, Any]) -> float:
    q = query.lower().strip()
    if not q:
        return 0.0
    title = (item.get("title") or "").lower()
    use_for = (item.get("useFor") or "").lower()
    looks = (item.get("looksLike") or "").lower()
    summary = (item.get("summary") or "").lower()
    avoid = (item.get("avoidFor") or "").lower()
    intention = (item.get("intention") or "").lower()
    tags = " ".join(item.get("tags") or []).lower()
    category = f"{item.get('categoryLabel') or ''} {item.get('category') or ''}".lower()
    haystack = " ".join([title, use_for, looks, summary, avoid, intention, tags, category])
    score = 0.0
    if q in title:
        score += 5.0
    if q in use_for or q in looks:
        score += 2.4
    if q in haystack:
        score += 1.2
    for token in _query_tokens(q):
        weight = 1.0 if len(token) <= 3 else 1.4
        if token in title:
            score += 2.0 * weight
        if token in use_for or token in looks:
            score += 1.2 * weight
        elif token in haystack:
            score += 0.55 * weight
    return round(score, 4)


def _fts_matches(query: str) -> set[str]:
    q = query.strip().replace('"', " ")
    if len(q) < 3:
        return set()
    try:
        with db() as conn:
            rows = conn.execute(
                "SELECT id FROM motions_fts WHERE motions_fts MATCH ?",
                (f'"{q}"',),
            ).fetchall()
        return {r["id"] for r in rows}
    except Exception:
        return set()


def search_motions(
    query: str = "",
    *,
    source: str = "",
    category: str = "",
    status: str = "all",
    vibe: str = "",
    limit: int = 24,
    offset: int = 0,
) -> dict[str, Any]:
    where: list[str] = []
    params: list[Any] = []
    if source:
        where.append("source=?")
        params.append(source)
    if category:
        where.append("category=?")
        params.append(category)
    if vibe:
        where.append("vibe=?")
        params.append(vibe)
    if status == "adopted":
        where.append("status='adopted'")
    elif status == "candidate":
        where.append("status='candidate'")
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    order = (
        "ORDER BY (status='adopted') DESC, "
        "CASE source WHEN 'shotcraft' THEN 0 WHEN 'effects' THEN 1 WHEN 'shots' THEN 2 ELSE 3 END, category, title"
    )
    with db() as conn:
        rows = [dict(r) for r in conn.execute(f"SELECT * FROM motions {clause} {order}", params).fetchall()]
    items = [_decorate(row) for row in rows]
    q = (query or "").strip()
    total_available = len(items)
    semantic_active = False
    if q:
        expanded = expand_query(q)
        query_vec = embed_query(expanded) if model_ready() else None
        semantic: dict[str, float] = {}
        if query_vec is not None:
            ids = [item["id"] for item in items]
            found, vectors = load_vectors(ids)
            if len(found) > 0:
                semantic_active = True
                scores = vectors @ query_vec
                semantic = {motion_id: float(score) for motion_id, score in zip(found, scores)}
        fts = _fts_matches(q)
        # Calibrate within each upstream so an English Remocn catalog and a
        # Chinese video-shotcraft catalog do not cancel each other out.
        z_scores: dict[str, float] = {}
        if semantic_active:
            for source_key in {item["source"] for item in items}:
                source_scores = [
                    semantic[item["id"]]
                    for item in items
                    if item["source"] == source_key and item["id"] in semantic
                ]
                if not source_scores:
                    continue
                arr = np.asarray(source_scores, dtype=np.float32)
                mean = float(arr.mean())
                std = float(arr.std())
                for item in items:
                    if item["source"] == source_key and item["id"] in semantic:
                        z_scores[item["id"]] = (
                            (semantic[item["id"]] - mean) / std if std > 1e-6 else 0.0
                        )
        ranked: list[tuple[float, dict[str, Any]]] = []
        for item in items:
            sem = semantic.get(item["id"], 0.0)
            lex = _lexical_score(expanded, item)
            if item["id"] in fts:
                lex += 1.0
            if semantic_active:
                score = z_scores.get(item["id"], -3.0) + 0.25 * (sem - 0.83) + lex * 0.04
            else:
                score = lex * 0.12
            if item["status"] == "adopted":
                score += 0.08
            item["semanticScore"] = round(sem, 5) if semantic_active else None
            item["lexicalScore"] = round(lex, 4)
            item["score"] = round(float(score), 5)
            ranked.append((score, item))
        ranked.sort(key=lambda pair: (-pair[0], pair[1]["title"]))
        ordered = [item for _, item in ranked]
    else:
        for item in items:
            item["semanticScore"] = None
            item["lexicalScore"] = 0.0
            item["score"] = 0.0
        ordered = items
    total = len(ordered)
    page = ordered[offset : offset + limit]
    return {
        "items": page,
        "total": total,
        "available": total_available,
        "limit": limit,
        "offset": offset,
        "query": q,
        "expandedQuery": expand_query(q) if q else "",
        "semanticActive": semantic_active and bool(q),
    }


def _safe_extract_files(files: list[dict[str, Any]], source_root: Path) -> list[str]:
    written: list[str] = []
    for file_info in files:
        relative = file_info.get("target") or file_info.get("path") or ""
        content = file_info.get("content")
        if not relative or content is None:
            continue
        dst = (source_root / relative).resolve()
        if not dst.is_relative_to(source_root.resolve()):
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_text(str(content), encoding="utf-8")
        written.append(str(dst.relative_to(source_root)))
    return written


def _adopt_remocn(item: dict[str, Any], target_dir: Path, client: httpx.Client) -> dict[str, Any]:
    name = item["upstreamId"]
    artifact_url = f"{REMOCN_DOCS_URL}/r/{name}.json"
    response = client.get(artifact_url)
    response.raise_for_status()
    artifact = response.json()
    (target_dir / "artifact.json").write_text(json.dumps(artifact, ensure_ascii=False, indent=2), encoding="utf-8")
    files = _safe_extract_files(artifact.get("files") or [], target_dir / "source")
    dependencies: list[str] = []
    dep_dir = target_dir / "dependencies"
    dep_dir.mkdir(parents=True, exist_ok=True)
    queue = list(artifact.get("registryDependencies") or [])
    seen: set[str] = set()
    while queue:
        dep = queue.pop(0)
        dep_name = dep.split("/")[-1] if dep.startswith("@remocn/") else dep
        if dep_name in seen or dep_name == name:
            continue
        seen.add(dep_name)
        if len(seen) > 40:
            break
        try:
            dep_response = client.get(f"{REMOCN_DOCS_URL}/r/{dep_name}.json")
            if dep_response.status_code != 200:
                continue
            dep_payload = dep_response.json()
            (dep_dir / f"{dep_name}.json").write_text(
                json.dumps(dep_payload, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            deps = list(dep_payload.get("registryDependencies") or [])
            dependencies.append(dep_name)
            queue.extend(deps)
        except Exception:
            continue
    license_file = target_dir / "LICENSE.txt"
    if not license_file.is_file():
        try:
            lic = client.get(REMOCN_LICENSE_URL.replace("/blob/", "/raw/"))
            if lic.status_code == 200:
                license_file.write_text(lic.text, encoding="utf-8")
        except Exception:
            pass
    preview_dir = target_dir / "preview"
    preview_dir.mkdir(parents=True, exist_ok=True)
    from ..config import REMOCN_THUMB_DIR

    candidate = REMOCN_THUMB_DIR / f"{name}.webp"
    if candidate.is_file():
        shutil.copy2(candidate, preview_dir / "poster.webp")
    return {
        "source": "remocn",
        "artifactUrl": artifact_url,
        "files": files,
        "dependencies": sorted(set(dependencies)),
        "fileCount": len(files),
        "license": "MIT",
        "licenseUrl": REMOCN_LICENSE_URL,
        "upstreamRevision": item.get("upstreamRevision"),
        "docsUrl": item.get("docsUrl"),
        "fetchedAt": now_iso(),
    }


def _adopt_shotcraft(item: dict[str, Any], target_dir: Path, client: httpx.Client) -> dict[str, Any]:
    key = item["variantKey"] or item["upstreamId"]
    source_url = item.get("sourceUrl")
    files: list[str] = []
    if source_url:
        raw_url = source_url.replace("/blob/", "/raw/")
        response = client.get(raw_url)
        if response.status_code == 200:
            dst = target_dir / "source" / "shot-recipe.md"
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_text(response.text, encoding="utf-8")
            files.append("source/shot-recipe.md")
            (SHOTCRAFT_SOURCE_DIR).mkdir(parents=True, exist_ok=True)
            (SHOTCRAFT_SOURCE_DIR / f"{key}.md").write_text(response.text, encoding="utf-8")
    for index, code_url in enumerate(item.get("codeUrls") or []):
        raw_url = code_url.replace("/blob/", "/raw/")
        response = client.get(raw_url)
        if response.status_code == 200:
            name = Path(code_url.split("?")[0]).name or f"demo-{index}.tsx"
            dst = target_dir / "source" / "demo" / name
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_text(response.text, encoding="utf-8")
            files.append(f"source/demo/{name}")
    preview_dir = target_dir / "preview"
    preview_dir.mkdir(parents=True, exist_ok=True)
    video_src = SHOTCRAFT_MEDIA_DIR / f"{key}.mp4"
    if video_src.is_file():
        shutil.copy2(video_src, preview_dir / "preview.mp4")
    poster_src = SHOTCRAFT_POSTER_DIR / f"{key}.jpg"
    if poster_src.is_file():
        shutil.copy2(poster_src, preview_dir / "poster.jpg")
    license_file = target_dir / "LICENSE.txt"
    if not license_file.is_file():
        try:
            lic = client.get((item.get("licenseUrl") or "").replace("/blob/", "/raw/"))
            if lic.status_code == 200:
                license_file.write_text(lic.text, encoding="utf-8")
        except Exception:
            pass
    return {
        "source": "shotcraft",
        "files": files,
        "fileCount": len(files),
        "videoCached": (preview_dir / "preview.mp4").is_file(),
        "posterCached": (preview_dir / "poster.jpg").is_file(),
        "license": "Apache-2.0",
        "licenseUrl": item.get("licenseUrl"),
        "upstreamRevision": item.get("upstreamRevision"),
        "docsUrl": item.get("docsUrl"),
        "fetchedAt": now_iso(),
    }


def _adopt_jxd(item: dict[str, Any], target_dir: Path) -> dict[str, Any]:
    """Pin an effects / shots template from the local jxd snapshot into the formal library."""
    files: list[str] = []
    source_root = JXD_SOURCE_DIR.resolve()
    for relative in item.get("files") or []:
        src = (JXD_SOURCE_DIR / relative).resolve()
        if not src.is_relative_to(source_root) or not src.is_file():
            continue
        dst = target_dir / "source" / relative
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        files.append(f"source/{relative}")
    family = "effects" if item["source"] == "effects" else "shot-library"
    license_src = JXD_SOURCE_DIR / family / "LICENSE"
    if license_src.is_file():
        shutil.copy2(license_src, target_dir / "LICENSE.txt")
        files.append("LICENSE.txt")
    preview_dir = target_dir / "preview"
    preview_dir.mkdir(parents=True, exist_ok=True)
    poster_src = JXD_POSTER_DIR / f"{item['upstreamId']}.jpg"
    if poster_src.is_file():
        shutil.copy2(poster_src, preview_dir / "poster.jpg")
    notes = {
        "title": item["title"],
        "prompt": item.get("prompt") or "",
        "instructions": item.get("instructions") or "",
        "params": item.get("params") or {},
        "sourceUrl": item.get("sourceUrl"),
        "codeUrls": item.get("codeUrls") or [],
    }
    (target_dir / "notes.json").write_text(json.dumps(notes, ensure_ascii=False, indent=2), encoding="utf-8")
    return {
        "source": item["source"],
        "files": files,
        "fileCount": len(files),
        "dependencies": item.get("dependencies") or [],
        "posterCached": (preview_dir / "poster.jpg").is_file(),
        "notes": "notes.json",
        "license": item.get("license"),
        "licenseUrl": item.get("licenseUrl"),
        "upstreamRevision": item.get("upstreamRevision"),
        "docsUrl": item.get("docsUrl"),
        "upstream": "Jiangdaolai/jxd-vibemotion-library",
        "fetchedAt": now_iso(),
    }


def adopt_motion(motion_id: str) -> dict[str, Any]:
    with db() as conn:
        row = conn.execute("SELECT * FROM motions WHERE id=?", (motion_id,)).fetchone()
    if not row:
        raise KeyError("素材不存在")
    item = _decorate(dict(row))
    if item["status"] == "adopted":
        detail = get_motion(motion_id, include_adoption=True)
        assert detail is not None
        return detail
    if (
        item.get("runtimeStatus") != "runnable"
        or not item.get("smokeRenderedAt")
    ):
        raise ValueError("候选素材必须先通过运行审计和冒烟渲染，之后才能转正")
    safe_name = re.sub(r"[^a-zA-Z0-9._-]+", "-", f"{item['source']}-{item['upstreamId']}").strip("-")
    target_dir = LIBRARY_DIR / "motions" / safe_name
    target_dir.mkdir(parents=True, exist_ok=True)
    headers = {"User-Agent": "PersonalMotionHub/1.0 (local personal library)"}
    with httpx.Client(timeout=httpx.Timeout(120.0, connect=20.0), follow_redirects=True, headers=headers) as client:
        if item["source"] == "remocn":
            manifest = _adopt_remocn(item, target_dir, client)
        elif item["source"] == "shotcraft":
            manifest = _adopt_shotcraft(item, target_dir, client)
        elif item["source"] in {"effects", "shots"}:
            manifest = _adopt_jxd(item, target_dir)
        else:
            raise RuntimeError("暂不支持该上游来源")
    manifest.update(
        {
            "motionId": item["id"],
            "title": item["title"],
            "adoptedAt": now_iso(),
            "localDir": str(target_dir),
        }
    )
    (target_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            UPDATE motions SET status='adopted', adopted_at=?, local_dir=?, adopted_manifest_json=?, updated_at=?
            WHERE id=?
            """,
            (stamp, str(target_dir), json_dumps(manifest), stamp, motion_id),
        )
    log_activity(
        "motion",
        "adopt",
        actor="user",
        target_id=motion_id,
        message=f"收录 {item['title']} 到本地正式库",
        meta={"source": item["source"], "fileCount": manifest.get("fileCount")},
    )
    from .motion_selection import audit_motion

    audit_motion(motion_id)
    detail = get_motion(motion_id, include_adoption=True)
    assert detail is not None
    return detail


def unadopt_motion(motion_id: str) -> dict[str, Any]:
    with db() as conn:
        row = conn.execute("SELECT * FROM motions WHERE id=?", (motion_id,)).fetchone()
        if not row:
            raise KeyError("素材不存在")
        conn.execute(
            "UPDATE motions SET status='candidate', adopted_at=NULL, updated_at=? WHERE id=?",
            (now_iso(), motion_id),
        )
    log_activity("motion", "unadopt", actor="user", target_id=motion_id, message=f"从正式库移除 {row['title']}")
    from .motion_selection import audit_motion

    audit_motion(motion_id)
    detail = get_motion(motion_id, include_adoption=True)
    assert detail is not None
    return detail
