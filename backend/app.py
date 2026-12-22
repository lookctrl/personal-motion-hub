from __future__ import annotations

import shutil
import threading
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .config import (
    COLLECTED_COVER_DIR,
    COLLECTED_DIR,
    COLLECTED_FRAME_DIR,
    COLLECTED_ORIGINAL_DIR,
    COLLECTED_PROXY_DIR,
    COOKIE_FILE,
    DATA_DIR,
    JXD_DIR,
    REMOCN_THUMB_DIR,
    SHOTCRAFT_MEDIA_DIR,
    SHOTCRAFT_POSTER_DIR,
    TMP_DIR,
    WORKS_COVER_DIR,
    WORKS_DIR,
    WORKS_ORIGINAL_DIR,
    WORKS_PROXY_DIR,
    ensure_dirs,
)
from .db import db, get_setting, init_db, json_dumps, json_loads, now_iso, set_setting
from .services.activity import log_activity
from .services.catalog_sync import SYNC_STATE, run_sync
from .services.collected import (
    delete_collected,
    extract_collected_frames,
    get_collected,
    list_collected,
    list_jobs,
    update_collected,
)
from .services.downloader import download_manager, extract_urls
from .services.embeddings import embeddings_status
from .services.jxd_library import import_state
from .services.library_assets import (
    font_facets,
    get_font,
    get_sound,
    get_style,
    library_counts,
    search_fonts,
    search_sounds,
    search_styles,
    sound_facets,
    style_facets,
)
from .services.motions import (
    adopt_motion,
    get_motion,
    motion_facets,
    search_motions,
    unadopt_motion,
)
from .services.works import delete_work, get_work, list_works, publish_work, update_work

APP_VERSION = "0.1.0"


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    ensure_dirs()
    download_manager.recover()
    yield


app = FastAPI(title="Personal Motion Hub", version=APP_VERSION, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:4780",
        "http://localhost:4780",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def actor_from(header: str | None) -> str:
    value = (header or "").strip().lower()
    return "agent" if value in {"agent", "codex", "skill", "mcp"} else "user"


def _fail_not_found(name: str = "资源") -> HTTPException:
    return HTTPException(status_code=404, detail=f"{name}不存在")


# ---------------------------------------------------------------------------
# Health and overview
# ---------------------------------------------------------------------------


@app.get("/api/health")
def api_health() -> dict[str, Any]:
    with db() as conn:
        counts = {
            "motions": conn.execute("SELECT COUNT(*) AS n FROM motions").fetchone()["n"],
            "adopted": conn.execute("SELECT COUNT(*) AS n FROM motions WHERE status='adopted'").fetchone()["n"],
            "collected": conn.execute("SELECT COUNT(*) AS n FROM collected_videos").fetchone()["n"],
            "works": conn.execute("SELECT COUNT(*) AS n FROM works").fetchone()["n"],
        }
    counts.update(library_counts())
    return {
        "ok": True,
        "name": "Personal Motion Hub",
        "version": APP_VERSION,
        "counts": counts,
        "semantic": embeddings_status(),
        "ffmpeg": bool(shutil.which("ffmpeg") and shutil.which("ffprobe")),
        "dataDir": str(DATA_DIR),
        "sync": SYNC_STATE,
        "jxd": import_state(),
    }


SOURCE_LABELS: dict[str, str] = {
    "remocn": "Remocn",
    "shotcraft": "video-shotcraft",
    "effects": "视频特效",
    "shots": "讲解镜头",
}


@app.get("/api/overview")
def api_overview() -> dict[str, Any]:
    with db() as conn:
        motion_total = conn.execute("SELECT COUNT(*) AS n FROM motions").fetchone()["n"]
        adopted = conn.execute("SELECT COUNT(*) AS n FROM motions WHERE status='adopted'").fetchone()["n"]
        collected = conn.execute("SELECT COUNT(*) AS n FROM collected_videos").fetchone()["n"]
        works = conn.execute("SELECT COUNT(*) AS n FROM works").fetchone()["n"]
        source_rows = conn.execute(
            "SELECT source, COUNT(*) AS n, SUM(CASE WHEN status='adopted' THEN 1 ELSE 0 END) AS adopted FROM motions GROUP BY source ORDER BY source"
        ).fetchall()
        platform_rows = conn.execute(
            "SELECT platform, platform_label, COUNT(*) AS n FROM collected_videos GROUP BY platform ORDER BY n DESC"
        ).fetchall()
        job_counts = {
            "active": conn.execute(
                "SELECT COUNT(*) AS n FROM download_jobs WHERE status IN ('queued','resolving','downloading','processing')"
            ).fetchone()["n"],
            "failed": conn.execute("SELECT COUNT(*) AS n FROM download_jobs WHERE status='failed'").fetchone()["n"],
        }
        recent_rows = conn.execute(
            "SELECT * FROM activity_log ORDER BY id DESC LIMIT 12"
        ).fetchall()
        day_rows = conn.execute(
            "SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM activity_log WHERE created_at >= ? GROUP BY day",
            ((datetime.now(timezone.utc) - timedelta(days=6)).date().isoformat(),),
        ).fetchall()
    day_counts = {row["day"]: row["n"] for row in day_rows}
    today = datetime.now(timezone.utc).date()
    trend = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        trend.append({"date": day.isoformat(), "label": day.strftime("%m/%d"), "count": day_counts.get(day.isoformat(), 0)})
    return {
        "counts": {
            "motionsTotal": motion_total,
            "motionsAdopted": adopted,
            "motionsCandidates": motion_total - adopted,
            "collected": collected,
            "works": works,
            "activeJobs": job_counts["active"],
            "failedJobs": job_counts["failed"],
            **library_counts(),
        },
        "sources": [
            {
                "key": row["source"],
                "label": SOURCE_LABELS.get(row["source"], row["source"]),
                "count": row["n"],
                "adopted": row["adopted"] or 0,
            }
            for row in source_rows
        ],
        "collectedByPlatform": [
            {"key": row["platform"], "label": row["platform_label"] or row["platform"], "count": row["n"]}
            for row in platform_rows
        ],
        "trend": trend,
        "recent": [
            {
                "id": row["id"],
                "kind": row["kind"],
                "action": row["action"],
                "actor": row["actor"],
                "targetId": row["target_id"],
                "message": row["message"],
                "meta": json_loads(row["meta_json"], {}),
                "createdAt": row["created_at"],
            }
            for row in recent_rows
        ],
        "semantic": embeddings_status(),
        "sync": SYNC_STATE,
        "jxd": import_state(),
    }


# ---------------------------------------------------------------------------
# Motions
# ---------------------------------------------------------------------------


@app.get("/api/motions")
def api_motions(
    q: str = "",
    source: str = "",
    category: str = "",
    status: str = Query("all", pattern="^(all|adopted|candidate)$"),
    vibe: str = "",
    limit: int = Query(24, ge=1, le=80),
    offset: int = Query(0, ge=0),
    x_pmh_actor: str | None = Header(default=None),
) -> dict[str, Any]:
    started = time.perf_counter()
    result = search_motions(
        q,
        source=source,
        category=category,
        status=status,
        vibe=vibe,
        limit=limit,
        offset=offset,
    )
    if actor_from(x_pmh_actor) == "agent":
        log_activity(
            "agent",
            "motion_search",
            actor="agent",
            message=f"检索动效：{q or '浏览素材'}",
            meta={
                "query": q,
                "source": source,
                "category": category,
                "status": status,
                "resultCount": result["total"],
                "elapsedMs": int((time.perf_counter() - started) * 1000),
            },
        )
    return result


@app.get("/api/motions/facets")
def api_motion_facets() -> dict[str, Any]:
    return motion_facets()


@app.post("/api/motions/sync")
def api_motion_sync(x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    if SYNC_STATE.get("running"):
        return {"started": False, "sync": SYNC_STATE}

    def target() -> None:
        try:
            run_sync(manage_state=True)
        except Exception:
            pass

    thread = threading.Thread(target=target, name="pmh-sync", daemon=True)
    thread.start()
    log_activity(
        "motion",
        "sync",
        actor=actor_from(x_pmh_actor),
        message="开始同步 Remocn 与 video-shotcraft 上游目录",
    )
    return {"started": True, "sync": SYNC_STATE}


@app.get("/api/motions/sync/status")
def api_motion_sync_status() -> dict[str, Any]:
    return SYNC_STATE


@app.get("/api/motions/{motion_id}")
def api_motion_detail(
    motion_id: str,
    include_adoption: bool = False,
    x_pmh_actor: str | None = Header(default=None),
) -> dict[str, Any]:
    item = get_motion(motion_id, include_adoption=include_adoption)
    if not item:
        raise _fail_not_found("动效素材")
    if actor_from(x_pmh_actor) == "agent":
        log_activity("agent", "motion_show", actor="agent", target_id=motion_id, message=f"查看动效：{item['title']}")
    return item


@app.post("/api/motions/{motion_id}/adopt")
def api_motion_adopt(motion_id: str, x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    try:
        return adopt_motion(motion_id)
    except KeyError as exc:
        raise _fail_not_found("动效素材") from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"收录失败：{exc}") from exc


@app.delete("/api/motions/{motion_id}/adopt")
def api_motion_unadopt(motion_id: str) -> dict[str, Any]:
    try:
        return unadopt_motion(motion_id)
    except KeyError as exc:
        raise _fail_not_found("动效素材") from exc


# ---------------------------------------------------------------------------
# Visual styles, fonts and sounds (imported from jxd-vibemotion-library)
# ---------------------------------------------------------------------------


@app.get("/api/styles/facets")
def api_style_facets() -> dict[str, Any]:
    return style_facets()


@app.get("/api/styles")
def api_styles(
    q: str = "",
    group: str = Query("", pattern="^(|all|atlas|palette)$"),
    category: str = "",
    limit: int = Query(24, ge=1, le=80),
    offset: int = Query(0, ge=0),
    x_pmh_actor: str | None = Header(default=None),
) -> dict[str, Any]:
    started = time.perf_counter()
    result = search_styles(q, group="" if group == "all" else group, category=category, limit=limit, offset=offset)
    if actor_from(x_pmh_actor) == "agent":
        log_activity(
            "agent",
            "style_search",
            actor="agent",
            message=f"检索视觉风格：{q or '浏览风格库'}",
            meta={
                "query": q,
                "group": group,
                "category": category,
                "resultCount": result["total"],
                "elapsedMs": int((time.perf_counter() - started) * 1000),
            },
        )
    return result


@app.get("/api/styles/{style_id}")
def api_style_detail(style_id: str, x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    item = get_style(style_id)
    if not item:
        raise _fail_not_found("视觉风格")
    if actor_from(x_pmh_actor) == "agent":
        log_activity("agent", "style_show", actor="agent", target_id=style_id, message=f"查看视觉风格：{item['title']}")
    return item


@app.get("/api/fonts/facets")
def api_font_facets() -> dict[str, Any]:
    return font_facets()


@app.get("/api/fonts")
def api_fonts(
    q: str = "",
    kind: str = Query("", pattern="^(|all|bundled|system)$"),
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    x_pmh_actor: str | None = Header(default=None),
) -> dict[str, Any]:
    result = search_fonts(q, kind="" if kind == "all" else kind, limit=limit, offset=offset)
    if actor_from(x_pmh_actor) == "agent":
        log_activity(
            "agent",
            "font_search",
            actor="agent",
            message=f"检索字体：{q or '浏览字体库'}",
            meta={"query": q, "kind": kind, "resultCount": result["total"]},
        )
    return result


@app.get("/api/fonts/{font_id}")
def api_font_detail(font_id: str, x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    item = get_font(font_id)
    if not item:
        raise _fail_not_found("字体")
    if actor_from(x_pmh_actor) == "agent":
        log_activity("agent", "font_show", actor="agent", target_id=font_id, message=f"查看字体：{item['family']}")
    return item


@app.get("/api/sounds/facets")
def api_sound_facets() -> dict[str, Any]:
    return sound_facets()


@app.get("/api/sounds")
def api_sounds(
    q: str = "",
    scope: str = Query("all", pattern="^(all|local|online)$"),
    origin: str = "",
    category: str = "",
    limit: int = Query(48, ge=1, le=200),
    offset: int = Query(0, ge=0),
    x_pmh_actor: str | None = Header(default=None),
) -> dict[str, Any]:
    result = search_sounds(q, scope=scope, origin=origin, category=category, limit=limit, offset=offset)
    if actor_from(x_pmh_actor) == "agent":
        log_activity(
            "agent",
            "sound_search",
            actor="agent",
            message=f"检索音效：{q or '浏览音效库'}",
            meta={"query": q, "scope": scope, "category": category, "resultCount": result["total"]},
        )
    return result


@app.get("/api/sounds/{sound_id}")
def api_sound_detail(sound_id: str, x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    item = get_sound(sound_id)
    if not item:
        raise _fail_not_found("音效")
    if actor_from(x_pmh_actor) == "agent":
        log_activity("agent", "sound_show", actor="agent", target_id=sound_id, message=f"查看音效：{item['titleZh'] or item['title']}")
    return item


# ---------------------------------------------------------------------------
# Collected reference videos
# ---------------------------------------------------------------------------


class DownloadRequest(BaseModel):
    text: str = ""
    urls: list[str] = Field(default_factory=list)


@app.post("/api/collected/download")
def api_collected_download(payload: DownloadRequest, x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    urls = extract_urls(payload.text or "")
    for url in payload.urls:
        candidate = extract_urls(url)
        if candidate:
            urls.extend(candidate)
        elif url.strip().startswith(("http://", "https://")):
            urls.append(url.strip())
    urls = list(dict.fromkeys(urls))
    if not urls:
        raise HTTPException(status_code=400, detail="没有识别到有效链接")
    jobs = download_manager.enqueue(urls)
    return {"jobs": jobs, "count": len(jobs)}


@app.get("/api/collected/jobs")
def api_collected_jobs(limit: int = Query(50, ge=1, le=200)) -> dict[str, Any]:
    return {"items": list_jobs(limit)}


@app.post("/api/collected/jobs/{job_id}/retry")
def api_collected_retry(job_id: str) -> dict[str, Any]:
    if not download_manager.retry(job_id):
        raise HTTPException(status_code=409, detail="任务当前无法重试")
    return {"ok": True, "jobId": job_id}


@app.get("/api/collected")
def api_collected_list(
    q: str = "",
    platform: str = "",
    tag: str = "",
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    x_pmh_actor: str | None = Header(default=None),
) -> dict[str, Any]:
    result = list_collected(q, platform=platform, tag=tag, limit=limit, offset=offset)
    if actor_from(x_pmh_actor) == "agent":
        log_activity(
            "agent",
            "reference_search",
            actor="agent",
            message=f"检索参考视频：{q or '浏览收集库'}",
            meta={"query": q, "platform": platform, "resultCount": result["total"]},
        )
    return result


@app.get("/api/collected/{video_id}")
def api_collected_detail(video_id: int, x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    item = get_collected(video_id, include_frames=True)
    if not item:
        raise _fail_not_found("收集的视频")
    if actor_from(x_pmh_actor) == "agent":
        log_activity("agent", "reference_show", actor="agent", target_id=str(video_id), message=f"查看参考视频：{item['title']}")
    return item


class CollectedUpdate(BaseModel):
    tags: list[str] | str | None = None
    notes: str | None = None
    title: str | None = None


@app.patch("/api/collected/{video_id}")
def api_collected_update(video_id: int, payload: CollectedUpdate) -> dict[str, Any]:
    tags = payload.tags
    if isinstance(tags, str):
        tags = [part.strip() for part in tags.replace("，", ",").split(",") if part.strip()]
    try:
        return update_collected(video_id, tags=tags, notes=payload.notes, title=payload.title)
    except KeyError as exc:
        raise _fail_not_found("收集的视频") from exc


class FrameRequest(BaseModel):
    count: int = Field(default=6, ge=1, le=12)
    timestamps: list[float] | None = None


@app.post("/api/collected/{video_id}/frames")
def api_collected_frames(
    video_id: int,
    payload: FrameRequest,
    x_pmh_actor: str | None = Header(default=None),
) -> dict[str, Any]:
    try:
        result = extract_collected_frames(video_id, count=payload.count, timestamps=payload.timestamps)
    except KeyError as exc:
        raise _fail_not_found("收集的视频") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"抽帧失败：{exc}") from exc
    if actor_from(x_pmh_actor) == "agent":
        log_activity(
            "agent",
            "reference_frames",
            actor="agent",
            target_id=str(video_id),
            message=f"为参考视频抽取 {len(result['frames'])} 张帧",
            meta={"timestamps": [frame["timestamp_seconds"] for frame in result["frames"]]},
        )
    return result


@app.delete("/api/collected/{video_id}")
def api_collected_delete(video_id: int) -> dict[str, Any]:
    if not delete_collected(video_id):
        raise _fail_not_found("收集的视频")
    return {"ok": True}


# ---------------------------------------------------------------------------
# Approved works
# ---------------------------------------------------------------------------


def _split_form_list(value: str | None) -> list[str]:
    if not value:
        return []
    return [part.strip() for part in value.replace("，", ",").split(",") if part.strip()]


@app.get("/api/works")
def api_works_list(
    q: str = "",
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    x_pmh_actor: str | None = Header(default=None),
) -> dict[str, Any]:
    result = list_works(q, limit=limit, offset=offset)
    if actor_from(x_pmh_actor) == "agent":
        log_activity(
            "agent",
            "works_search",
            actor="agent",
            message=f"检索作品：{q or '浏览作品'}",
            meta={"query": q, "resultCount": result["total"]},
        )
    return result


@app.get("/api/works/{work_id}")
def api_work_detail(work_id: int) -> dict[str, Any]:
    item = get_work(work_id)
    if not item:
        raise _fail_not_found("作品")
    return item


@app.post("/api/works")
async def api_works_upload(
    file: UploadFile = File(...),
    title: str = Form(...),
    description: str = Form(""),
    tags: str = Form(""),
    project: str = Form(""),
    tools: str = Form(""),
    models: str = Form(""),
    script: str = Form(""),
    prompt: str = Form(""),
    project_path: str = Form(""),
    motion_ids: str = Form(""),
) -> dict[str, Any]:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    suffix = Path(file.filename or "video.mp4").suffix.lower() or ".mp4"
    temp = TMP_DIR / f"work-upload-{uuid.uuid4().hex}{suffix}"
    try:
        with temp.open("wb") as out:
            shutil.copyfileobj(file.file, out, length=1024 * 1024)
    finally:
        await file.close()
    try:
        return publish_work(
            temp,
            title=title,
            published_by="manual",
            description=description,
            tags=_split_form_list(tags),
            project=project,
            tools=_split_form_list(tools),
            models=_split_form_list(models),
            script=script,
            prompt=prompt,
            project_path=project_path,
            motion_ids=_split_form_list(motion_ids),
            move_source=True,
        )
    except Exception as exc:
        temp.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=f"作品入库失败：{exc}") from exc


class WorkPublishRequest(BaseModel):
    path: str
    title: str
    description: str = ""
    tags: list[str] | str = Field(default_factory=list)
    project: str = ""
    tools: list[str] | str = Field(default_factory=list)
    models: list[str] | str = Field(default_factory=list)
    script: str = ""
    prompt: str = ""
    projectPath: str = ""
    motionIds: list[str] = Field(default_factory=list)
    confirmedByUser: bool = False


@app.post("/api/works/publish")
def api_works_publish(payload: WorkPublishRequest, x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    if not payload.confirmedByUser:
        raise HTTPException(
            status_code=403,
            detail="发布到“已上作品集”需要用户明确确认。只有用户明确表示满意并同意入库后，才能设置 confirmedByUser=true。",
        )
    actor = actor_from(x_pmh_actor)
    tags = payload.tags
    if isinstance(tags, str):
        tags = _split_form_list(tags)
    tools = payload.tools if isinstance(payload.tools, list) else _split_form_list(payload.tools)
    models = payload.models if isinstance(payload.models, list) else _split_form_list(payload.models)
    try:
        return publish_work(
            payload.path,
            title=payload.title,
            published_by="agent" if actor == "agent" else "manual",
            description=payload.description,
            tags=tags,
            project=payload.project,
            tools=tools,
            models=models,
            script=payload.script,
            prompt=payload.prompt,
            project_path=payload.projectPath,
            motion_ids=payload.motionIds,
            move_source=False,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"作品入库失败：{exc}") from exc


class WorkUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    tags: list[str] | str | None = None
    notes: str | None = None


@app.patch("/api/works/{work_id}")
def api_work_update(work_id: int, payload: WorkUpdate) -> dict[str, Any]:
    tags = payload.tags
    if isinstance(tags, str):
        tags = _split_form_list(tags)
    try:
        return update_work(
            work_id,
            title=payload.title,
            description=payload.description,
            tags=tags,
            notes=payload.notes,
        )
    except KeyError as exc:
        raise _fail_not_found("作品") from exc


@app.delete("/api/works/{work_id}")
def api_work_delete(work_id: int) -> dict[str, Any]:
    if not delete_work(work_id):
        raise _fail_not_found("作品")
    return {"ok": True}


# ---------------------------------------------------------------------------
# Downloader settings
# ---------------------------------------------------------------------------


class DownloaderSettings(BaseModel):
    cookieMode: str = "none"
    browser: str = "chrome"
    cookieText: str | None = None


def _write_netscape_cookie(text: str) -> None:
    raw = (text or "").strip()
    if not raw:
        return
    COOKIE_FILE.parent.mkdir(parents=True, exist_ok=True)
    if "\t" in raw or raw.startswith("# Netscape HTTP Cookie File"):
        COOKIE_FILE.write_text(raw + ("\n" if not raw.endswith("\n") else ""), encoding="utf-8")
    else:
        if raw.lower().startswith("cookie:"):
            raw = raw.split(":", 1)[1].strip()
        pairs = []
        for chunk in raw.replace("\n", ";").split(";"):
            if "=" in chunk:
                name, value = chunk.split("=", 1)
                name = name.strip()
                if name:
                    pairs.append((name, value.strip()))
        lines = ["# Netscape HTTP Cookie File", "# Saved locally by Personal Motion Hub"]
        for name, value in pairs:
            lines.append(f".douyin.com\tTRUE\t/\tTRUE\t0\t{name}\t{value}")
        COOKIE_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")
    try:
        COOKIE_FILE.chmod(0o600)
    except OSError:
        pass


@app.get("/api/settings/downloader")
def api_downloader_settings() -> dict[str, Any]:
    with db() as conn:
        settings = get_setting(conn, "downloader", {}) or {}
    return {
        "cookieMode": settings.get("cookieMode", "none"),
        "browser": settings.get("browser", "chrome"),
        "hasCookieFile": COOKIE_FILE.is_file() and COOKIE_FILE.stat().st_size > 0,
        "cookieFileUpdatedAt": (
            datetime.fromtimestamp(COOKIE_FILE.stat().st_mtime, timezone.utc).isoformat(timespec="seconds")
            if COOKIE_FILE.is_file()
            else None
        ),
    }


@app.put("/api/settings/downloader")
def api_downloader_settings_update(payload: DownloaderSettings) -> dict[str, Any]:
    if payload.cookieMode not in {"none", "file", "browser"}:
        raise HTTPException(status_code=400, detail="无效的 Cookie 模式")
    if payload.browser not in {"chrome", "safari", "edge", "firefox", "chromium", "brave"}:
        raise HTTPException(status_code=400, detail="不支持的浏览器")
    if payload.cookieText and payload.cookieText.strip():
        _write_netscape_cookie(payload.cookieText)
    with db() as conn:
        set_setting(
            conn,
            "downloader",
            {"cookieMode": payload.cookieMode, "browser": payload.browser},
        )
    log_activity("settings", "downloader", message=f"更新下载设置：Cookie 模式 {payload.cookieMode}")
    return api_downloader_settings()


# ---------------------------------------------------------------------------
# Media mounts and built frontend
# ---------------------------------------------------------------------------

for route, directory in [
    ("/media/upstream/remocn/thumbs", REMOCN_THUMB_DIR),
    ("/media/upstream/shotcraft/media", SHOTCRAFT_MEDIA_DIR),
    ("/media/upstream/shotcraft/posters", SHOTCRAFT_POSTER_DIR),
    ("/media/upstream/jxd", JXD_DIR),
    ("/media/collected", COLLECTED_DIR),
    ("/media/works", WORKS_DIR),
]:
    directory.mkdir(parents=True, exist_ok=True)
    app.mount(route, StaticFiles(directory=str(directory)), name=f"static-{route.strip('/').replace('/', '-')}")

WEB_DIST = Path(__file__).resolve().parents[1] / "web" / "dist"
if WEB_DIST.is_dir():
    app.mount("/", StaticFiles(directory=str(WEB_DIST), html=True), name="web")
else:
    @app.get("/")
    def root_placeholder() -> dict[str, Any]:
        return {
            "name": "Personal Motion Hub",
            "message": "Frontend is not built yet. Run pnpm build in web/.",
            "docs": "/docs",
        }
