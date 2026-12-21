from __future__ import annotations

import queue
import re
import shutil
import threading
import uuid
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import yt_dlp

from ..config import (
    COLLECTED_COVER_DIR,
    COLLECTED_ORIGINAL_DIR,
    COLLECTED_PROXY_DIR,
    COOKIE_FILE,
    TMP_DIR,
    ensure_dirs,
)
from ..db import db, get_setting, json_dumps, now_iso
from .activity import log_activity
from .media import MediaError, make_cover, make_proxy, probe_video

URL_RE = re.compile(r"https?://[^\s<>'\"，。！？、；：）】》]+", re.IGNORECASE)
BARE_DOUYIN_RE = re.compile(r"(?<![/\w])(?:v\.douyin\.com/[A-Za-z0-9_-]+/?|www\.douyin\.com/video/\d+)")

PLATFORM_LABELS = {
    "douyin": "抖音",
    "bilibili": "哔哩哔哩",
    "youtube": "YouTube",
    "xiaohongshu": "小红书",
    "tiktok": "TikTok",
    "generic": "其他平台",
}


def detect_platform(url: str) -> str:
    host = (urlparse(url).hostname or "").lower()
    if "douyin.com" in host or "iesdouyin.com" in host:
        return "douyin"
    if "bilibili.com" in host or host == "b23.tv":
        return "bilibili"
    if "youtube.com" in host or host == "youtu.be":
        return "youtube"
    if "xiaohongshu.com" in host or host == "xhslink.com":
        return "xiaohongshu"
    if "tiktok.com" in host:
        return "tiktok"
    return "generic"


def extract_urls(text: str) -> list[str]:
    found: list[str] = []
    for match in URL_RE.finditer(text or ""):
        url = match.group(0).rstrip(".,;:!?)]}，。！？；：）】》")
        found.append(url)
    without_bare = URL_RE.sub(" ", text or "")
    for match in BARE_DOUYIN_RE.finditer(without_bare):
        found.append("https://" + match.group(0).rstrip("/"))
    out: list[str] = []
    seen: set[str] = set()
    for url in found:
        key = url.strip()
        if key and key not in seen:
            seen.add(key)
            out.append(key)
    return out


class DownloadManager:
    def __init__(self) -> None:
        self._queue: queue.Queue[str] = queue.Queue()
        self._thread: threading.Thread | None = None
        self._lock = threading.Lock()
        self._active = threading.Event()

    def ensure_started(self) -> None:
        with self._lock:
            if self._thread and self._thread.is_alive():
                return
            self._thread = threading.Thread(target=self._loop, name="pmh-downloader", daemon=True)
            self._thread.start()

    def enqueue(self, urls: list[str]) -> list[dict[str, Any]]:
        self.ensure_started()
        jobs: list[dict[str, Any]] = []
        stamp = now_iso()
        with db() as conn:
            for url in urls:
                job_id = uuid.uuid4().hex[:12]
                platform = detect_platform(url)
                conn.execute(
                    """
                    INSERT INTO download_jobs(id, input_url, platform, status, stage, progress, message, created_at, updated_at)
                    VALUES (?, ?, ?, 'queued', '等待下载', 0, '', ?, ?)
                    """,
                    (job_id, url, platform, stamp, stamp),
                )
                jobs.append({"id": job_id, "inputUrl": url, "platform": platform, "status": "queued"})
        for job in jobs:
            self._queue.put(job["id"])
        log_activity(
            "download",
            "enqueue",
            actor="user",
            target_id=jobs[0]["id"] if jobs else None,
            message=f"加入 {len(jobs)} 条视频下载任务",
            meta={"urls": urls},
        )
        return jobs

    def retry(self, job_id: str) -> bool:
        with db() as conn:
            row = conn.execute("SELECT * FROM download_jobs WHERE id=?", (job_id,)).fetchone()
            if not row or row["status"] in ("queued", "resolving", "downloading", "processing"):
                return False
            conn.execute(
                """
                UPDATE download_jobs SET status='queued', stage='等待重试', progress=0,
                    message='', result_json=NULL, updated_at=? WHERE id=?
                """,
                (now_iso(), job_id),
            )
        self.ensure_started()
        self._queue.put(job_id)
        return True

    def recover(self) -> None:
        with db() as conn:
            rows = conn.execute(
                "SELECT id FROM download_jobs WHERE status IN ('queued','resolving','downloading','processing') ORDER BY created_at"
            ).fetchall()
            conn.execute(
                "UPDATE download_jobs SET status='queued', stage='恢复队列', progress=0, updated_at=? WHERE status IN ('resolving','downloading','processing')",
                (now_iso(),),
            )
        if rows:
            self.ensure_started()
            for row in rows:
                self._queue.put(row["id"])

    def _loop(self) -> None:
        self._active.set()
        try:
            while True:
                job_id = self._queue.get()
                try:
                    self._process(job_id)
                except Exception as exc:  # noqa: BLE001
                    self._fail(job_id, exc)
                finally:
                    self._queue.task_done()
        finally:
            self._active.clear()
            with self._lock:
                self._thread = None

    def _update(self, job_id: str, **values: Any) -> None:
        if not values:
            return
        mapping = {
            "status": "status",
            "stage": "stage",
            "progress": "progress",
            "message": "message",
            "video_pk": "video_pk",
            "result_json": "result_json",
            "platform": "platform",
        }
        columns = []
        params: list[Any] = []
        for key, value in values.items():
            if key in mapping:
                columns.append(f"{mapping[key]}=?")
                params.append(value)
        if not columns:
            return
        columns.append("updated_at=?")
        params.append(now_iso())
        params.append(job_id)
        with db() as conn:
            conn.execute(f"UPDATE download_jobs SET {', '.join(columns)} WHERE id=?", params)

    def _fail(self, job_id: str, exc: Exception) -> None:
        with db() as conn:
            row = conn.execute("SELECT * FROM download_jobs WHERE id=?", (job_id,)).fetchone()
        message = str(exc)
        if len(message) > 900:
            message = message[-900:]
        lower = message.lower()
        if "cookie" in lower or "login" in lower or "sign in" in lower:
            message = "解析失败，可能需要在本机设置中导入抖音 Cookie。" + message[-420:]
        self._update(job_id, status="failed", stage="失败", message=message, updated_at=now_iso())
        if row:
            log_activity(
                "download",
                "failed",
                actor="system",
                target_id=job_id,
                message=f"下载失败：{row['input_url']}",
                meta={"error": message},
            )

    def _ydl_options(self, job_id: str) -> dict[str, Any]:
        work = TMP_DIR / "downloads" / job_id
        work.mkdir(parents=True, exist_ok=True)
        with db() as conn:
            settings = get_setting(conn, "downloader", {}) or {}
        opts: dict[str, Any] = {
            "outtmpl": str(work / "%(id)s.%(ext)s"),
            "format": "bv*+ba/b",
            "merge_output_format": "mp4",
            "noplaylist": True,
            "playlist_items": "1",
            "quiet": True,
            "no_warnings": True,
            "noprogress": True,
            "retries": 3,
            "fragment_retries": 3,
            "socket_timeout": 30,
            "windowsfilenames": True,
            "overwrites": True,
            "concurrent_fragment_downloads": 3,
        }
        mode = settings.get("cookieMode") or "none"
        if mode == "file" and COOKIE_FILE.is_file() and COOKIE_FILE.stat().st_size > 0:
            opts["cookiefile"] = str(COOKIE_FILE)
        elif mode == "browser":
            browser = settings.get("browser") or "chrome"
            if browser in {"chrome", "safari", "edge", "firefox", "chromium", "brave"}:
                opts["cookiesfrombrowser"] = (browser,)

        def hook(data: dict[str, Any]) -> None:
            status = data.get("status")
            if status == "downloading":
                total = data.get("total_bytes") or data.get("total_bytes_estimate") or 0
                done = data.get("downloaded_bytes") or 0
                frac = min(0.99, done / total) if total else 0.2
                self._update(
                    job_id,
                    status="downloading",
                    stage="下载视频",
                    progress=round(0.1 + frac * 0.62, 4),
                    message=f"{done // 1024}KB" + (f" / {total // 1024}KB" if total else ""),
                )
            elif status == "finished":
                self._update(job_id, status="processing", stage="下载完成，准备处理", progress=0.74, message="")

        opts["progress_hooks"] = [hook]
        return opts

    def _process(self, job_id: str) -> None:
        with db() as conn:
            row = conn.execute("SELECT * FROM download_jobs WHERE id=?", (job_id,)).fetchone()
        if not row or row["status"] not in ("queued",):
            return
        url = row["input_url"]
        self._update(job_id, status="resolving", stage="解析链接", progress=0.03, message="")
        log_activity("download", "start", actor="system", target_id=job_id, message=f"开始下载 {url}")
        work = TMP_DIR / "downloads" / job_id
        opts = self._ydl_options(job_id)
        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                info = ydl.extract_info(url, download=True)
                if info and "entries" in info:
                    entries = [entry for entry in info.get("entries") or [] if entry]
                    info = entries[0] if entries else info
        except Exception as exc:
            raise RuntimeError(str(exc).replace("ERROR: ", "")) from exc
        if not isinstance(info, dict):
            raise RuntimeError("下载器没有返回视频信息")
        media_files: list[Path] = []
        for entry in info.get("requested_downloads") or []:
            candidate = entry.get("filepath") or entry.get("_filename")
            if candidate:
                p = Path(candidate)
                if p.is_file():
                    media_files.append(p)
        if not media_files and work.is_dir():
            media_files = [
                p
                for p in work.iterdir()
                if p.is_file() and p.suffix.lower() in {".mp4", ".mov", ".mkv", ".webm", ".m4v", ".flv", ".ts"}
            ]
        if not media_files:
            raise RuntimeError("下载完成但未找到视频文件")
        downloaded = max(media_files, key=lambda p: p.stat().st_size)
        self._update(job_id, status="processing", stage="生成封面与代理预览", progress=0.78, message="")
        self._ingest(job_id, url, info, downloaded)

    def _ingest(self, job_id: str, input_url: str, info: dict[str, Any], downloaded: Path) -> None:
        platform = detect_platform(info.get("webpage_url") or input_url)
        if platform == "generic":
            extractor = str(info.get("extractor_key") or info.get("extractor") or "").lower()
            for key in PLATFORM_LABELS:
                if key in extractor:
                    platform = key
                    break
        video_id = str(info.get("id") or job_id)
        dedupe_key = f"{platform}:{info.get('extractor_key') or info.get('extractor') or 'generic'}:{video_id}"
        with db() as conn:
            existing = conn.execute("SELECT id FROM collected_videos WHERE dedupe_key=?", (dedupe_key,)).fetchone()
        if existing:
            self._update(
                job_id,
                status="success",
                stage="已存在于收集库",
                progress=1.0,
                video_pk=existing["id"],
                result_json=json_dumps({"videoId": existing["id"], "deduplicated": True}),
                platform=platform,
            )
            shutil.rmtree(TMP_DIR / "downloads" / job_id, ignore_errors=True)
            return
        ensure_dirs()
        safe_id = re.sub(r"[^a-zA-Z0-9_-]+", "-", video_id)[:80] or job_id
        suffix = downloaded.suffix.lower() or ".mp4"
        original = COLLECTED_ORIGINAL_DIR / f"{platform}-{safe_id}{suffix}"
        shutil.move(str(downloaded), original)
        probe = probe_video(original)
        proxy = COLLECTED_PROXY_DIR / f"{platform}-{safe_id}.mp4"
        cover = COLLECTED_COVER_DIR / f"{platform}-{safe_id}.jpg"
        try:
            make_proxy(original, proxy, max_width=1280, crf=24, preset="veryfast")
        except MediaError:
            proxy = original
        try:
            make_cover(original, cover, width=960)
        except MediaError:
            cover = None
        title = (info.get("title") or info.get("description") or "").strip()
        if not title:
            title = f"{PLATFORM_LABELS.get(platform, platform)}视频 {video_id}"
        title = " ".join(title.split())[:180]
        author = (
            info.get("uploader")
            or info.get("creator")
            or info.get("nickname")
            or info.get("channel")
            or ""
        )
        if isinstance(author, list):
            author = ", ".join(str(x) for x in author)
        description = info.get("description") or ""
        raw_meta = {
            key: info.get(key)
            for key in (
                "id",
                "extractor",
                "extractor_key",
                "webpage_url",
                "original_url",
                "uploader",
                "uploader_id",
                "creator",
                "duration",
                "width",
                "height",
                "fps",
                "ext",
                "resolution",
                "like_count",
                "comment_count",
                "repost_count",
                "view_count",
                "upload_date",
                "timestamp",
                "description",
                "tags",
            )
            if info.get(key) is not None
        }
        stamp = now_iso()
        with db() as conn:
            cursor = conn.execute(
                """
                INSERT INTO collected_videos(
                    dedupe_key, platform, platform_label, video_id, source_url, canonical_url,
                    title, author, description, duration, width, height, fps, filesize,
                    local_path, proxy_path, cover_path, tags_json, notes, raw_meta_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '', ?, ?, ?)
                """,
                (
                    dedupe_key,
                    platform,
                    PLATFORM_LABELS.get(platform, platform),
                    video_id,
                    input_url,
                    info.get("webpage_url") or input_url,
                    title,
                    str(author or ""),
                    description,
                    probe.get("duration"),
                    probe.get("width"),
                    probe.get("height"),
                    probe.get("fps"),
                    probe.get("filesize"),
                    str(original),
                    str(proxy),
                    str(cover) if cover else None,
                    json_dumps(raw_meta),
                    stamp,
                    stamp,
                ),
            )
            video_pk = cursor.lastrowid
        shutil.rmtree(TMP_DIR / "downloads" / job_id, ignore_errors=True)
        self._update(
            job_id,
            status="success",
            stage="已入库",
            progress=1.0,
            message=title,
            video_pk=video_pk,
            result_json=json_dumps({"videoId": video_pk}),
            platform=platform,
        )
        log_activity(
            "collected",
            "downloaded",
            actor="system",
            target_id=str(video_pk),
            message=f"收集视频入库：{title}",
            meta={"platform": platform, "author": str(author or "")},
        )


download_manager = DownloadManager()
