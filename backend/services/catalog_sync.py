from __future__ import annotations

import io
import json
import re
import threading
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Callable
from urllib.parse import quote

import httpx
from PIL import Image

from ..config import (
    REMOCN_COMMIT,
    REMOCN_DIR,
    REMOCN_DOCS_URL,
    REMOCN_LICENSE_URL,
    REMOCN_THUMB_DIR,
    SHOTCRAFT_COMMIT,
    SHOTCRAFT_DIR,
    SHOTCRAFT_LICENSE_URL,
    SHOTCRAFT_MEDIA_DIR,
    SHOTCRAFT_MEDIA_ZIP_URL,
    SHOTCRAFT_POSTER_DIR,
    SHOTCRAFT_REPO,
)
from ..db import db, json_dumps, json_loads, now_iso, set_setting
from .embeddings import rebuild_embeddings
from .media import make_cover

Progress = Callable[[str, float], None] | None

SYNC_LOCK = threading.Lock()
SYNC_STATE: dict[str, Any] = {
    "running": False,
    "stage": "idle",
    "message": "",
    "progress": 0.0,
    "error": None,
    "started_at": None,
    "finished_at": None,
}

REMOCN_SECTIONS: dict[str, tuple[str, str]] = {
    "Ai": ("ai", "AI 场景"),
    "Camera": ("camera", "运镜与空间"),
    "Compositions": ("compositions", "合成模板"),
    "Effects": ("effects", "效果与强调"),
    "Graphic Looks": ("graphic-looks", "画面风格"),
    "Layout": ("layout", "布局"),
    "Media": ("media", "媒体呈现"),
    "Logo Stings": ("logo-stings", "Logo 动效"),
    "Motion Graphics": ("motion-graphics", "动态图形"),
    "Social": ("social", "社媒动效"),
    "Templates": ("templates", "完整视频模板"),
    "Product Scenes": ("product-scenes", "产品场景"),
    "Transitions": ("transitions", "转场"),
    "Numbers": ("numbers", "数字与图表"),
    "Ui Blocks": ("ui-blocks", "UI 场景块"),
    "Typography": ("typography", "文字动画"),
    "Captions": ("captions", "字幕"),
    "Filters": ("filters", "滤镜"),
    "Shaders": ("shaders", "Shader 背景"),
    "Ui": ("ui", "UI 组件"),
}


def _set_state(**updates: Any) -> None:
    SYNC_STATE.update(updates)


def _humanize(name: str) -> str:
    words = name.replace("_", "-").split("-")
    small = {"a", "an", "and", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"}
    out = []
    for index, word in enumerate(words):
        if not word:
            continue
        if word.isupper() or any(ch.isdigit() for ch in word):
            out.append(word.upper() if word.isalpha() else word)
        elif index > 0 and word.lower() in small:
            out.append(word.lower())
        else:
            out.append(word[:1].upper() + word[1:])
    return " ".join(out)


def _parse_frontmatter(markdown: str) -> dict[str, str]:
    if not markdown.startswith("---"):
        return {}
    end = markdown.find("\n---", 4)
    if end < 0:
        return {}
    out: dict[str, str] = {}
    for line in markdown[4:end].splitlines():
        if ":" in line:
            key, value = line.split(":", 1)
            out[key.strip()] = value.strip()
    return out


def _extract_text_links(value: str) -> list[str]:
    return re.findall(r"`([^`]+)`", value or "")


def fetch_remocn_registries(client: httpx.Client) -> dict[str, dict[str, Any]]:
    raw = f"https://raw.githubusercontent.com/Remocn/remocn/{REMOCN_COMMIT}"
    title_map: dict[str, dict[str, Any]] = {}
    for path in (
        "registry/remocn/registry.json",
        "registry/remocn-ui/registry.json",
        "registry/remocn-icons/registry.json",
        "registry/remocn-templates/registry.json",
    ):
        response = client.get(f"{raw}/{path}")
        if response.status_code != 200:
            continue
        payload = response.json()
        for item in payload.get("items") or []:
            name = item.get("name")
            if name:
                title_map[name] = item
    return title_map


def parse_remocn_index(text: str) -> list[dict[str, str]]:
    section: str | None = None
    rows: list[dict[str, str]] = []
    for line in text.splitlines():
        heading = re.match(r"^## (.+?)\s*$", line)
        if heading:
            section = heading.group(1)
            continue
        if not line.startswith(" | `") or section not in REMOCN_SECTIONS:
            continue
        parts = [part.strip() for part in line.strip().strip("|").split("|")]
        if len(parts) != 9:
            continue
        docs_match = re.search(r"https://remocn\.dev/docs/[^)\s]+", parts[8])
        rows.append(
            {
                "section": section,
                "name": parts[0].strip("` "),
                "looks_like": parts[1],
                "use_for": parts[2],
                "avoid_for": parts[3],
                "length": parts[4],
                "vibe": parts[5],
                "tier": parts[6],
                "deps": parts[7],
                "docs_url": docs_match.group(0) if docs_match else "",
            }
        )
    return rows


def _og_url(docs_url: str) -> str | None:
    if not docs_url or "/docs/" not in docs_url:
        return None
    tail = docs_url.split("/docs/", 1)[1]
    if tail.endswith(".md"):
        tail = tail[:-3]
    return f"{REMOCN_DOCS_URL}/og/docs/{tail}"


def _download_remocn_thumb(item: dict[str, Any], client: httpx.Client) -> tuple[str, bool]:
    name = item["upstream_id"]
    url = item.get("remote_preview_url")
    dst = REMOCN_THUMB_DIR / f"{name}.webp"
    if dst.is_file() and dst.stat().st_size > 1000:
        return name, True
    if not url:
        return name, False
    try:
        response = client.get(url)
        if response.status_code != 200 or not response.content:
            return name, False
        image = Image.open(io.BytesIO(response.content)).convert("RGB")
        width, height = image.size
        if width > 720:
            new_height = max(1, round(height * 720 / width))
            image = image.resize((720, new_height), Image.Resampling.LANCZOS)
        dst.parent.mkdir(parents=True, exist_ok=True)
        tmp = dst.with_suffix(".tmp.webp")
        image.save(tmp, "WEBP", quality=82, method=4)
        tmp.replace(dst)
        return name, True
    except Exception:
        return name, False


def download_remocn_thumbs(
    items: list[dict[str, Any]],
    progress: Progress = None,
    *,
    workers: int = 8,
    limit: int | None = None,
) -> dict[str, Any]:
    REMOCN_THUMB_DIR.mkdir(parents=True, exist_ok=True)
    targets = [item for item in items if item.get("remote_preview_url")]
    if limit is not None:
        targets = targets[:limit]
    done = 0
    ok = 0
    headers = {"User-Agent": "PersonalMotionHub/1.0 (local personal library)"}
    with httpx.Client(
        timeout=httpx.Timeout(90.0, connect=20.0),
        follow_redirects=True,
        headers=headers,
        limits=httpx.Limits(max_connections=workers + 2, max_keepalive_connections=workers),
    ) as client:
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = [pool.submit(_download_remocn_thumb, item, client) for item in targets]
            for future in as_completed(futures):
                name, success = future.result()
                done += 1
                if success:
                    ok += 1
                    with db() as conn:
                        conn.execute(
                            "UPDATE motions SET poster_url=?, preview_url=?, updated_at=? WHERE id=?",
                            (
                                f"/media/upstream/remocn/thumbs/{name}.webp",
                                f"/media/upstream/remocn/thumbs/{name}.webp",
                                now_iso(),
                                f"remocn:{name}",
                            ),
                        )
                if progress and (done % 8 == 0 or done == len(targets)):
                    progress(f"同步 Remocn 预览图 {done}/{len(targets)}", done / max(1, len(targets)))
    return {"thumbnails": ok, "attempted": len(targets)}


def sync_remocn_metadata(
    progress: Progress = None,
    *,
    download_thumbs: bool = True,
    thumb_limit: int | None = None,
) -> dict[str, Any]:
    REMOCN_DIR.mkdir(parents=True, exist_ok=True)
    headers = {"User-Agent": "PersonalMotionHub/1.0 (local personal library)"}
    with httpx.Client(
        timeout=httpx.Timeout(120.0, connect=20.0),
        follow_redirects=True,
        headers=headers,
    ) as client:
        if progress:
            progress("拉取 Remocn 组件索引", 0.02)
        index_response = client.get(f"{REMOCN_DOCS_URL}/llms-components.txt")
        index_response.raise_for_status()
        (REMOCN_DIR / "llms-components.txt").write_text(index_response.text, encoding="utf-8")
        title_map = fetch_remocn_registries(client)

    rows = parse_remocn_index(index_response.text)
    stamp = now_iso()
    items: list[dict[str, Any]] = []
    for row in rows:
        section = row["section"]
        category, category_label = REMOCN_SECTIONS[section]
        name = row["name"]
        registry_item = title_map.get(name, {})
        title = registry_item.get("title") or _humanize(name)
        docs_url = row["docs_url"] or f"{REMOCN_DOCS_URL}/docs/{category}/{name}"
        remote_preview = _og_url(docs_url)
        local_poster = REMOCN_THUMB_DIR / f"{name}.webp"
        frame_match = re.search(r"(\d+)f", row["length"])
        frames = float(frame_match.group(1)) if frame_match else None
        deps = _extract_text_links(row["deps"])
        tags = [category_label, row["vibe"], row["tier"]]
        items.append(
            {
                "id": f"remocn:{name}",
                "source": "remocn",
                "upstream_id": name,
                "variant_key": None,
                "title": title,
                "summary": row["looks_like"],
                "looks_like": row["looks_like"],
                "use_for": row["use_for"],
                "avoid_for": row["avoid_for"],
                "intention": "",
                "energy": "",
                "category": category,
                "category_label": category_label,
                "tags_json": json_dumps([tag for tag in tags if tag]),
                "vibe": row["vibe"],
                "tier": row["tier"],
                "duration_text": row["length"],
                "duration_frames": frames,
                "fps": 30.0 if frames is not None else None,
                "duration_seconds": frames / 30.0 if frames is not None else None,
                "dependencies_json": json_dumps(deps),
                "docs_url": docs_url.replace(".md", ""),
                "source_url": f"https://github.com/Remocn/remocn/tree/{REMOCN_COMMIT}",
                "code_urls_json": "[]",
                "preview_url": (
                    f"/media/upstream/remocn/thumbs/{name}.webp" if local_poster.is_file() else remote_preview
                ),
                "poster_url": (
                    f"/media/upstream/remocn/thumbs/{name}.webp" if local_poster.is_file() else None
                ),
                "remote_preview_url": remote_preview,
                "preview_kind": "image",
                "license": "MIT",
                "license_url": REMOCN_LICENSE_URL,
                "attribution": "Remocn (https://remocn.dev), MIT License",
                "upstream_revision": REMOCN_COMMIT,
            }
        )

    # Animated icons are part of Remocn but do not appear in the component markdown index.
    for name, registry_item in title_map.items():
        if registry_item.get("type") == "registry:lib" or not name.startswith("icon-"):
            continue
        items.append(
            {
                "id": f"remocn:{name}",
                "source": "remocn",
                "upstream_id": name,
                "variant_key": None,
                "title": registry_item.get("title") or _humanize(name),
                "summary": registry_item.get("description") or "",
                "looks_like": registry_item.get("description") or "",
                "use_for": "需要动态图标作为状态反馈、步骤标识或界面点缀时使用。",
                "avoid_for": "",
                "intention": "",
                "energy": "",
                "category": "icons",
                "category_label": "图标动效",
                "tags_json": json_dumps(["图标动效", "icon", "animated icon"]),
                "vibe": "clean",
                "tier": "remocn-icons",
                "duration_text": "",
                "duration_frames": None,
                "fps": 30.0,
                "duration_seconds": None,
                "dependencies_json": json_dumps(
                    list(registry_item.get("dependencies") or [])
                    + list(registry_item.get("registryDependencies") or [])
                ),
                "docs_url": f"{REMOCN_DOCS_URL}/docs/icons",
                "source_url": f"https://github.com/Remocn/remocn/tree/{REMOCN_COMMIT}",
                "code_urls_json": "[]",
                "preview_url": None,
                "poster_url": None,
                "remote_preview_url": None,
                "preview_kind": "placeholder",
                "license": "MIT",
                "license_url": REMOCN_LICENSE_URL,
                "attribution": "Remocn (https://remocn.dev), MIT License",
                "upstream_revision": REMOCN_COMMIT,
            }
        )

    upsert_motions(items)
    if progress:
        progress(f"Remocn 索引完成：{len(items)} 条", 0.6)
    thumb_result = {"thumbnails": 0, "attempted": 0}
    if download_thumbs:
        thumb_result = download_remocn_thumbs(items, lambda msg, frac: progress and progress(msg, 0.6 + frac * 0.4), limit=thumb_limit)
    return {
        "components": len(rows),
        "icons": sum(1 for item in items if item["preview_kind"] == "placeholder"),
        "total": len(items),
        **thumb_result,
    }


def _shotcraft_raw(path: str) -> str:
    return f"https://raw.githubusercontent.com/{SHOTCRAFT_REPO}/{SHOTCRAFT_COMMIT}/{quote(path, safe='/')}"


def _shotcraft_blob(path: str) -> str:
    return f"https://github.com/{SHOTCRAFT_REPO}/blob/{SHOTCRAFT_COMMIT}/{quote(path, safe='/')}"


def _parse_seconds(text: str) -> tuple[float | None, float | None, float | None]:
    sec_match = re.search(r"(\d+(?:\.\d+)?)\s*s", text or "")
    frame_match = re.search(r"(\d+(?:\.\d+)?)\s*f", text or "")
    fps_match = re.search(r"@\s*(\d+(?:\.\d+)?)\s*fps", text or "")
    seconds = float(sec_match.group(1)) if sec_match else None
    frames = float(frame_match.group(1)) if frame_match else None
    fps = float(fps_match.group(1)) if fps_match else (30.0 if frames else None)
    if seconds is None and frames is not None and fps:
        seconds = frames / fps
    if frames is None and seconds is not None and fps:
        frames = seconds * fps
    return seconds, frames, fps


def _ensure_shotcraft_media(progress: Progress = None) -> dict[str, Any]:
    SHOTCRAFT_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    zip_path = SHOTCRAFT_DIR / "gallery-media.zip"
    need_download = not zip_path.is_file() or zip_path.stat().st_size < 300_000_000
    if need_download:
        tmp = zip_path.with_suffix(".zip.part")
        headers = {"User-Agent": "PersonalMotionHub/1.0 (local personal library)"}
        with httpx.Client(timeout=httpx.Timeout(600.0, connect=30.0), follow_redirects=True, headers=headers) as client:
            with client.stream("GET", SHOTCRAFT_MEDIA_ZIP_URL) as response:
                response.raise_for_status()
                total = int(response.headers.get("content-length") or 0)
                done = 0
                with tmp.open("wb") as handle:
                    for chunk in response.iter_bytes(1024 * 1024):
                        handle.write(chunk)
                        done += len(chunk)
                        if progress and total:
                            progress(f"下载 shotcraft 预览合集 {done // 1048576}MB/{total // 1048576}MB", done / total)
        tmp.replace(zip_path)
    extracted = 0
    with zipfile.ZipFile(zip_path) as archive:
        candidates = [name for name in archive.namelist() if name.lower().endswith(".mp4") and not name.startswith("__MACOSX")]
        for index, member in enumerate(candidates, start=1):
            dst = SHOTCRAFT_MEDIA_DIR / Path(member).name
            if not dst.is_file() or dst.stat().st_size == 0:
                with archive.open(member) as src, dst.open("wb") as out:
                    while True:
                        chunk = src.read(1024 * 1024)
                        if not chunk:
                            break
                        out.write(chunk)
                extracted += 1
            if progress and index % 10 == 0:
                progress(f"解压 shotcraft 预览 {index}/{len(candidates)}", index / max(1, len(candidates)))
    return {"zip_bytes": zip_path.stat().st_size, "videos": len(candidates), "extracted": extracted}


def _fetch_shotcraft_poster(poster_path: str, dst: Path, client: httpx.Client) -> bool:
    if dst.is_file() and dst.stat().st_size > 1000:
        return True
    try:
        response = client.get(_shotcraft_raw(poster_path))
        if response.status_code == 200 and len(response.content) > 1000:
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(response.content)
            return True
    except Exception:
        pass
    return False


def download_shotcraft_posters(keys: list[str], progress: Progress = None) -> dict[str, Any]:
    SHOTCRAFT_POSTER_DIR.mkdir(parents=True, exist_ok=True)
    # Poster files committed upstream use the style key as filename.
    headers = {"User-Agent": "PersonalMotionHub/1.0 (local personal library)"}
    ok = 0
    with httpx.Client(timeout=httpx.Timeout(60.0, connect=20.0), follow_redirects=True, headers=headers) as client:
        with ThreadPoolExecutor(max_workers=8) as pool:
            futures = {
                pool.submit(
                    _fetch_shotcraft_poster,
                    f"gallery/media/poster/{key}.jpg",
                    SHOTCRAFT_POSTER_DIR / f"{key}.jpg",
                    client,
                ): key
                for key in keys
            }
            for future in as_completed(futures):
                if future.result():
                    ok += 1
    missing = [key for key in keys if not (SHOTCRAFT_POSTER_DIR / f"{key}.jpg").is_file()]
    if missing and progress:
        progress("从本地预览生成 shotcraft 封面", 0.2)
    for index, key in enumerate(missing, start=1):
        media = SHOTCRAFT_MEDIA_DIR / f"{key}.mp4"
        if media.is_file():
            try:
                make_cover(media, SHOTCRAFT_POSTER_DIR / f"{key}.jpg", width=720)
                ok += 1
            except Exception:
                pass
        if progress and index % 12 == 0:
            progress(f"生成 shotcraft 封面 {index}/{len(missing)}", 0.2 + 0.8 * index / max(1, len(missing)))
    return {"posters": ok, "missing": len(keys) - ok}


def sync_shotcraft(
    progress: Progress = None,
    *,
    download_media: bool = True,
    download_posters: bool = True,
) -> dict[str, Any]:
    SHOTCRAFT_DIR.mkdir(parents=True, exist_ok=True)
    headers = {"User-Agent": "PersonalMotionHub/1.0 (local personal library)"}
    if progress:
        progress("拉取 video-shotcraft 镜头目录", 0.05)
    response = httpx.get(_shotcraft_raw("gallery/api/library.json"), timeout=120, follow_redirects=True, headers=headers)
    response.raise_for_status()
    library = response.json()
    (SHOTCRAFT_DIR / "library.json").write_text(json.dumps(library, ensure_ascii=False, indent=2), encoding="utf-8")
    categories = library.get("categories") or {}
    demo_map_path = SHOTCRAFT_DIR / "demo-map.json"
    demo_map = json.loads(demo_map_path.read_text(encoding="utf-8")) if demo_map_path.is_file() else {}
    stamp = now_iso()
    items: list[dict[str, Any]] = []
    keys: list[str] = []
    for card in library.get("cards") or []:
        category = card.get("category") or ""
        category_label = (categories.get(category) or {}).get("zh") or category
        seconds, frames, fps = _parse_seconds(card.get("duration") or "")
        for style in card.get("styles") or []:
            key = style.get("key") or card.get("name")
            keys.append(key)
            media_url = (style.get("media") or {}).get("url") or ""
            media_name = Path(media_url.split("?")[0]).name if media_url else f"{key}.mp4"
            media_path = SHOTCRAFT_MEDIA_DIR / media_name
            poster_path = SHOTCRAFT_POSTER_DIR / f"{key}.jpg"
            source_doc = card.get("source") or ""
            demo_paths = demo_map.get(key) or []
            tags = list(dict.fromkeys([*(card.get("tags") or []), category_label, key]))
            items.append(
                {
                    "id": f"shotcraft:{key}",
                    "source": "shotcraft",
                    "upstream_id": card.get("name") or key,
                    "variant_key": key,
                    "title": _humanize(key),
                    "summary": card.get("summary") or style.get("description") or "",
                    "looks_like": card.get("summary") or "",
                    "use_for": card.get("use") or "",
                    "avoid_for": "",
                    "intention": card.get("intention") or "",
                    "energy": card.get("energy") or "",
                    "category": category,
                    "category_label": category_label,
                    "tags_json": json_dumps([tag for tag in tags if tag]),
                    "vibe": category,
                    "tier": "video-shotcraft",
                    "duration_text": card.get("duration") or "",
                    "duration_frames": frames,
                    "fps": fps,
                    "duration_seconds": seconds,
                    "dependencies_json": "[]",
                    "docs_url": _shotcraft_blob("gallery/index.html"),
                    "source_url": _shotcraft_blob(source_doc) if source_doc else _shotcraft_blob("README.md"),
                    "code_urls_json": json_dumps([_shotcraft_raw(path) for path in demo_paths]),
                    "preview_url": f"/media/upstream/shotcraft/media/{media_name}" if media_path.is_file() else None,
                    "poster_url": f"/media/upstream/shotcraft/posters/{key}.jpg" if poster_path.is_file() else None,
                    "remote_preview_url": None,
                    "preview_kind": "video",
                    "license": "Apache-2.0",
                    "license_url": SHOTCRAFT_LICENSE_URL,
                    "attribution": "video-shotcraft by Vincentwei1021, Apache-2.0",
                    "upstream_revision": SHOTCRAFT_COMMIT,
                }
            )
    upsert_motions(items)
    media_result = {"videos": 0, "extracted": 0}
    if download_media:
        media_result = _ensure_shotcraft_media(lambda msg, frac: progress and progress(msg, 0.1 + frac * 0.65))
        # Refresh local preview availability after extraction.
        with db() as conn:
            for item in items:
                media_name = f"{item['variant_key']}.mp4"
                media_path = SHOTCRAFT_MEDIA_DIR / media_name
                if media_path.is_file():
                    conn.execute(
                        "UPDATE motions SET preview_url=?, updated_at=? WHERE id=?",
                        (f"/media/upstream/shotcraft/media/{media_name}", now_iso(), item["id"]),
                    )
                else:
                    conn.execute("UPDATE motions SET preview_url=NULL WHERE id=?", (item["id"],))
    poster_result = {"posters": 0, "missing": len(keys)}
    if download_posters:
        poster_result = download_shotcraft_posters(keys, lambda msg, frac: progress and progress(msg, 0.75 + frac * 0.25))
        with db() as conn:
            for key in keys:
                poster_path = SHOTCRAFT_POSTER_DIR / f"{key}.jpg"
                if poster_path.is_file():
                    conn.execute(
                        "UPDATE motions SET poster_url=?, updated_at=? WHERE id=?",
                        (f"/media/upstream/shotcraft/posters/{key}.jpg", now_iso(), f"shotcraft:{key}"),
                    )
    with db() as conn:
        set_setting(
            conn,
            "shotcraft_sync",
            {"revision": SHOTCRAFT_COMMIT, "synced_at": stamp, "count": len(items)},
        )
    return {"items": len(items), "cards": len(library.get("cards") or []), **media_result, **poster_result}


MOTION_COLUMNS = [
    "id",
    "source",
    "upstream_id",
    "variant_key",
    "title",
    "summary",
    "looks_like",
    "use_for",
    "avoid_for",
    "intention",
    "energy",
    "category",
    "category_label",
    "tags_json",
    "vibe",
    "tier",
    "duration_text",
    "duration_frames",
    "fps",
    "duration_seconds",
    "dependencies_json",
    "docs_url",
    "source_url",
    "code_urls_json",
    "preview_url",
    "poster_url",
    "remote_preview_url",
    "preview_kind",
    "license",
    "license_url",
    "attribution",
    "upstream_revision",
]


def upsert_motions(items: list[dict[str, Any]]) -> None:
    if not items:
        return
    stamp = now_iso()
    update_cols = [column for column in MOTION_COLUMNS if column not in ("id",)]
    placeholders = ",".join("?" for _ in MOTION_COLUMNS)
    set_clause = ", ".join(f"{column}=excluded.{column}" for column in update_cols)
    sql = (
        f"INSERT INTO motions ({','.join(MOTION_COLUMNS)}, status, created_at, updated_at) "
        f"VALUES ({placeholders}, 'candidate', ?, ?) "
        f"ON CONFLICT(id) DO UPDATE SET {set_clause}, updated_at=excluded.updated_at"
    )
    with db() as conn:
        for item in items:
            values = [item.get(column) for column in MOTION_COLUMNS]
            conn.execute(sql, (*values, stamp, stamp))
        # FTS is rebuilt for touched IDs.
        ids = [item["id"] for item in items]
        for offset in range(0, len(ids), 400):
            chunk = ids[offset : offset + 400]
            marks = ",".join("?" for _ in chunk)
            conn.execute(f"DELETE FROM motions_fts WHERE id IN ({marks})", chunk)
        for item in items:
            tags = " ".join(json_loads(item.get("tags_json"), []))
            conn.execute(
                """
                INSERT INTO motions_fts(id, title, summary, looks_like, use_for, avoid_for, intention, category_label, tags)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    item["id"],
                    item.get("title") or "",
                    item.get("summary") or "",
                    item.get("looks_like") or "",
                    item.get("use_for") or "",
                    item.get("avoid_for") or "",
                    item.get("intention") or "",
                    item.get("category_label") or "",
                    tags,
                ),
            )


def run_sync(
    *,
    remocn: bool = True,
    shotcraft: bool = True,
    download_thumbs: bool = True,
    download_media: bool = True,
    rebuild_vectors: bool = True,
    force_vectors: bool = False,
    progress: Progress = None,
    manage_state: bool = True,
    thumb_limit: int | None = None,
) -> dict[str, Any]:
    if not SYNC_LOCK.acquire(blocking=False):
        raise RuntimeError("已有同步任务正在运行")
    if manage_state:
        _set_state(
            running=True,
            stage="starting",
            message="准备同步上游素材目录",
            progress=0.0,
            error=None,
            started_at=now_iso(),
            finished_at=None,
        )
    try:
        result: dict[str, Any] = {}
        weights: list[tuple[str, float]] = []
        if remocn:
            weights.append(("remocn", 0.36))
        if shotcraft:
            weights.append(("shotcraft", 0.5))
        if rebuild_vectors:
            weights.append(("vectors", 0.14))
        base = 0.0
        for name, weight in weights:
            if manage_state:
                _set_state(stage=name, message=f"正在同步 {name}")

            def scoped(message: str, fraction: float, _base: float = base, _weight: float = weight) -> None:
                combined = _base + max(0.0, min(1.0, fraction)) * _weight
                if manage_state:
                    _set_state(message=message, progress=round(combined, 4))
                if progress:
                    progress(message, combined)

            if name == "remocn":
                result[name] = sync_remocn_metadata(
                    scoped,
                    download_thumbs=download_thumbs,
                    thumb_limit=thumb_limit,
                )
            elif name == "shotcraft":
                result[name] = sync_shotcraft(
                    scoped,
                    download_media=download_media,
                    download_posters=download_thumbs,
                )
            elif name == "vectors":
                result[name] = rebuild_embeddings(force=force_vectors, progress=scoped)
            base += weight
        with db() as conn:
            set_setting(
                conn,
                "last_sync",
                {"finished_at": now_iso(), "result": result},
            )
        if manage_state:
            _set_state(
                running=False,
                stage="done",
                message="上游目录同步完成",
                progress=1.0,
                finished_at=now_iso(),
            )
        return result
    except Exception as exc:
        if manage_state:
            _set_state(running=False, stage="error", error=str(exc), message=str(exc), finished_at=now_iso())
        raise
    finally:
        SYNC_LOCK.release()
