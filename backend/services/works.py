from __future__ import annotations

import hashlib
import re
import shutil
import uuid
from pathlib import Path
from typing import Any, Iterable

from ..config import WORKS_COVER_DIR, WORKS_DIR, WORKS_ORIGINAL_DIR, WORKS_PROXY_DIR, ensure_dirs
from ..db import db, json_dumps, json_loads, now_iso
from .activity import log_activity
from .media import MediaError, make_cover, make_proxy, probe_video


def _as_list(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        return [part.strip() for part in re.split(r"[,，\n]+", value) if part.strip()]
    if isinstance(value, (list, tuple, set)):
        return [str(item).strip() for item in value if str(item).strip()]
    return [str(value)]


def _decorate_work(row: dict[str, Any]) -> dict[str, Any]:
    work_id = row["id"]
    with db() as conn:
        links = [
            {
                "id": link["motion_id"],
                "title": link["motion_title"],
                "version": link["motion_version"],
            }
            for link in conn.execute(
                "SELECT * FROM work_motions WHERE work_id=? ORDER BY motion_id", (work_id,)
            ).fetchall()
        ]
    return {
        "id": work_id,
        "title": row["title"],
        "description": row["description"] or "",
        "tags": json_loads(row["tags_json"], []),
        "project": row["project"] or "",
        "tools": json_loads(row["tools_json"], []),
        "models": json_loads(row["models_json"], []),
        "script": row["script"] or "",
        "prompt": row["prompt"] or "",
        "projectPath": row["project_path"] or "",
        "localPath": row["local_path"],
        "originalUrl": f"/media/works/originals/{Path(row['local_path']).name}",
        "proxyUrl": f"/media/works/proxies/{Path(row['proxy_path']).name}" if row["proxy_path"] else None,
        "coverUrl": f"/media/works/covers/{Path(row['cover_path']).name}" if row["cover_path"] else None,
        "duration": row["duration"],
        "width": row["width"],
        "height": row["height"],
        "fps": row["fps"],
        "aspectRatio": row["aspect_ratio"] or "",
        "filesize": row["filesize"],
        "sha256": row["sha256"] or "",
        "publishedBy": row["published_by"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "motions": links,
    }


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def publish_work(
    source_path: str | Path,
    *,
    title: str,
    published_by: str = "manual",
    description: str = "",
    tags: Any = None,
    project: str = "",
    tools: Any = None,
    models: Any = None,
    script: str = "",
    prompt: str = "",
    project_path: str = "",
    motion_ids: Iterable[str] | None = None,
    move_source: bool = False,
) -> dict[str, Any]:
    ensure_dirs()
    source = Path(source_path).expanduser().resolve()
    if not source.is_file():
        raise FileNotFoundError(f"视频文件不存在：{source}")
    clean_title = (title or "").strip()
    if not clean_title:
        raise ValueError("请输入作品标题")
    key = uuid.uuid4().hex[:12]
    suffix = source.suffix.lower() or ".mp4"
    original = WORKS_ORIGINAL_DIR / f"{key}{suffix}"
    if move_source:
        shutil.move(str(source), original)
    else:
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
        cursor = conn.execute(
            """
            INSERT INTO works(
                title, description, tags_json, project, tools_json, models_json, script, prompt,
                project_path, local_path, proxy_path, cover_path, duration, width, height, fps,
                aspect_ratio, filesize, sha256, published_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                clean_title[:160],
                description,
                json_dumps(list(dict.fromkeys(_as_list(tags)))[:40]),
                project,
                json_dumps(_as_list(tools)),
                json_dumps(_as_list(models)),
                script,
                prompt,
                project_path,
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
                published_by,
                stamp,
                stamp,
            ),
        )
        work_id = cursor.lastrowid
        for motion_id in dict.fromkeys(motion_ids or []):
            motion = conn.execute(
                "SELECT id, title, upstream_revision FROM motions WHERE id=?", (motion_id,)
            ).fetchone()
            if motion:
                conn.execute(
                    "INSERT OR IGNORE INTO work_motions(work_id, motion_id, motion_title, motion_version) VALUES (?, ?, ?, ?)",
                    (work_id, motion["id"], motion["title"], motion["upstream_revision"] or ""),
                )
    log_activity(
        "works",
        "publish",
        actor="agent" if published_by == "agent" else "user",
        target_id=str(work_id),
        message=f"{'Agent 发布' if published_by == 'agent' else '手动添加'}满意作品：{clean_title}",
        meta={"publishedBy": published_by, "motionIds": list(motion_ids or [])},
    )
    result = get_work(int(work_id))
    assert result is not None
    return result


def get_work(work_id: int) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute("SELECT * FROM works WHERE id=?", (work_id,)).fetchone()
    return _decorate_work(dict(row)) if row else None


def find_work_by_sha256(sha256: str) -> dict[str, Any] | None:
    """Return the newest work whose source file matches the digest."""
    digest = (sha256 or "").strip()
    if not digest:
        return None
    with db() as conn:
        row = conn.execute(
            "SELECT id FROM works WHERE sha256=? ORDER BY id DESC LIMIT 1",
            (digest,),
        ).fetchone()
    return get_work(int(row["id"])) if row else None


def list_works(query: str = "", *, limit: int = 100, offset: int = 0) -> dict[str, Any]:
    with db() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM works ORDER BY created_at DESC, id DESC").fetchall()]
    q = query.strip().lower()
    items = []
    for row in rows:
        item = _decorate_work(row)
        if q:
            haystack = " ".join(
                [
                    item["title"],
                    item["description"],
                    item["project"],
                    item["script"],
                    item["prompt"],
                    " ".join(item["tags"]),
                    " ".join(item["tools"]),
                    " ".join(item["models"]),
                ]
            ).lower()
            if q not in haystack and not all(token in haystack for token in q.split()):
                continue
        items.append(item)
    return {"items": items[offset : offset + limit], "total": len(items)}


def update_work(
    work_id: int,
    *,
    title: str | None = None,
    description: str | None = None,
    tags: Any = None,
    notes: str | None = None,
) -> dict[str, Any]:
    with db() as conn:
        row = conn.execute("SELECT * FROM works WHERE id=?", (work_id,)).fetchone()
        if not row:
            raise KeyError("作品不存在")
        new_title = title.strip() if isinstance(title, str) and title.strip() else row["title"]
        new_desc = description if description is not None else row["description"]
        if notes is not None and description is None:
            new_desc = notes
        new_tags = json_dumps(list(dict.fromkeys(_as_list(tags)))[:40]) if tags is not None else row["tags_json"]
        conn.execute(
            "UPDATE works SET title=?, description=?, tags_json=?, updated_at=? WHERE id=?",
            (new_title, new_desc, new_tags, now_iso(), work_id),
        )
    result = get_work(work_id)
    assert result is not None
    return result


def delete_work(work_id: int) -> bool:
    with db() as conn:
        row = conn.execute("SELECT * FROM works WHERE id=?", (work_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM works WHERE id=?", (work_id,))
    for key in ("local_path", "proxy_path", "cover_path"):
        value = row[key]
        if value and str(value).startswith(str(WORKS_DIR)):
            Path(value).unlink(missing_ok=True)
    log_activity("works", "delete", target_id=str(work_id), message=f"移除作品：{row['title']}")
    return True
