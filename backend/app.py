from __future__ import annotations

import asyncio
import shutil
import threading
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import httpx
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool
from starlette.routing import Host, Route, Router

from .config import (
    COLLECTED_COVER_DIR,
    COLLECTED_DIR,
    COLLECTED_FRAME_DIR,
    COLLECTED_ORIGINAL_DIR,
    COLLECTED_PROXY_DIR,
    COOKIE_FILE,
    BGM_DIR,
    BGM_TMP_DIR,
    DATA_DIR,
    JXD_DIR,
    PORT,
    REMOCN_THUMB_DIR,
    SHOTCRAFT_MEDIA_DIR,
    SHOTCRAFT_POSTER_DIR,
    STUDIO_DIR,
    STUDIO_TMP_DIR,
    TMP_DIR,
    WORKS_COVER_DIR,
    WORKS_DIR,
    WORKS_ORIGINAL_DIR,
    WORKS_PROXY_DIR,
    ensure_dirs,
)
from .db import db, get_setting, init_db, json_dumps, json_loads, now_iso, set_setting
from .services.activity import log_activity
from .services.agent_studio import (
    cancel_turn,
    create_conversation,
    get_conversation,
    list_conversations,
    materialize_turn,
    start_turn,
)
from .services.background_music import (
    analyze_background_music,
    bgm_counts,
    create_background_music,
    delete_background_music,
    get_background_music,
    import_background_music_url,
    list_background_music,
    update_background_music,
)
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
from .services.music_generation import generate_background_music
from .services.motion_selection import audit_motion, refresh_motion_runtime_audit
from .services.motion_smoke import run_motion_smoke_render
from .services.platform_settings import platform_settings, update_music_generation
from .services.reference_analysis import analyze_reference_video
from .services.studio import (
    approve_project,
    cancel_render_job,
    create_project,
    delete_project,
    get_project,
    get_render_job,
    list_projects,
    recover_final_reviews,
    recover_render_jobs,
    save_output,
    start_render_job,
    studio_catalog,
    studio_counts,
    update_project,
)
from .services.works import delete_work, get_work, list_works, publish_work, update_work
from .services import hyperframes_worker
from .services import workspace as workspace_service
from .services import creation_categories, workspace_agent, workspace_chat, workspace_files, vibe_review

APP_VERSION = "0.14.0"


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    ensure_dirs()
    creation_categories.upgrade_builtin_vibe_prompt()
    refresh_motion_runtime_audit()
    recover_render_jobs()
    recover_final_reviews()
    workspace_service.recover_workspace_turns()
    workspace_service.recover_workspace_renders()
    workspace_service.recover_workspace_reviews()
    hyperframes_worker.ensure_sidecar_running()
    workspace_agent.start_reaper()
    download_manager.recover()
    try:
        yield
    finally:
        workspace_agent.shutdown_all()
        hyperframes_worker.shutdown_sidecar()


app = FastAPI(title="Personal Motion Hub", version=APP_VERSION, lifespan=lifespan)


async def _preview_host(request: Request) -> Response:
    """Only expose player resources on localhost. The UI and API live on 127.0.0.1."""
    path = request.url.path
    if not path.startswith(("/preview/", "/vendor/")):
        if path.startswith(("/api/", "/media/")):
            return Response(status_code=404)
        target = request.url.replace(hostname="127.0.0.1")
        return RedirectResponse(str(target), status_code=307)
    try:
        transport = await run_in_threadpool(hyperframes_worker.preview_transport)
    except RuntimeError:
        return Response("HyperFrames 尚未就绪", status_code=503)
    client = httpx.AsyncClient(transport=transport, trust_env=False)
    headers = {"range": request.headers["range"]} if "range" in request.headers else {}
    url = httpx.URL("http://pmh").copy_with(raw_path=request.scope["raw_path"])
    try:
        upstream = await client.send(client.build_request("GET", url, headers=headers), stream=True)
    except httpx.HTTPError:
        await client.aclose()
        return Response("HyperFrames 暂时不可用", status_code=503)
    forwarded = {
        k: v for k, v in upstream.headers.items()
        if k in {"content-type", "content-length", "cache-control", "content-range", "accept-ranges"}
    }

    async def close_stream() -> None:
        await upstream.aclose()
        await client.aclose()

    return StreamingResponse(upstream.aiter_raw(), status_code=upstream.status_code,
                             headers=forwarded, background=BackgroundTask(close_stream))


# Host routing keeps project scripts off the workbench origin on a single TCP port.
app.router.routes.insert(0, Host("localhost", app=Router(routes=[
    Route("/{path:path}", _preview_host, methods=["GET"]),
])))


@app.get("/preview/{path:path}", include_in_schema=False)
def preview_redirect(request: Request) -> RedirectResponse:
    return RedirectResponse(str(request.url.replace(hostname="localhost")), status_code=307)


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
    counts.update(bgm_counts())
    counts.update(studio_counts())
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
        studio_projects = conn.execute("SELECT COUNT(*) AS n FROM studio_projects").fetchone()["n"]
        studio_outputs = conn.execute("SELECT COUNT(*) AS n FROM studio_outputs").fetchone()["n"]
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
            "studioProjects": studio_projects,
            "studioOutputs": studio_outputs,
            **bgm_counts(),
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


@app.post("/api/motions/{motion_id}/runtime-audit")
def api_motion_runtime_audit(motion_id: str) -> dict[str, Any]:
    try:
        return audit_motion(motion_id)
    except KeyError as exc:
        raise _fail_not_found("动效素材") from exc


@app.post("/api/motions/{motion_id}/smoke-render")
def api_motion_smoke_render(motion_id: str) -> dict[str, Any]:
    try:
        return run_motion_smoke_render(motion_id)
    except KeyError as exc:
        raise _fail_not_found("动效素材") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"冒烟渲染失败：{exc}") from exc


@app.post("/api/motions/{motion_id}/adopt")
def api_motion_adopt(motion_id: str, x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    try:
        return adopt_motion(motion_id)
    except KeyError as exc:
        raise _fail_not_found("动效素材") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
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


@app.post("/api/collected/{video_id}/analyze")
def api_collected_analyze(video_id: int) -> dict[str, Any]:
    try:
        return analyze_reference_video(video_id)
    except KeyError as exc:
        raise _fail_not_found("收集的视频") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"参考视频分析失败：{exc}") from exc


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
    referenceMotionIds: list[str] = Field(default_factory=list)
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
# Motion Studio projects
# ---------------------------------------------------------------------------


class StudioProjectRequest(BaseModel):
    title: str = ""
    prompt: str = ""
    keyMessage: str = ""
    cta: str = ""
    recipeKey: str = ""
    aspectRatio: str = "16:9"
    width: int = Field(default=1280, ge=2, le=4096)
    height: int = Field(default=720, ge=2, le=4096)
    fps: int = Field(default=30, ge=1, le=60)
    durationSeconds: int = Field(default=15, ge=8, le=300)
    styleId: str = ""
    fontId: str = ""
    motionIds: list[str] = Field(default_factory=list)
    referenceMotionIds: list[str] = Field(default_factory=list)
    soundId: str = ""
    soundEnabled: bool = False
    bgmId: str = ""
    bgmEnabled: bool = False
    bgmVolume: float = Field(default=0.18, ge=0.03, le=0.6)
    referenceVideoIds: list[int] = Field(default_factory=list)
    referenceStyleSummary: str = ""


class StudioConversationRequest(BaseModel):
    providerId: str
    modelId: str
    title: str = "新创作"


class StudioTurnRequest(BaseModel):
    message: str = Field(min_length=1, max_length=20000)
    providerId: str
    modelId: str


class StudioApproveRequest(BaseModel):
    confirmedByUser: bool = False
    title: str = ""
    description: str = ""
    tags: list[str] = Field(default_factory=list)


class MusicGenerationSettingsRequest(BaseModel):
    endpoint: str = ""
    model: str = ""
    apiKey: str = ""
    timeoutSeconds: int = Field(default=300, ge=30, le=900)


class BackgroundMusicUrlRequest(BaseModel):
    url: str
    title: str = ""
    artist: str = ""
    tags: list[str] = Field(default_factory=list)
    notes: str = ""


class BackgroundMusicUpdateRequest(BaseModel):
    title: str | None = None
    artist: str | None = None
    tags: list[str] | None = None
    notes: str | None = None


class BackgroundMusicGenerateRequest(BaseModel):
    confirmedByUser: bool = False
    prompt: str
    durationSeconds: int = Field(default=30, ge=8, le=300)
    title: str = ""
    tags: list[str] = Field(default_factory=list)


@app.get("/api/settings")
def api_platform_settings() -> dict[str, Any]:
    return platform_settings()


@app.put("/api/settings/music-generation")
def api_music_generation_settings_update(
    payload: MusicGenerationSettingsRequest,
) -> dict[str, Any]:
    try:
        return update_music_generation(payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/bgm")
def api_background_music(
    q: str = "",
    origin: str = "",
    include_pending: bool = True,
    limit: int = Query(60, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> dict[str, Any]:
    return list_background_music(
        q,
        origin=origin,
        include_pending=include_pending,
        limit=limit,
        offset=offset,
    )


@app.get("/api/bgm/{item_id}")
def api_background_music_detail(item_id: str) -> dict[str, Any]:
    item = get_background_music(item_id, include_analysis=True)
    if not item:
        raise _fail_not_found("背景音乐")
    return item


@app.post("/api/bgm/{item_id}/analyze")
def api_background_music_analyze(item_id: str) -> dict[str, Any]:
    try:
        return analyze_background_music(item_id)
    except KeyError as exc:
        raise _fail_not_found("背景音乐") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"背景音乐分析失败：{exc}") from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=f"背景音乐分析失败：{exc}") from exc


@app.post("/api/bgm/upload")
async def api_background_music_upload(
    file: UploadFile = File(...),
    title: str = Form(""),
    artist: str = Form(""),
    tags: str = Form(""),
    notes: str = Form(""),
) -> dict[str, Any]:
    BGM_TMP_DIR.mkdir(parents=True, exist_ok=True)
    suffix = Path(file.filename or "audio.mp3").suffix.lower() or ".mp3"
    temporary = BGM_TMP_DIR / f"upload-{uuid.uuid4().hex}{suffix}"
    try:
        with temporary.open("wb") as output:
            shutil.copyfileobj(file.file, output, length=1024 * 1024)
        item = create_background_music(
            temporary,
            original_name=file.filename or temporary.name,
            title=title,
            artist=artist,
            tags=tags,
            notes=notes,
        )
        log_activity(
            "bgm",
            "upload",
            target_id=item["id"],
            message=f"背景音乐入库：{item['title']}",
        )
        return item
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        await file.close()
        temporary.unlink(missing_ok=True)


@app.post("/api/bgm/url")
def api_background_music_url(payload: BackgroundMusicUrlRequest) -> dict[str, Any]:
    try:
        item = import_background_music_url(
            payload.url,
            title=payload.title,
            artist=payload.artist,
            tags=payload.tags,
            notes=payload.notes,
        )
        log_activity(
            "bgm",
            "download",
            target_id=item["id"],
            message=f"背景音乐下载入库：{item['title']}",
        )
        return item
    except (ValueError, httpx.HTTPError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/bgm/generate")
def api_background_music_generate(
    payload: BackgroundMusicGenerateRequest,
) -> dict[str, Any]:
    try:
        return generate_background_music(
            confirmed_by_user=payload.confirmedByUser,
            prompt=payload.prompt,
            duration_seconds=payload.durationSeconds,
            title=payload.title,
            tags=payload.tags,
        )
    except (ValueError, httpx.HTTPError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.patch("/api/bgm/{item_id}")
def api_background_music_update(
    item_id: str,
    payload: BackgroundMusicUpdateRequest,
) -> dict[str, Any]:
    try:
        return update_background_music(
            item_id,
            {key: value for key, value in payload.model_dump().items() if value is not None},
        )
    except KeyError as exc:
        raise _fail_not_found("背景音乐") from exc


@app.delete("/api/bgm/{item_id}")
def api_background_music_delete(item_id: str) -> dict[str, Any]:
    try:
        deleted = delete_background_music(item_id)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if not deleted:
        raise _fail_not_found("背景音乐")
    return {"ok": True}


def legacy_read_only() -> None:
    raise HTTPException(status_code=410, detail="旧项目已归档，请从动效工作台转换为 HyperFrames 项目")


@app.get("/api/studio/catalog")
def api_studio_catalog() -> dict[str, Any]:
    return {
        **studio_catalog(),
        "projects": list_projects(limit=16)["items"],
    }


@app.get("/api/studio/providers")
def api_studio_providers() -> dict[str, Any]:
    agent = workspace_agent.session_status()
    return {"providers": [{
        "id":"codex-app-server", "label":"Codex App Server", "type":"app-server",
        "available":bool(agent["executable"]), "models":agent["models"],
    }]}


@app.get("/api/studio/conversations")
def api_studio_conversations(
    limit: int = Query(50, ge=1, le=100),
) -> dict[str, Any]:
    return list_conversations(limit=limit)


@app.post("/api/studio/conversations", dependencies=[Depends(legacy_read_only)])
def api_studio_conversation_create(payload: StudioConversationRequest) -> dict[str, Any]:
    try:
        return create_conversation(
            provider_id=payload.providerId,
            model_id=payload.modelId,
            title=payload.title,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Provider 不存在") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/studio/conversations/{conversation_id}")
def api_studio_conversation_detail(conversation_id: str) -> dict[str, Any]:
    conversation = get_conversation(conversation_id)
    if not conversation:
        raise _fail_not_found("创作会话")
    return conversation


@app.post("/api/studio/conversations/{conversation_id}/turns", dependencies=[Depends(legacy_read_only)])
def api_studio_conversation_turn(
    conversation_id: str,
    payload: StudioTurnRequest,
) -> dict[str, Any]:
    try:
        return start_turn(
            conversation_id,
            message=payload.message,
            provider_id=payload.providerId,
            model_id=payload.modelId,
        )
    except KeyError as exc:
        raise _fail_not_found("创作会话") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post(
    "/api/studio/conversations/{conversation_id}/turns/{turn_id}/cancel", dependencies=[Depends(legacy_read_only)]
)
def api_studio_conversation_cancel(
    conversation_id: str,
    turn_id: str,
) -> dict[str, Any]:
    try:
        return cancel_turn(conversation_id, turn_id)
    except KeyError as exc:
        raise _fail_not_found("创作回合") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post(
    "/api/studio/conversations/{conversation_id}/turns/{turn_id}/materialize", dependencies=[Depends(legacy_read_only)]
)
def api_studio_conversation_materialize(
    conversation_id: str,
    turn_id: str,
) -> dict[str, Any]:
    try:
        return materialize_turn(conversation_id, turn_id)
    except KeyError as exc:
        raise _fail_not_found("创作会话") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.get("/api/studio/projects")
def api_studio_projects(
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> dict[str, Any]:
    return list_projects(limit=limit, offset=offset)


@app.post("/api/studio/projects", dependencies=[Depends(legacy_read_only)])
def api_studio_project_create(
    payload: StudioProjectRequest,
    x_pmh_actor: str | None = Header(default=None),
) -> dict[str, Any]:
    if not payload.prompt.strip() and not payload.keyMessage.strip():
        raise HTTPException(status_code=400, detail="请先描述要做的动效")
    try:
        return create_project(payload.model_dump(), actor=actor_from(x_pmh_actor))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/studio/projects/{project_id}")
def api_studio_project_detail(project_id: str) -> dict[str, Any]:
    item = get_project(project_id)
    if not item:
        raise _fail_not_found("动效项目")
    return item


@app.post("/api/studio/projects/{project_id}/approve", dependencies=[Depends(legacy_read_only)])
def api_studio_project_approve(
    project_id: str,
    payload: StudioApproveRequest,
) -> dict[str, Any]:
    try:
        return approve_project(
            project_id,
            confirmed_by_user=payload.confirmedByUser,
            title=payload.title,
            description=payload.description,
            tags=payload.tags,
        )
    except KeyError as exc:
        raise _fail_not_found("动效项目") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.put("/api/studio/projects/{project_id}", dependencies=[Depends(legacy_read_only)])
def api_studio_project_update(
    project_id: str,
    payload: StudioProjectRequest,
    x_pmh_actor: str | None = Header(default=None),
) -> dict[str, Any]:
    if not payload.prompt.strip() and not payload.keyMessage.strip():
        raise HTTPException(status_code=400, detail="请先描述要做的动效")
    try:
        return update_project(project_id, payload.model_dump(), actor=actor_from(x_pmh_actor))
    except KeyError as exc:
        raise _fail_not_found("动效项目") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/studio/projects/{project_id}/render", dependencies=[Depends(legacy_read_only)])
def api_studio_project_render(project_id: str) -> dict[str, Any]:
    try:
        return start_render_job(project_id)
    except KeyError as exc:
        raise _fail_not_found("动效项目") from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/studio/projects/{project_id}/render")
def api_studio_project_render_status(project_id: str) -> dict[str, Any]:
    if not get_project(project_id):
        raise _fail_not_found("动效项目")
    job = get_render_job(project_id)
    if not job:
        raise _fail_not_found("渲染任务")
    return job


@app.post("/api/studio/projects/{project_id}/render/cancel", dependencies=[Depends(legacy_read_only)])
def api_studio_project_render_cancel(project_id: str) -> dict[str, Any]:
    try:
        return cancel_render_job(project_id)
    except KeyError as exc:
        raise _fail_not_found("渲染任务") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/api/studio/projects/{project_id}/outputs", dependencies=[Depends(legacy_read_only)])
async def api_studio_project_output(
    project_id: str,
    file: UploadFile = File(...),
) -> dict[str, Any]:
    if not get_project(project_id):
        raise _fail_not_found("动效项目")
    STUDIO_TMP_DIR.mkdir(parents=True, exist_ok=True)
    suffix = Path(file.filename or "composition.webm").suffix.lower() or ".webm"
    temporary = STUDIO_TMP_DIR / f"recording-{uuid.uuid4().hex}{suffix}"
    try:
        with temporary.open("wb") as out:
            shutil.copyfileobj(file.file, out, length=1024 * 1024)
        if temporary.stat().st_size == 0:
            raise ValueError("录制文件为空")
        return save_output(project_id, temporary, source_name=file.filename or temporary.name)
    except KeyError as exc:
        raise _fail_not_found("动效项目") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"MP4 导出失败：{exc}") from exc
    finally:
        await file.close()
        temporary.unlink(missing_ok=True)


@app.delete("/api/studio/projects/{project_id}", dependencies=[Depends(legacy_read_only)])
def api_studio_project_delete(
    project_id: str,
    x_pmh_actor: str | None = Header(default=None),
) -> dict[str, Any]:
    try:
        deleted = delete_project(project_id, actor=actor_from(x_pmh_actor))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if not deleted:
        raise _fail_not_found("动效项目")
    return {"ok": True}


# ---------------------------------------------------------------------------
# Downloader settings
# ---------------------------------------------------------------------------


# ---------------------------------------------------------------------------
# Workspace-based HyperFrames workbench
# ---------------------------------------------------------------------------


class WorkspaceReferenceRequest(BaseModel):
    videoId: int | None = None
    url: str = ""
    filePath: str = ""


class WorkspaceVideoSpec(BaseModel):
    width: int = 1920
    height: int = 1080
    fps: int = 30
    durationMode: str = "fixed"
    durationSeconds: float | None = 10


class WorkspaceCreateRequest(WorkspaceVideoSpec):
    categoryId: str = creation_categories.GENERAL
    title: str = ""
    prompt: str = ""
    permission: str = ""
    modelId: str = ""
    reference: WorkspaceReferenceRequest | None = None


class WorkspaceUpdateRequest(BaseModel):
    archived: bool | None = None
    categoryId: str | None = None
    title: str | None = None
    permission: str | None = None
    modelId: str | None = None
    videoSpec: WorkspaceVideoSpec | None = None


class WorkspaceTurnRequest(BaseModel):
    sampleRevision: str = ""
    message: str = Field(min_length=1, max_length=20000)
    permission: str | None = None
    modelId: str | None = None
    attachments: dict[str, Any] = Field(default_factory=dict)
    dispatch: str = "start"
    turnId: str = ""


class WorkspaceApprovalRequest(BaseModel):
    decision: str = "decline"
    response: dict[str, Any] = Field(default_factory=dict)


class QueueAction(BaseModel):
    action: str
    turnId: str = ""
    message: str = Field(default="", max_length=20000)


class FrameRequest(BaseModel):
    revision: str
    time: float = Field(ge=0, le=86400)
    x: float | None = Field(default=None, ge=0, le=1)
    y: float | None = Field(default=None, ge=0, le=1)


class WorkspaceVariablesRequest(BaseModel):
    values: dict[str, Any] = Field(default_factory=dict)


class WorkspaceRenderRequest(BaseModel):
    kind: str = "final"
    quality: str = "looks"
    variables: dict[str, Any] = Field(default_factory=dict)
    fps: int | None = None
    resolution: str | None = None


class WorkspaceApproveRequest(BaseModel):
    confirmedByUser: bool = False
    title: str = ""
    description: str = ""
    tags: list[str] = Field(default_factory=list)
    renderId: str | None = None


class WorkspaceSettingsRequest(BaseModel):
    projectsRoot: str = ""
    model_config = {"extra": "forbid"}


class CategoryCreateRequest(BaseModel):
    name: str
    prompt: str
    model_config = {"extra": "forbid"}


class CategoryUpdateRequest(BaseModel):
    version: int = Field(ge=1)
    name: str | None = None
    prompt: str | None = None
    archived: bool | None = None
    reset: bool = False
    model_config = {"extra": "forbid"}


def _category_editor(x_pmh_actor: str | None = Header(default=None)) -> None:
    if actor_from(x_pmh_actor) != "user":
        raise HTTPException(403, "只有用户可以管理创作分类")


@app.get("/api/workspaces/categories")
def api_categories():
    return {"items": creation_categories.catalog()}


@app.get("/api/workspaces/categories/{category_id}")
def api_category(category_id: str, version: int | None = Query(default=None, ge=1)):
    try:
        return creation_categories.detail(category_id, version)
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc


@app.post("/api/workspaces/categories", dependencies=[Depends(_category_editor)])
def api_category_create(payload: CategoryCreateRequest):
    try:
        return creation_categories.create(**payload.model_dump())
    except (ValueError, OSError) as exc:
        raise HTTPException(400, str(exc)) from exc


@app.patch("/api/workspaces/categories/{category_id}", dependencies=[Depends(_category_editor)])
def api_category_update(category_id: str, payload: CategoryUpdateRequest):
    try:
        return creation_categories.update(category_id, **payload.model_dump())
    except (ValueError, OSError) as exc:
        raise HTTPException(409, str(exc)) from exc


@app.delete("/api/workspaces/categories/{category_id}", dependencies=[Depends(_category_editor)])
def api_category_delete(category_id: str):
    try:
        creation_categories.delete(category_id)
        return {"ok": True}
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.get("/api/workspaces/settings")
def api_workspace_settings() -> dict[str, Any]:
    return {
        **workspace_service.workspace_settings(),
        "sidecar": hyperframes_worker.sidecar_status(),
        "skill": workspace_service.skill_install_status(),
        "agent": workspace_agent.session_status(),
    }


@app.put("/api/workspaces/settings")
def api_workspace_settings_update(payload: WorkspaceSettingsRequest) -> dict[str, Any]:
    try:
        return {
            **workspace_service.save_workspace_settings(payload.model_dump(exclude_unset=True)),
            "sidecar": hyperframes_worker.sidecar_status(),
            "agent": workspace_agent.session_status(),
            "skill": workspace_service.skill_install_status(),
        }
    except (ValueError, OSError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/workspaces/skill/install")
def api_workspace_skill_install() -> dict[str, Any]:
    try:
        return workspace_service.install_skill()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/workspaces/sidecar")
def api_workspace_sidecar() -> dict[str, Any]:
    return hyperframes_worker.sidecar_status()


@app.get("/api/workspaces/agent")
def api_workspace_agent() -> dict[str, Any]:
    return workspace_agent.session_status()


class CodexConnectionRequest(BaseModel):
    model_config = {"extra": "forbid"}
    name: str = Field(min_length=1, max_length=80)
    command: str = ""
    home: str = ""
    activate: bool = False


@app.post("/api/workspaces/agent/connections")
def api_codex_connection_create(payload: CodexConnectionRequest):
    return api_codex_connection_save(None, payload)


@app.put("/api/workspaces/agent/connections/{connection_id}")
def api_codex_connection_save(connection_id: str | None, payload: CodexConnectionRequest):
    try:
        return workspace_agent.save_connection(**payload.model_dump(), connection_id=connection_id)
    except (ValueError,OSError) as exc:
        raise HTTPException(400,str(exc)) from exc


@app.post("/api/workspaces/agent/connections/{connection_id}/activate")
def api_codex_connection_activate(connection_id: str):
    try:
        return workspace_agent.activate_connection(connection_id)
    except ValueError as exc:
        raise HTTPException(400,str(exc)) from exc


@app.post("/api/workspaces/reference-upload")
async def api_workspace_reference_upload(file: UploadFile = File(...)) -> dict[str, Any]:
    suffix = Path(file.filename or "reference.mp4").suffix.lower() or ".mp4"
    if suffix not in {".mp4", ".mov", ".m4v", ".webm", ".mkv"}:
        raise HTTPException(status_code=400, detail="仅支持视频文件作为参考")
    target_dir = DATA_DIR / "tmp" / "workspace-reference"
    target_dir.mkdir(parents=True, exist_ok=True)
    target = target_dir / f"{uuid.uuid4().hex}{suffix}"
    try:
        with target.open("wb") as output:
            shutil.copyfileobj(file.file, output, length=1024 * 1024)
        if target.stat().st_size == 0:
            raise ValueError("参考视频为空")
        return {"filePath": str(target), "name": file.filename or target.name}
    except ValueError as exc:
        target.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        await file.close()


@app.get("/api/workspaces")
def api_workspaces_list(
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> dict[str, Any]:
    return workspace_service.list_workspaces(limit=limit, offset=offset)


@app.get("/api/workspaces/history")
def api_workspace_history(
    q: str = Query("", max_length=200), offset: int = Query(0, ge=0),
    limit: int = Query(30, ge=1, le=100), archived: bool | None = None,
) -> dict[str, Any]:
    return workspace_service.conversation_history(q, offset, limit, archived)


@app.post("/api/workspaces")
def api_workspace_create(payload: WorkspaceCreateRequest) -> dict[str, Any]:
    data = payload.model_dump(exclude_unset=True)
    reference = data.get("reference") or {}
    if reference.get("filePath"):
        upload = Path(reference["filePath"]).resolve()
        if upload.parent != (DATA_DIR / "tmp" / "workspace-reference").resolve() or not upload.is_file():
            raise HTTPException(status_code=400, detail="请先上传参考视频")
    if not any(reference.get(key) for key in ("videoId", "url", "filePath")):
        data["reference"] = None
    try:
        return workspace_service.create_workspace(data)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/workspaces/{project_id}")
def api_workspace_detail(project_id: str) -> dict[str, Any]:
    item = workspace_service.get_workspace(project_id)
    if not item:
        raise _fail_not_found("动效工作区")
    return item


@app.patch("/api/workspaces/{project_id}")
def api_workspace_update(project_id: str, payload: WorkspaceUpdateRequest,
                         x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    if payload.archived is not None and actor_from(x_pmh_actor) != "user":
        raise HTTPException(status_code=403, detail="只有用户可以归档或恢复对话")
    if payload.categoryId is not None and actor_from(x_pmh_actor) != "user":
        raise HTTPException(status_code=403, detail="只有用户可以切换创作分类")
    if payload.videoSpec is not None and actor_from(x_pmh_actor) != "user":
        raise HTTPException(status_code=403, detail="只有用户可以修改视频规格")
    try:
        return workspace_service.update_workspace(
            project_id, {key: value for key, value in payload.model_dump().items() if value is not None}
        )
    except KeyError as exc:
        raise _fail_not_found("动效工作区") from exc
    except (ValueError, OSError) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.delete("/api/workspaces/{project_id}")
def api_workspace_delete(project_id: str) -> dict[str, Any]:
    try:
        if not workspace_service.delete_workspace(project_id):
            raise _fail_not_found("动效工作区")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {"ok": True}


@app.post("/api/workspaces/{project_id}/turns")
def api_workspace_turn(project_id: str, payload: WorkspaceTurnRequest,
                       x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    if payload.sampleRevision and (payload.dispatch != "start" or actor_from(x_pmh_actor) != "user"):
        raise HTTPException(403, "请由用户确认当前样片后继续")
    if payload.dispatch == "recover" and actor_from(x_pmh_actor) != "user":
        raise HTTPException(403, "请由用户重新连接并继续")
    try:
        if payload.dispatch == "queue":
            return workspace_chat.enqueue(project_id,payload.model_dump(exclude={"turnId","dispatch"}))
        if payload.dispatch == "steer":
            workspace_agent.steer_turn(project_id, payload.turnId, payload.message, payload.attachments)
            return workspace_service.get_workspace(project_id)
        if payload.dispatch == "recover" and not payload.turnId:
            raise ValueError("请指定需要继续的回合")
        if payload.dispatch not in {"start", "recover"}:
            raise ValueError("未知发送方式")
        return workspace_service.start_workspace_turn(
            project_id,
            message=payload.message,
            permission=payload.permission,
            model_id=payload.modelId,
            attachments=payload.attachments,
            sample_revision=payload.sampleRevision,
            recover_turn_id=payload.turnId if payload.dispatch == "recover" else "",
        )
    except KeyError as exc:
        raise _fail_not_found("动效工作区") from exc
    except (ValueError, RuntimeError, OSError) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/api/workspaces/{project_id}/turns/{turn_id}/cancel")
def api_workspace_turn_cancel(project_id: str, turn_id: str) -> dict[str, Any]:
    try:
        return workspace_agent.cancel_turn(project_id, turn_id)
    except KeyError as exc:
        raise _fail_not_found("回合") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/api/workspaces/{project_id}/approvals/{approval_id}")
def api_workspace_approval(project_id: str, approval_id: str, payload: WorkspaceApprovalRequest) -> dict[str, Any]:
    try:
        return workspace_service.resolve_approval(approval_id, payload.decision, project_id, payload.response)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except KeyError as exc:
        raise _fail_not_found("审批") from exc


@app.get("/api/workspaces/{project_id}/events")
def api_workspace_events(project_id: str, after: int = Query(0, ge=0)) -> dict[str, Any]:
    with db() as conn:
        if not conn.execute("SELECT 1 FROM workspaces WHERE id=?", (project_id,)).fetchone():
            raise _fail_not_found("动效工作区")
        active = conn.execute("SELECT id FROM workspace_turns WHERE project_id=? AND status IN ('queued','running')", (project_id,)).fetchone()
        rows = conn.execute(
            """
            SELECT e.* FROM workspace_turn_events e
            JOIN workspace_turns t ON t.id=e.turn_id
            WHERE t.project_id=? AND e.id>?
            ORDER BY e.id LIMIT 500
            """,
            (project_id, after),
        ).fetchall()
    return {
        "running": bool(active),
        "items": [
            {
                "id": row["id"],
                "turnId": row["turn_id"],
                "seq": row["seq"],
                "type": row["event_type"],
                "payload": json_loads(row["payload_json"], {}),
                "createdAt": row["created_at"],
            }
            for row in rows
        ]
    }


@app.websocket("/api/workspaces/{project_id}/stream")
async def workspace_stream(socket: WebSocket, project_id: str, after: int = 0):
    if socket.headers.get("origin") not in {None, f"http://127.0.0.1:{PORT}"}:
        await socket.close(code=1008)
        return
    if not await run_in_threadpool(workspace_service.current_revision, project_id):
        await socket.close(code=1008)
        return
    await socket.accept()
    entry = workspace_chat.subscribe(project_id)
    _, signal = entry
    # Read from the durable journal, including events produced before the upgrade.
    # A slow client only holds a wake-up flag rather than a second unbounded queue.
    disconnect = asyncio.create_task(socket.receive())
    try:
        while not disconnect.done():
            signal.clear()
            data = await run_in_threadpool(api_workspace_events,project_id,after)
            await socket.send_json(data)
            if data["items"]:
                after = data["items"][-1]["id"]
                if len(data["items"]) == 500:
                    continue
            wake = asyncio.create_task(signal.wait())
            try:
                await asyncio.wait([disconnect,wake],timeout=20,return_when=asyncio.FIRST_COMPLETED)
            finally:
                wake.cancel()
    except (WebSocketDisconnect, OSError, HTTPException):
        pass
    finally:
        disconnect.cancel()
        workspace_chat.unsubscribe(project_id, entry)


@app.get("/api/workspaces/skills/catalog")
def skill_catalog():
    return {"skills": sorted(workspace_chat.skills())}


@app.get("/api/workspaces/{project_id}/context")
def workspace_context(project_id: str):
    try:
        return workspace_chat.context_catalog(project_id)
    except KeyError as exc:
        raise _fail_not_found("项目") from exc


@app.post("/api/workspaces/{project_id}/queue/{entry_id}")
def update_queue(project_id: str, entry_id: str, payload: QueueAction):
    try:
        return workspace_chat.change_queue(project_id,entry_id,payload.action,payload.message,payload.turnId)
    except KeyError as exc:
        raise _fail_not_found("排队消息") from exc
    except (ValueError,RuntimeError,OSError) as exc:
        raise HTTPException(409,str(exc)) from exc


@app.post("/api/workspaces/{project_id}/attachments")
def add_attachment(project_id: str, file: UploadFile = File(...)):
    try:
        return workspace_chat.upload(project_id,file.filename or "attachment",file.file)
    except KeyError as exc:
        raise _fail_not_found("项目") from exc
    except (ValueError,OSError) as exc:
        raise HTTPException(400,str(exc)) from exc


@app.get("/api/workspaces/{project_id}/attachments/{name}")
def get_attachment(project_id: str, name: str):
    try:
        info = workspace_chat.attachment_info(project_id,name)
        path = workspace_chat.attachment_path(project_id,name)
        return FileResponse(path, filename=info["name"], content_disposition_type="inline" if info["image"] else "attachment",
                            headers={"X-Content-Type-Options":"nosniff"})
    except (KeyError,ValueError) as exc:
        raise _fail_not_found("附件") from exc


@app.post("/api/workspaces/{project_id}/frame")
def capture_frame(project_id: str, payload: FrameRequest):
    try:
        return workspace_chat.frame(project_id,payload.revision,payload.time,payload.x,payload.y)
    except KeyError as exc:
        raise _fail_not_found("版本") from exc
    except (ValueError,RuntimeError,OSError,httpx.HTTPError) as exc:
        raise HTTPException(409,str(exc)) from exc


@app.post("/api/workspaces/{project_id}/fork/{turn_id}")
def fork_workspace(project_id: str, turn_id: str):
    try:
        return workspace_chat.fork_project(project_id,turn_id)
    except KeyError as exc:
        raise _fail_not_found("项目") from exc
    except (ValueError,OSError) as exc:
        raise HTTPException(409,str(exc)) from exc


@app.get("/api/workspaces/{project_id}/file-diff")
def workspace_file_diff(project_id: str, before: str, after: str, path: str):
    try:
        return workspace_chat.file_diff(project_id,before,after,path)
    except KeyError as exc:
        raise _fail_not_found("版本") from exc
    except (ValueError,OSError) as exc:
        raise HTTPException(409,str(exc)) from exc


@app.post("/api/workspaces/{project_id}/revisions/{revision_id}/restore")
def api_workspace_restore(project_id: str, revision_id: str) -> dict[str, Any]:
    try:
        revision = workspace_service.restore_revision(project_id, revision_id)
        workspace_service.queue_checks(project_id, revision["id"])
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except KeyError as exc:
        raise _fail_not_found("版本") from exc
    item = workspace_service.get_workspace(project_id)
    return {"revision": revision, "workspace": item}


@app.get("/api/workspaces/{project_id}/diff")
def api_workspace_diff(project_id: str, from_revision: str = Query(alias="from"), to_revision: str = Query(alias="to")) -> dict[str, Any]:
    if not workspace_service.get_workspace(project_id):
        raise _fail_not_found("动效工作区")
    try:
        return workspace_service.workspace_diff(project_id, from_revision, to_revision)
    except KeyError as exc:
        raise _fail_not_found("版本") from exc


@app.put("/api/workspaces/{project_id}/variables")
def api_workspace_variables(project_id: str, payload: WorkspaceVariablesRequest) -> dict[str, Any]:
    if not workspace_service.get_workspace(project_id):
        raise _fail_not_found("动效工作区")
    try:
        result = workspace_service.save_variables(project_id, payload.values)
        if not result["revision"].get("unchanged"):
            workspace_service.queue_checks(project_id, result["revision"]["id"])
        return result
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/api/workspaces/{project_id}/render")
def api_workspace_render(project_id: str, payload: WorkspaceRenderRequest) -> dict[str, Any]:
    try:
        return workspace_service.start_workspace_render(
            project_id,
            kind=payload.kind,
            quality=payload.quality,
            variables=payload.variables,
            fps=payload.fps,
            resolution=payload.resolution,
        )
    except KeyError as exc:
        raise _fail_not_found("动效工作区") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/workspaces/{project_id}/render")
def api_workspace_render_status(project_id: str) -> dict[str, Any]:
    if not workspace_service.get_workspace(project_id):
        raise _fail_not_found("动效工作区")
    render = workspace_service.latest_render(project_id)
    if not render:
        raise _fail_not_found("渲染任务")
    return workspace_service._render_dict(render)


@app.post("/api/workspaces/{project_id}/render/cancel")
def api_workspace_render_cancel(project_id: str) -> dict[str, Any]:
    try:
        return workspace_service.cancel_workspace_render(project_id)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


def _workspace_file_response(path_value: str | None, media_type: str | None = None) -> FileResponse:
    if not path_value or not Path(path_value).is_file():
        raise _fail_not_found("文件")
    return FileResponse(path_value, media_type=media_type)


@app.get("/api/workspaces/{project_id}/renders/{render_id}/video")
def api_workspace_render_video(project_id: str, render_id: str) -> FileResponse:
    render = workspace_service.get_render(project_id, render_id)
    if not render:
        raise _fail_not_found("成片")
    return _workspace_file_response(render.get("output_path"), "video/mp4")


@app.get("/api/workspaces/{project_id}/renders/{render_id}/cover")
def api_workspace_render_cover(project_id: str, render_id: str) -> FileResponse:
    render = workspace_service.get_render(project_id, render_id)
    if not render:
        raise _fail_not_found("封面")
    return _workspace_file_response(render.get("cover_path"), "image/jpeg")


class VibeDrop(BaseModel):
    second: float = Field(ge=0, allow_inf_nan=False)
    note: str = Field("", max_length=200)


class VibeFeedback(BaseModel):
    model_config = {"extra": "forbid", "allow_inf_nan": False}
    revision: str
    platform: str = Field(min_length=1, max_length=48)
    period: str = Field(min_length=1, max_length=80)
    views: int | None = Field(None, ge=0, le=10**12)
    favorites: int | None = Field(None, ge=0, le=10**12)
    shares: int | None = Field(None, ge=0, le=10**12)
    completion: float | None = Field(None, ge=0, le=100)
    averageSeconds: float | None = Field(None, ge=0, le=86400)
    drops: list[VibeDrop] = Field(default_factory=list, max_length=80)
    lesson: str = Field("", max_length=400)


@app.get("/api/workspaces/{project_id}/storyboard")
def api_storyboard(project_id: str, revision: str | None = None, subtitles: bool = False):
    try:
        board = vibe_review.detail(project_id, revision)
    except KeyError as exc:
        raise _fail_not_found("Vibe 工程版本") from exc
    if subtitles:
        return Response(vibe_review.srt(board["shots"], board["fps"]), media_type="application/x-subrip",
                        headers={"Content-Disposition": f'attachment; filename="{board["revision"]}.srt"'})
    return board


@app.post("/api/workspaces/{project_id}/storyboard/check", dependencies=[Depends(_category_editor)])
def api_check_storyboard(project_id: str, revision: str):
    try:
        return workspace_service.recheck_storyboard(project_id, revision)
    except KeyError as exc:
        raise _fail_not_found("工程版本") from exc
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.put("/api/workspaces/{project_id}/storyboard/feedback", dependencies=[Depends(_category_editor)])
def api_save_feedback(project_id: str, payload: VibeFeedback):
    try:
        return {"items": workspace_service.save_vibe_feedback(project_id, payload.model_dump())}
    except KeyError as exc:
        raise _fail_not_found("工程版本") from exc
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.get("/api/workspaces/{project_id}/files")
def workspace_output_files(project_id: str):
    try:
        return {"items": workspace_files.list_files(project_id)}
    except KeyError as exc:
        raise _fail_not_found("工作区") from exc


@app.get("/api/workspaces/{project_id}/file")
def workspace_output_file(project_id: str, path: str, text: bool = False):
    """Never execute a project file on the workbench origin. HTML uses the preview host."""
    try:
        file = workspace_files.file_path(project_id, path)
        if text:
            limit = 512 * 1024
            with file.open("rb") as handle:
                data = handle.read(limit + 1)
            if b"\x00" in data:
                raise HTTPException(415, "该文件不支持文本预览")
            return {"text": data[:limit].decode("utf-8-sig", errors="replace"), "truncated": len(data) > limit}
        return FileResponse(
            file, media_type="application/octet-stream", filename=file.name,
            headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"},
        )
    except (KeyError, OSError, ValueError) as exc:
        raise _fail_not_found("工作区文件") from exc


@app.get("/api/workspaces/{project_id}/artifacts/{artifact_id}")
def api_workspace_artifact(project_id: str, artifact_id: int) -> FileResponse:
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM workspace_artifacts WHERE id=? AND project_id=?", (artifact_id, project_id)
        ).fetchone()
    if not row:
        raise _fail_not_found("产物")
    if not row["path"]:
        return JSONResponse(json_loads(row["meta_json"], {}))
    return _workspace_file_response(row["path"])


@app.get("/api/workspaces/{project_id}/reference/frames/{name}")
def api_workspace_reference_frame(project_id: str, name: str) -> FileResponse:
    if not workspace_service.get_workspace(project_id):
        raise _fail_not_found("动效工作区")
    directory = workspace_service.project_dir(project_id) / "reference" / "frames"
    target = (directory / name).resolve()
    if not target.is_file() or not target.is_relative_to(directory.resolve()):
        raise _fail_not_found("参考帧")
    return FileResponse(target)


@app.post("/api/workspaces/{project_id}/approve")
def api_workspace_approve(project_id: str, payload: WorkspaceApproveRequest,
                          x_pmh_actor: str | None = Header(default=None)) -> dict[str, Any]:
    if actor_from(x_pmh_actor) != "user":
        raise HTTPException(status_code=403, detail="请由用户在工作台确认满意并收录")
    try:
        return workspace_service.approve_workspace(
            project_id,
            confirmed_by_user=payload.confirmedByUser,
            title=payload.title,
            description=payload.description,
            tags=payload.tags,
            render_id=payload.renderId,
        )
    except KeyError as exc:
        raise _fail_not_found("动效工作区") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/api/workspaces/convert/{old_project_id}")
def api_workspace_convert_old(old_project_id: str) -> dict[str, Any]:
    try:
        project = workspace_service.convert_old_studio_project(old_project_id)
        workspace_service.queue_checks(project["id"], project["currentRevision"])
        return project
    except KeyError as exc:
        raise _fail_not_found("旧项目") from exc


@app.get("/api/studio/legacy/projects")
def api_workspace_old_studio() -> dict[str, Any]:
    return list_projects(limit=100)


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
    ("/media/studio", STUDIO_DIR),
    ("/media/bgm", BGM_DIR),
]:
    directory.mkdir(parents=True, exist_ok=True)
    app.mount(route, StaticFiles(directory=str(directory)), name=f"static-{route.strip('/').replace('/', '-')}")

WEB_DIST = Path(__file__).resolve().parents[1] / "web" / "dist"
if WEB_DIST.is_dir():
    ASSET_DIR = WEB_DIST / "assets"
    if ASSET_DIR.is_dir():
        app.mount("/assets", StaticFiles(directory=str(ASSET_DIR)), name="web-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa_fallback(full_path: str) -> FileResponse:
        if full_path.startswith(("api/", "media/")):
            raise HTTPException(status_code=404, detail="Not Found")
        candidate = (WEB_DIST / full_path).resolve()
        if candidate.is_file() and candidate.is_relative_to(WEB_DIST.resolve()):
            return FileResponse(candidate)
        return FileResponse(WEB_DIST / "index.html")
else:
    @app.get("/")
    def root_placeholder() -> dict[str, Any]:
        return {
            "name": "Personal Motion Hub",
            "message": "Frontend is not built yet. Run pnpm build in web/.",
            "docs": "/docs",
        }
