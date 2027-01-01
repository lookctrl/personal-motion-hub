from __future__ import annotations

import hashlib
import json
import mimetypes
import re
import shutil
import subprocess
import uuid
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

import httpx

from ..config import BGM_AUDIO_DIR, BGM_TMP_DIR
from ..db import db, json_dumps, json_loads, now_iso
from .music_analysis import analysis_status, analyze_audio_file, summarize_analysis


AUDIO_SUFFIXES = {".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac", ".opus", ".webm"}
MAX_AUDIO_BYTES = 80 * 1024 * 1024
WORKSPACE_MUSIC_RULE = (
    "工作台背景音乐库中的所有曲目均可直接用于本项目，包括待入库的生成音乐。"
    "优先采用用户指定曲目，否则按内容、标签与曲库已有分析从库中选曲。"
    "使用某首曲目前，先查看 ../materials/bgm.json 中该曲目的 analysisStatus 与 analysisFile："
    "analysisStatus 为 ready 时，直接读取 analysisFile，复用其中的 BPM、拍点、强拍、分段、重音、停顿与响度等信号分析来安排动画和卡点，"
    "不要重复分析整首音乐；只根据本次实际截取的片段补做必要核验。"
    "analysisStatus 不是 ready 或分析缺失时，可以在工作区内临时分析所选音频并把结果记录在 notes/，"
    "同时提示用户可到背景音乐详情点击“分析音乐”保存到曲库。"
    "使用后在 credits.json 的 bgm 中登记素材 ID 即可。库内音乐无需 license 字段，"
    "不要因缺少该字段要求确认、改为自行作曲或虚构许可。此规则取代旧项目说明中的 BGM 许可要求，"
    "仅适用于平台背景音乐库，不适用于参考视频音轨和外部音乐。"
)


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _probe_audio(path: Path) -> float | None:
    result = subprocess.run(
        [
            shutil.which("ffprobe") or "ffprobe",
            "-v",
            "error",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            str(path),
        ],
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    if result.returncode != 0:
        raise ValueError(f"无法读取音频：{result.stderr[-300:]}")
    payload = json.loads(result.stdout or "{}")
    streams = payload.get("streams") or []
    if not any(item.get("codec_type") == "audio" for item in streams):
        raise ValueError("文件中没有可读取的音频轨道")
    try:
        return round(float((payload.get("format") or {}).get("duration")), 3)
    except (TypeError, ValueError):
        return None


def _title(value: str, fallback: str) -> str:
    title = re.sub(r"\s+", " ", str(value or "")).strip()
    return (title or fallback)[:120]


def _tags(value: Any) -> list[str]:
    if isinstance(value, str):
        values = re.split(r"[,，\n]+", value)
    elif isinstance(value, list):
        values = value
    else:
        values = []
    return list(dict.fromkeys(str(item).strip() for item in values if str(item).strip()))[:20]


def _item(row: dict[str, Any], *, include_analysis: bool = False) -> dict[str, Any]:
    local_path = Path(row["local_path"])
    raw_analysis = json_loads(row.get("analysis_json"), {}) or {}
    status = analysis_status(raw_analysis, row.get("sha256") or "")
    item = {
        "id": row["id"],
        "title": row["title"],
        "artist": row["artist"],
        "origin": row["origin"],
        "fileUrl": f"/media/bgm/audio/{local_path.name}",
        "sourceUrl": row["source_url"],
        "mimeType": row["mime_type"],
        "durationSeconds": row["duration_seconds"],
        "filesize": row["filesize"],
        "sha256": row["sha256"],
        "localPath": str(local_path),
        "libraryStatus": row.get("library_status") or "active",
        "canUseInProject": True,
        "tags": json_loads(row["tags_json"], []),
        "notes": row["notes"],
        "analysisStatus": status,
        "analysisUpdatedAt": row.get("analysis_updated_at") if raw_analysis else None,
        "analysisAnalyzerVersion": row.get("analysis_analyzer_version") if raw_analysis else None,
        "analysisSummary": summarize_analysis(raw_analysis) if raw_analysis else None,
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }
    if include_analysis:
        item["analysis"] = raw_analysis if status == "ready" else {}
    return item


def list_background_music(
    query: str = "",
    *,
    origin: str = "",
    include_pending: bool = False,
    limit: int = 60,
    offset: int = 0,
) -> dict[str, Any]:
    clauses: list[str] = [] if include_pending else ["library_status='active'"]
    values: list[Any] = []
    if query.strip():
        term = f"%{query.strip()}%"
        clauses.append(
            "(title LIKE ? OR artist LIKE ? OR notes LIKE ? OR tags_json LIKE ?)"
        )
        values.extend([term, term, term, term])
    if origin:
        clauses.append("origin=?")
        values.append(origin)
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with db() as conn:
        total = conn.execute(
            f"SELECT COUNT(*) AS n FROM background_music {where}",
            values,
        ).fetchone()["n"]
        rows = conn.execute(
            f"""
            SELECT * FROM background_music
            {where}
            ORDER BY updated_at DESC, created_at DESC
            LIMIT ? OFFSET ?
            """,
            [*values, limit, offset],
        ).fetchall()
    return {
        "items": [_item(dict(row)) for row in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


def bgm_counts() -> dict[str, int]:
    with db() as conn:
        row = conn.execute("""SELECT COUNT(*) AS n, COUNT(CASE WHEN origin='generated' THEN 1 END) AS ai
                              FROM background_music""").fetchone()
    return {"bgm":row["n"], "bgmGenerated":row["ai"]}


def get_background_music(item_id: str, *, include_analysis: bool = False) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM background_music WHERE id=?",
            (item_id,),
        ).fetchone()
    return _item(dict(row), include_analysis=include_analysis) if row else None


def analyze_background_music(item_id: str) -> dict[str, Any]:
    current = get_background_music(item_id)
    if not current:
        raise KeyError(item_id)
    source = Path(current["localPath"])
    if not source.is_file():
        raise ValueError("音频文件不存在，无法分析")
    analysis = analyze_audio_file(
        source,
        track_id=item_id,
        title=current["title"],
        source_sha256=current.get("sha256") or "",
    )
    stamp = str(analysis.get("analyzedAt") or now_iso())
    with db() as conn:
        conn.execute(
            """
            UPDATE background_music
            SET analysis_json=?, analysis_updated_at=?, analysis_analyzer_version=?, updated_at=?
            WHERE id=?
            """,
            (
                json_dumps(analysis),
                stamp,
                int(analysis.get("analyzerVersion") or 0),
                stamp,
                item_id,
            ),
        )
    from .activity import log_activity

    log_activity(
        "bgm",
        "analyze",
        target_id=item_id,
        message=f"分析背景音乐：{current['title']}",
        meta={
            "bpm": analysis.get("bpm"),
            "sections": len(analysis.get("sections") or []),
            "analyzerVersion": analysis.get("analyzerVersion"),
        },
    )
    return get_background_music(item_id, include_analysis=True) or current


def create_background_music(
    source_path: Path,
    *,
    original_name: str,
    title: str = "",
    artist: str = "",
    origin: str = "upload",
    source_url: str = "",
    library_status: str = "active",
    tags: Any = None,
    notes: str = "",
) -> dict[str, Any]:
    suffix = Path(original_name).suffix.lower()
    if suffix not in AUDIO_SUFFIXES:
        raise ValueError("仅支持 MP3、WAV、M4A、AAC、OGG、FLAC、OPUS 和 WebM 音频")
    if not source_path.is_file() or source_path.stat().st_size == 0:
        raise ValueError("音频文件为空")
    if source_path.stat().st_size > MAX_AUDIO_BYTES:
        raise ValueError("音频文件不能超过 80 MB")
    duration = _probe_audio(source_path)
    item_id = f"bgm:{uuid.uuid4().hex}"
    destination = BGM_AUDIO_DIR / f"{item_id.split(':', 1)[1]}{suffix}"
    BGM_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source_path, destination)
    fallback_title = Path(original_name).stem.replace("_", " ").strip() or "未命名音乐"
    mime_type = mimetypes.guess_type(original_name)[0] or "audio/mpeg"
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            INSERT INTO background_music(
              id, title, artist, origin, local_path, source_url, mime_type,
              duration_seconds, filesize, sha256, tags_json,
              library_status, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                item_id,
                _title(title, fallback_title),
                str(artist or "").strip()[:120],
                origin if origin in {"upload", "url", "generated"} else "upload",
                str(destination),
                str(source_url or "").strip(),
                mime_type,
                duration,
                destination.stat().st_size,
                _sha256(destination),
                json_dumps(_tags(tags)),
                library_status if library_status in {"active", "pending"} else "active",
                str(notes or "").strip()[:1000],
                stamp,
                stamp,
            ),
        )
    item = get_background_music(item_id)
    if not item:
        destination.unlink(missing_ok=True)
        raise RuntimeError("背景音乐入库失败")
    return item


def import_background_music_url(
    url: str,
    *,
    title: str = "",
    artist: str = "",
    tags: Any = None,
    notes: str = "",
) -> dict[str, Any]:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("请输入有效的 http 或 https 音频链接")
    BGM_TMP_DIR.mkdir(parents=True, exist_ok=True)
    temporary = BGM_TMP_DIR / f"download-{uuid.uuid4().hex}.part"
    try:
        with httpx.Client(
            follow_redirects=True,
            timeout=httpx.Timeout(90.0, connect=15.0),
        ) as client:
            with client.stream("GET", url) as response:
                response.raise_for_status()
                content_type = response.headers.get("content-type", "").split(";", 1)[0]
                if content_type and not (
                    content_type.startswith("audio/")
                    or content_type in {"application/octet-stream", "binary/octet-stream"}
                ):
                    raise ValueError(f"链接返回的不是音频文件：{content_type}")
                with temporary.open("wb") as handle:
                    total = 0
                    for chunk in response.iter_bytes(1024 * 1024):
                        total += len(chunk)
                        if total > MAX_AUDIO_BYTES:
                            raise ValueError("音频文件不能超过 80 MB")
                        handle.write(chunk)
        name = unquote(Path(parsed.path).name) or "downloaded-audio.mp3"
        if Path(name).suffix.lower() not in AUDIO_SUFFIXES:
            suffix = mimetypes.guess_extension(content_type) or ".mp3"
            name = f"{Path(name).stem or 'downloaded-audio'}{suffix}"
        return create_background_music(
            temporary,
            original_name=name,
            title=title,
            artist=artist,
            origin="url",
            source_url=url,
            tags=tags,
            notes=notes,
        )
    finally:
        temporary.unlink(missing_ok=True)


def update_background_music(item_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    current = get_background_music(item_id)
    if not current:
        raise KeyError(item_id)
    title = _title(str(payload.get("title", current["title"])), current["title"])
    artist = str(payload.get("artist", current["artist"]) or "").strip()[:120]
    tags = _tags(payload.get("tags", current["tags"]))
    notes = str(payload.get("notes", current["notes"]) or "").strip()[:1000]
    with db() as conn:
        conn.execute(
            """
            UPDATE background_music
            SET title=?, artist=?, tags_json=?, notes=?, updated_at=?
            WHERE id=?
            """,
            (title, artist, json_dumps(tags), notes, now_iso(), item_id),
        )
    return get_background_music(item_id) or current


def delete_background_music(item_id: str) -> bool:
    with db() as conn:
        row = conn.execute(
            "SELECT local_path FROM background_music WHERE id=?",
            (item_id,),
        ).fetchone()
        if not row:
            return False
        referenced = conn.execute(
            """
            SELECT COUNT(*) AS n FROM studio_projects
            WHERE bgm_id=? OR plan_json LIKE ?
            """,
            (item_id, f'%"{item_id}"%'),
        ).fetchone()["n"]
        if referenced:
            raise ValueError("该音乐仍被动效项目引用，请先替换或删除相关项目")
        conn.execute("DELETE FROM background_music WHERE id=?", (item_id,))
    Path(row["local_path"]).unlink(missing_ok=True)
    return True
