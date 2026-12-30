from __future__ import annotations

import re
import shutil
from pathlib import Path
from typing import Any

from ..config import (
    COLLECTED_COVER_DIR,
    COLLECTED_FRAME_DIR,
    COLLECTED_ORIGINAL_DIR,
    COLLECTED_PROXY_DIR,
)
from ..db import db, json_dumps, json_loads, now_iso
from .activity import log_activity
from .media import extract_reference_frames


def _decorate(row: dict[str, Any], *, include_frames: bool = False) -> dict[str, Any]:
    video_id = row["id"]
    item: dict[str, Any] = {
        "id": video_id,
        "platform": row["platform"],
        "platformLabel": row["platform_label"] or row["platform"],
        "videoId": row["video_id"],
        "sourceUrl": row["source_url"],
        "canonicalUrl": row["canonical_url"] or row["source_url"],
        "title": row["title"],
        "author": row["author"] or "",
        "description": row["description"] or "",
        "duration": row["duration"],
        "width": row["width"],
        "height": row["height"],
        "fps": row["fps"],
        "filesize": row["filesize"],
        "localPath": row["local_path"],
        "proxyUrl": f"/media/collected/proxies/{Path(row['proxy_path']).name}" if row["proxy_path"] else None,
        "originalUrl": f"/media/collected/originals/{Path(row['local_path']).name}" if row["local_path"] else None,
        "coverUrl": f"/media/collected/covers/{Path(row['cover_path']).name}" if row["cover_path"] else None,
        "tags": json_loads(row["tags_json"], []),
        "notes": row["notes"] or "",
        "analysis": json_loads(row.get("analysis_json"), {}),
        "analyzedAt": row.get("analyzed_at"),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }
    if include_frames:
        with db() as conn:
            frames = conn.execute(
                "SELECT timestamp_ms, image_path, created_at FROM video_frames WHERE video_id=? ORDER BY timestamp_ms",
                (video_id,),
            ).fetchall()
        item["frames"] = [
            {
                "timestampMs": frame["timestamp_ms"],
                "timestampSeconds": round(frame["timestamp_ms"] / 1000, 3),
                "path": frame["image_path"],
                "url": f"/media/collected/frames/{video_id}/{Path(frame['image_path']).name}",
                "createdAt": frame["created_at"],
            }
            for frame in frames
        ]
    return item


def get_collected(video_id: int, *, include_frames: bool = True) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute("SELECT * FROM collected_videos WHERE id=?", (video_id,)).fetchone()
    return _decorate(dict(row), include_frames=include_frames) if row else None


def list_collected(
    query: str = "",
    *,
    platform: str = "",
    tag: str = "",
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    with db() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM collected_videos ORDER BY created_at DESC, id DESC").fetchall()]
    q = query.strip().lower()
    items: list[dict[str, Any]] = []
    for row in rows:
        if platform and row["platform"] != platform:
            continue
        item = _decorate(row)
        if tag and tag not in item["tags"]:
            continue
        if q:
            haystack = " ".join(
                [
                    item["title"],
                    item["author"],
                    item["description"],
                    item["notes"],
                    " ".join(item["tags"]),
                    item["platformLabel"],
                ]
            ).lower()
            if q not in haystack and not all(token in haystack for token in q.split()):
                continue
        items.append(item)
    return {"items": items[offset : offset + limit], "total": len(items)}


def update_collected(video_id: int, *, tags: list[str] | None = None, notes: str | None = None, title: str | None = None) -> dict[str, Any]:
    with db() as conn:
        row = conn.execute("SELECT * FROM collected_videos WHERE id=?", (video_id,)).fetchone()
        if not row:
            raise KeyError("收集的视频不存在")
        if tags is None:
            tags = json_loads(row["tags_json"], [])
        clean_tags = list(dict.fromkeys(str(tag).strip() for tag in tags if str(tag).strip()))[:40]
        new_title = title.strip() if isinstance(title, str) and title.strip() else row["title"]
        new_notes = notes if notes is not None else row["notes"]
        conn.execute(
            "UPDATE collected_videos SET title=?, tags_json=?, notes=?, updated_at=? WHERE id=?",
            (new_title, json_dumps(clean_tags), new_notes, now_iso(), video_id),
        )
    log_activity("collected", "annotate", target_id=str(video_id), message="更新收集视频标签与笔记")
    result = get_collected(video_id)
    assert result is not None
    return result


def delete_collected(video_id: int) -> bool:
    with db() as conn:
        row = conn.execute("SELECT * FROM collected_videos WHERE id=?", (video_id,)).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM collected_videos WHERE id=?", (video_id,))
    roots = {
        COLLECTED_ORIGINAL_DIR.resolve(),
        COLLECTED_PROXY_DIR.resolve(),
        COLLECTED_COVER_DIR.resolve(),
    }
    for key in ("local_path", "proxy_path", "cover_path"):
        value = row[key]
        if not value:
            continue
        path = Path(value).resolve()
        if any(root == path or root in path.parents for root in roots):
            path.unlink(missing_ok=True)
    shutil.rmtree(COLLECTED_FRAME_DIR / str(video_id), ignore_errors=True)
    log_activity("collected", "delete", target_id=str(video_id), message=f"移除收集视频：{row['title']}")
    return True


def extract_collected_frames(
    video_id: int,
    *,
    count: int = 6,
    timestamps: list[float] | None = None,
) -> dict[str, Any]:
    with db() as conn:
        row = conn.execute("SELECT * FROM collected_videos WHERE id=?", (video_id,)).fetchone()
    if not row:
        raise KeyError("收集的视频不存在")
    source = Path(row["proxy_path"] or row["local_path"])
    if not source.is_file():
        raise RuntimeError("本地视频文件不存在")
    out_dir = COLLECTED_FRAME_DIR / str(video_id)
    frames = extract_reference_frames(source, out_dir, timestamps=timestamps, count=count)
    stamp = now_iso()
    with db() as conn:
        existing = {
            r["image_path"]
            for r in conn.execute("SELECT image_path FROM video_frames WHERE video_id=?", (video_id,)).fetchall()
        }
        for frame in frames:
            if frame["path"] not in existing:
                conn.execute(
                    "INSERT INTO video_frames(video_id, timestamp_ms, image_path, created_at) VALUES (?, ?, ?, ?)",
                    (video_id, frame["timestamp_ms"], frame["path"], stamp),
                )
    log_activity(
        "collected",
        "extract_frames",
        target_id=str(video_id),
        message=f"抽取 {len(frames)} 张参考帧",
        meta={"timestamps": [frame["timestamp_seconds"] for frame in frames]},
    )
    result = get_collected(video_id, include_frames=True)
    assert result is not None
    return {"videoId": video_id, "frames": frames, "video": result}


def list_jobs(limit: int = 100) -> list[dict[str, Any]]:
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM download_jobs ORDER BY created_at DESC, id DESC LIMIT ?", (limit,)
        ).fetchall()
    out = []
    for row in rows:
        out.append(
            {
                "id": row["id"],
                "inputUrl": row["input_url"],
                "platform": row["platform"],
                "platformLabel": {"douyin": "抖音"}.get(row["platform"], row["platform"] or "其他平台"),
                "status": row["status"],
                "stage": row["stage"] or "",
                "progress": row["progress"] or 0,
                "message": row["message"] or "",
                "videoId": row["video_pk"],
                "result": json_loads(row["result_json"], None),
                "createdAt": row["created_at"],
                "updatedAt": row["updated_at"],
            }
        )
    return out
