from __future__ import annotations

import json
import queue
import re
import shutil
import threading
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, parse_qsl, urlencode, urlparse, urlsplit, urlunsplit

import httpx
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
DOUYIN_ID_RE = re.compile(r"/(?:video|note|share/video)/(\d+)")
DOUYIN_MOBILE_UA = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) "
    "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
)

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


def douyin_video_id_from_url(url: str) -> str | None:
    parsed = urlparse(url)
    modal_id = (parse_qs(parsed.query).get("modal_id") or [None])[0]
    if modal_id and str(modal_id).isdigit():
        return str(modal_id)
    match = DOUYIN_ID_RE.search(parsed.path or "")
    return match.group(1) if match else None


def normalize_douyin_url(url: str) -> str:
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if "douyin.com" not in host and "iesdouyin.com" not in host:
        return url
    video_id = douyin_video_id_from_url(url)
    if video_id and (parse_qs(parsed.query).get("modal_id") or DOUYIN_ID_RE.search(parsed.path or "")):
        return f"https://www.douyin.com/video/{video_id}"
    return url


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
        key = normalize_douyin_url(url.strip())
        if key and key not in seen:
            seen.add(key)
            out.append(key)
    return out


def _extract_router_data(html: str) -> dict[str, Any] | None:
    marker = html.find("_ROUTER_DATA")
    if marker < 0:
        return None
    start = html.find("{", marker)
    if start < 0:
        return None
    try:
        data, _ = json.JSONDecoder().raw_decode(html[start:])
        return data if isinstance(data, dict) else None
    except (TypeError, ValueError):
        return None


def parse_douyin_share_html(html: str, expected_id: str | None = None) -> tuple[dict[str, Any], dict[str, Any]]:
    data = _extract_router_data(html)
    if not data:
        raise RuntimeError("抖音分享页未返回作品数据")
    items: list[dict[str, Any]] = []
    status_code = None
    status_msg = ""

    def visit(node: Any) -> None:
        nonlocal status_code, status_msg
        if isinstance(node, dict):
            result = node.get("videoInfoRes")
            if isinstance(result, dict):
                status_code = result.get("status_code", status_code)
                status_msg = result.get("status_msg") or status_msg
                for item in result.get("item_list") or []:
                    if isinstance(item, dict):
                        items.append(item)
            for value in node.values():
                visit(value)
        elif isinstance(node, list):
            for value in node:
                visit(value)

    visit(data)
    if not items:
        suffix = f"（{status_code} {status_msg}）".strip() if status_code is not None else ""
        raise RuntimeError(f"抖音分享页没有作品数据{suffix}")
    item = next((entry for entry in items if str(entry.get("aweme_id")) == str(expected_id)), items[0])
    video = item.get("video")
    if item.get("images") or not isinstance(video, dict):
        raise RuntimeError("该链接是图文作品，暂不支持视频下载")
    play_addr = video.get("play_addr") or {}
    if not (play_addr.get("url_list") or []):
        raise RuntimeError("抖音分享页没有视频播放地址")
    return item, video


def douyin_play_candidates(video: dict[str, Any]) -> list[str]:
    raw_urls = [str(url) for url in (video.get("play_addr") or {}).get("url_list") or [] if url]
    candidates: list[str] = []

    def add(url: str) -> None:
        if url and url not in candidates:
            candidates.append(url)

    # Prefer the clean stream endpoint, then fall back to the SSR playwm URL.
    for raw in raw_urls:
        parts = urlsplit(raw)
        if "/playwm/" in parts.path:
            query = dict(parse_qsl(parts.query, keep_blank_values=True))
            query["ratio"] = "1080p"
            add(urlunsplit((parts.scheme, parts.netloc, parts.path.replace("/playwm/", "/play/"), urlencode(query), parts.fragment)))
        elif "/play/" in parts.path:
            query = dict(parse_qsl(parts.query, keep_blank_values=True))
            query["ratio"] = "1080p"
            add(urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment)))
    for raw in raw_urls:
        add(raw)
    return candidates


def build_douyin_info(item: dict[str, Any], video: dict[str, Any], input_url: str) -> dict[str, Any]:
    video_id = str(item.get("aweme_id"))
    description = str(item.get("desc") or "").strip()
    author = item.get("author") or {}
    music = item.get("music") or {}
    statistics = item.get("statistics") or {}
    duration_ms = video.get("duration")
    duration = round(float(duration_ms) / 1000, 3) if duration_ms else None
    created = item.get("create_time")
    timestamp = int(created) if created else None
    upload_date = (
        datetime.fromtimestamp(timestamp, timezone.utc).strftime("%Y%m%d")
        if timestamp
        else None
    )
    tags = [
        str(entry.get("hashtag_name"))
        for entry in item.get("text_extra") or []
        if isinstance(entry, dict) and entry.get("hashtag_name")
    ]
    return {
        "id": video_id,
        "extractor": "Douyin",
        "extractor_key": "Douyin",
        "webpage_url": f"https://www.douyin.com/video/{video_id}",
        "original_url": input_url,
        "title": description or f"抖音视频 {video_id}",
        "description": description,
        "uploader": author.get("nickname") or author.get("display_id") or "",
        "uploader_id": author.get("unique_id") or author.get("uid") or "",
        "creator": author.get("nickname") or "",
        "duration": duration,
        "width": video.get("width"),
        "height": video.get("height"),
        "fps": 30,
        "ext": "mp4",
        "like_count": statistics.get("digg_count"),
        "comment_count": statistics.get("comment_count"),
        "repost_count": statistics.get("share_count"),
        "view_count": statistics.get("play_count"),
        "timestamp": timestamp,
        "upload_date": upload_date,
        "track": music.get("title"),
        "tags": tags,
        "description_source": "douyin_share_ssr",
    }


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
                url = normalize_douyin_url(url.strip())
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
            message = "解析失败，请在「优秀视频集 → Cookie 设置」中配置抖音 Cookie。" + message[-420:]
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
        url = normalize_douyin_url(row["input_url"])
        self._update(job_id, status="resolving", stage="解析链接", progress=0.03, message="")
        log_activity("download", "start", actor="system", target_id=job_id, message=f"开始下载 {url}")
        work = TMP_DIR / "downloads" / job_id
        work.mkdir(parents=True, exist_ok=True)
        if detect_platform(url) == "douyin":
            try:
                info, downloaded = self._download_douyin_share(job_id, url, work)
            except Exception as share_exc:
                self._update(
                    job_id,
                    status="resolving",
                    stage="尝试 Cookie 下载",
                    progress=0.06,
                    message="",
                )
                try:
                    info, downloaded = self._download_with_ytdlp(job_id, url, work)
                except Exception as ytdlp_exc:
                    message = str(ytdlp_exc).replace("ERROR: ", "")
                    raise RuntimeError(f"{message}；分享页解析失败：{share_exc}") from ytdlp_exc
            self._update(job_id, status="processing", stage="生成封面与代理预览", progress=0.82, message="")
            self._ingest(job_id, url, info, downloaded)
            return
        info, downloaded = self._download_with_ytdlp(job_id, url, work)
        self._update(job_id, status="processing", stage="生成封面与代理预览", progress=0.82, message="")
        self._ingest(job_id, url, info, downloaded)

    def _download_with_ytdlp(self, job_id: str, url: str, work: Path) -> tuple[dict[str, Any], Path]:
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
        return info, downloaded

    def _download_douyin_share(self, job_id: str, url: str, work: Path) -> tuple[dict[str, Any], Path]:
        self._update(job_id, status="resolving", stage="解析抖音分享页", progress=0.06, message="")
        timeout = httpx.Timeout(connect=20.0, read=120.0, write=30.0, pool=20.0)
        headers = {
            "User-Agent": DOUYIN_MOBILE_UA,
            "Accept-Language": "zh-CN,zh;q=0.9",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        }
        with httpx.Client(headers=headers, follow_redirects=True, timeout=timeout) as client:
            video_id = douyin_video_id_from_url(url)
            page = None
            if not video_id:
                page = client.get(url)
                page.raise_for_status()
                video_id = douyin_video_id_from_url(str(page.url))
                if not video_id:
                    for previous in page.history:
                        video_id = video_id or douyin_video_id_from_url(str(previous.url))
                        location = previous.headers.get("location", "")
                        video_id = video_id or douyin_video_id_from_url(location)
            if not video_id:
                raise RuntimeError("无法从抖音链接或短链解析作品 ID")
            if page is None or "_ROUTER_DATA" not in page.text:
                page = client.get(f"https://www.iesdouyin.com/share/video/{video_id}/")
                page.raise_for_status()
            item, video = parse_douyin_share_html(page.text, expected_id=video_id)
            info = build_douyin_info(item, video, url)
            candidates = douyin_play_candidates(video)
            if not candidates:
                raise RuntimeError("没有可用的视频播放地址")
            target = work / f"{video_id}.mp4"
            last_error: Exception | None = None
            download_headers = {
                "User-Agent": DOUYIN_MOBILE_UA,
                "Referer": "https://www.iesdouyin.com/",
                "Accept": "*/*",
            }
            for candidate in candidates:
                try:
                    self._update(
                        job_id,
                        status="downloading",
                        stage="下载抖音视频",
                        progress=0.1,
                        message="",
                    )
                    with client.stream("GET", candidate, headers=download_headers) as response:
                        response.raise_for_status()
                        content_type = response.headers.get("content-type", "").lower()
                        if content_type.startswith("text/") or "json" in content_type:
                            raise RuntimeError(f"返回内容不是视频：{content_type}")
                        total = int(response.headers.get("content-length") or 0)
                        done = 0
                        last_report = 0.0
                        with target.open("wb") as handle:
                            for chunk in response.iter_bytes(1024 * 256):
                                if not chunk:
                                    continue
                                handle.write(chunk)
                                done += len(chunk)
                                now = time.monotonic()
                                if now - last_report >= 0.25:
                                    last_report = now
                                    fraction = min(0.99, done / total) if total else 0.2
                                    self._update(
                                        job_id,
                                        status="downloading",
                                        stage="下载抖音视频",
                                        progress=round(0.1 + fraction * 0.68, 4),
                                        message=(
                                            f"{done / 1048576:.1f}MB"
                                            + (f" / {total / 1048576:.1f}MB" if total else "")
                                        ),
                                    )
                    if not target.is_file() or target.stat().st_size < 10_000:
                        raise RuntimeError("视频文件为空")
                    return info, target
                except Exception as exc:
                    last_error = exc
                    target.unlink(missing_ok=True)
                    continue
            raise RuntimeError(f"抖音视频流下载失败：{last_error}")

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
