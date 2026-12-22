"""Import the selected asset families of jxd-vibemotion-library (江小道动效素材库).

The upstream repository keeps four usable families for this workbench:

* ``effects`` (181 Remotion video-effect components, MIT) and ``shots`` (63
  explainer shots, MIT) become additional motion sources.
* ``styles``: 504 Atlas of Visual Effects reference entries plus 22 local
  palettes / themes with concrete colour tokens.
* ``fonts``: 74 bundled woff2 families plus 3 system font entries.
* ``sounds``: 160 local sound effects plus 850 external index records.

Everything is written into ``data/upstream/jxd`` and SQLite. The Atlas entries
are fetched once from the public read-only API at atlas.letz.ai and cached,
including each image credit, so the library keeps working offline afterwards.
Objaverse / Ludots 3D catalogues and the skill scaffolds are intentionally not
imported (see docs/jxd-asset-analysis.md).
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Callable, Iterable
from urllib.parse import quote

import httpx
import numpy as np

from ..config import (
    ATLAS_BASE_URL,
    JXD_ATLAS_ENTRY_DIR,
    JXD_ATLAS_IMAGE_DIR,
    JXD_COMMIT,
    JXD_DIR,
    JXD_FONT_DIR,
    JXD_LICENSE_DIR,
    JXD_LICENSE_URL,
    JXD_POSTER_DIR,
    JXD_REPO,
    JXD_REPO_URL,
    JXD_SOUND_DIR,
    JXD_SOURCE_DIR,
)
from ..db import db, json_dumps, json_loads, now_iso, set_setting
from .embeddings import MODEL_ID, encode_texts, model_ready

Progress = Callable[[str, float], None] | None

EFFECTS_LICENSE_URL = f"{JXD_REPO_URL}/blob/{JXD_COMMIT}/sources/effects/LICENSE"
SHOTS_LICENSE_URL = (
    f"{JXD_REPO_URL}/blob/{JXD_COMMIT}/sources/local/remotion-code-motion-explainer/assets/shot-library/LICENSE"
)
FONTS_LICENSE_URL = f"{JXD_REPO_URL}/blob/{JXD_COMMIT}/licenses/fonts.txt"

# Upstream effect categories -> the workbench's existing motion taxonomy.
EFFECT_CATEGORIES: dict[str, tuple[str, str]] = {
    "diagrams": ("diagrams", "图解演示"),
    "图表": ("data", "数据与指标"),
    "edit": ("edit", "剪辑手法"),
    "grade": ("filters", "滤镜调色"),
    "looks": ("graphic-looks", "画面风格"),
    "reference": ("reference", "参考示例"),
    "social": ("social", "社媒动效"),
    "sound": ("sound", "声音可视化"),
    "three-d": ("three-d", "三维空间"),
    "titles": ("typography", "文字动画"),
    "type": ("typography", "文字动画"),
    "字幕": ("captions", "字幕"),
    "界面": ("ui", "UI 组件"),
    "转场": ("transitions", "转场"),
    "运动": ("motion-graphics", "动态图形"),
}

SOUND_CATEGORY_LABELS: dict[str, str] = {
    "camera": "镜头与相机",
    "counter": "计数与计时",
    "crowd": "人群",
    "data": "数据与科技",
    "film": "胶片与放映",
    "fluid": "流体与气泡",
    "glass": "玻璃与器皿",
    "impact": "冲击与重音",
    "light": "光效与铃音",
    "mech": "机械与开关",
    "paper": "纸张与书写",
    "riser": "上升音",
    "scifi": "科幻",
    "text": "文字与键盘",
    "transition": "转场与滑音",
    "ui": "界面交互",
}

ONLINE_SOUND_ORIGINS: dict[str, tuple[str, str]] = {
    "fs": ("freesound", "Freesound"),
    "mk": ("mixkit", "Mixkit"),
    "kn": ("kenney", "Kenney"),
    "px": ("pixabay", "Pixabay"),
}

SOUND_ORIGIN_LABELS: dict[str, str] = {
    "local": "本地可试听",
    "freesound": "Freesound",
    "mixkit": "Mixkit",
    "kenney": "Kenney",
    "pixabay": "Pixabay",
    "bundled": "随附字形",
    "system": "本机字体",
}

STYLE_GROUP_LABELS: dict[str, str] = {"atlas": "参考图谱", "palette": "配色主题"}

JXD_MEDIA_PREFIX = "/media/upstream/jxd"

_lock = threading.Lock()
_state: dict[str, Any] = {
    "running": False,
    "stage": "idle",
    "message": "",
    "progress": 0.0,
    "error": None,
    "started_at": None,
    "finished_at": None,
    "last_result": None,
}


def import_state() -> dict[str, Any]:
    return dict(_state)


def _set_state(**updates: Any) -> None:
    _state.update(updates)


def report(progress: Progress, message: str, fraction: float) -> None:
    _set_state(message=message, progress=round(max(0.0, min(1.0, fraction)), 4))
    if progress:
        progress(message, fraction)


def _read_json(path: Path, default: Any = None) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def _read_tsv_map(path: Path, key_column: int = 0, value_column: int = 1, *, lower_key: bool = False) -> dict[str, str]:
    out: dict[str, str] = {}
    if not path.is_file():
        return out
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        parts = line.split("\t")
        if len(parts) <= max(key_column, value_column):
            continue
        key = parts[key_column].strip()
        value = parts[value_column].strip()
        if not key or not value:
            continue
        out[key.lower() if lower_key else key] = value
    return out


def _copy_file(src: Path, dst: Path) -> bool:
    if not src.is_file():
        return False
    if dst.is_file() and dst.stat().st_size == src.stat().st_size:
        return False
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_name(dst.name + ".part")
    shutil.copy2(src, tmp)
    os.replace(tmp, dst)
    return True


def _copy_tree(src: Path, dst: Path) -> int:
    copied = 0
    if not src.is_dir():
        return 0
    for path in src.rglob("*"):
        if path.is_file() and "__pycache__" not in path.parts:
            target = dst / path.relative_to(src)
            if _copy_file(path, target):
                copied += 1
    return copied


def _blob(repo_path: str) -> str:
    return f"https://github.com/{JXD_REPO}/blob/{JXD_COMMIT}/{quote(repo_path, safe='/')}"


def _raw(repo_path: str) -> str:
    return f"https://raw.githubusercontent.com/{JXD_REPO}/{JXD_COMMIT}/{quote(repo_path, safe='/')}"


def _media(relative: str) -> str:
    return f"{JXD_MEDIA_PREFIX}/{quote(relative, safe='/')}"


def _dedupe(values: Iterable[str]) -> list[str]:
    return list(dict.fromkeys(value for value in values if value))


# ---------------------------------------------------------------------------
# Pure mappers (kept side-effect free so they can be unit tested)
# ---------------------------------------------------------------------------


def _effects_local(repo_path: str) -> str:
    return "effects/" + repo_path.removeprefix("sources/effects/")


def _shots_local(repo_path: str) -> str:
    prefix = "sources/local/remotion-code-motion-explainer/assets/shot-library/"
    return "shot-library/" + repo_path.removeprefix(prefix)


def _poster_relative(jxd_id: str) -> str:
    return f"posters/{jxd_id}.jpg"


def map_effect_template(raw: dict[str, Any]) -> dict[str, Any]:
    """Map one jxd ``origin=effects`` template into a ``motions`` row."""
    slug = raw["id"].removeprefix("effects-")
    category, category_label = EFFECT_CATEGORIES.get(raw.get("category") or "", (raw.get("category") or "effects", "视频特效"))
    frames = raw.get("frames")
    fps = raw.get("fps") or 30
    duration = round(frames / fps, 3) if isinstance(frames, (int, float)) and fps else None
    files = _dedupe([raw.get("source") or "", *(raw.get("files") or []), raw.get("paramsFile") or ""])
    local_files = [_effects_local(path) for path in files if path.startswith("sources/effects/")]
    poster = _media(_poster_relative(raw["id"]))
    return {
        "id": f"effects:{slug}",
        "source": "effects",
        "upstream_id": raw["id"],
        "variant_key": raw.get("parent") or None,
        "title": raw.get("title") or slug,
        "summary": raw.get("description") or "",
        "looks_like": raw.get("description") or "",
        "use_for": "",
        "avoid_for": "",
        "intention": "",
        "energy": "",
        "category": category,
        "category_label": category_label,
        "tags_json": json_dumps(_dedupe([*(raw.get("tags") or []), category_label, "视频特效"])),
        "vibe": "",
        "tier": "jxd-effects",
        "duration_text": f"{int(frames)}f · {int(fps)}fps" if isinstance(frames, (int, float)) else "",
        "duration_frames": float(frames) if isinstance(frames, (int, float)) else None,
        "fps": float(fps) if fps else None,
        "duration_seconds": duration,
        "dependencies_json": json_dumps([str(dep) for dep in (raw.get("deps") or [])]),
        "docs_url": _blob(raw.get("source") or "sources/effects/src"),
        "source_url": _blob(raw.get("source") or "sources/effects/src"),
        "code_urls_json": json_dumps([_raw(path) for path in files]),
        "preview_url": poster,
        "poster_url": poster,
        "remote_preview_url": None,
        "preview_kind": "image",
        "license": "MIT",
        "license_url": EFFECTS_LICENSE_URL,
        "attribution": "video-effects by Vivek Agarwal · MIT License · via jxd-vibemotion-library",
        "upstream_revision": JXD_COMMIT,
        "prompt": raw.get("prompt") or "",
        "instructions": raw.get("instructions") or "",
        "params_json": json_dumps(raw.get("params") or {}),
        "files_json": json_dumps(local_files),
        "width": raw.get("width"),
        "height": raw.get("height"),
    }


def map_shot_template(raw: dict[str, Any]) -> dict[str, Any]:
    """Map one jxd ``origin=shots`` explainer shot into a ``motions`` row."""
    slug = raw["id"].removeprefix("shots-")
    frames = raw.get("frames")
    fps = raw.get("fps") or 30
    duration = round(frames / fps, 3) if isinstance(frames, (int, float)) and fps else None
    source = raw.get("source") or ""
    files = _dedupe([source, *(raw.get("files") or []), raw.get("paramsFile") or ""])
    local_files = [_shots_local(path) for path in files if "shot-library/" in path]
    deps_raw = raw.get("deps") or {}
    if isinstance(deps_raw, dict):
        dependencies = [f"{name}@{version}" for name, version in deps_raw.items()]
    else:
        dependencies = [str(dep) for dep in deps_raw]
    poster = _media(_poster_relative(raw["id"]))
    category = raw.get("category") or "讲解镜头"
    return {
        "id": f"shots:{slug}",
        "source": "shots",
        "upstream_id": raw["id"],
        "variant_key": None,
        "title": raw.get("title") or slug,
        "summary": raw.get("description") or "",
        "looks_like": raw.get("description") or "",
        "use_for": "",
        "avoid_for": "",
        "intention": "",
        "energy": "",
        "category": category,
        "category_label": category,
        "tags_json": json_dumps(_dedupe([*(raw.get("tags") or []), category, "讲解镜头"])),
        "vibe": "",
        "tier": "jxd-shots",
        "duration_text": f"{int(frames)}f · {int(fps)}fps" if isinstance(frames, (int, float)) else "",
        "duration_frames": float(frames) if isinstance(frames, (int, float)) else None,
        "fps": float(fps) if fps else None,
        "duration_seconds": duration,
        "dependencies_json": json_dumps(dependencies),
        "docs_url": _blob(source or "sources/local/remotion-code-motion-explainer"),
        "source_url": _blob(source or "sources/local/remotion-code-motion-explainer"),
        "code_urls_json": json_dumps([_raw(path) for path in files]),
        "preview_url": poster,
        "poster_url": poster,
        "remote_preview_url": None,
        "preview_kind": "image",
        "license": "MIT",
        "license_url": SHOTS_LICENSE_URL,
        "attribution": "remotion-code-motion-explainer shot library by Bingo and Vibe Motion contributors · MIT License · via jxd-vibemotion-library",
        "upstream_revision": JXD_COMMIT,
        "prompt": raw.get("prompt") or "",
        "instructions": raw.get("instructions") or "",
        "params_json": json_dumps(raw.get("params") or {}),
        "files_json": json_dumps(local_files),
        "width": raw.get("width"),
        "height": raw.get("height"),
    }


def map_font(raw: dict[str, Any], zh_names: dict[str, str]) -> dict[str, Any]:
    family = raw.get("family") or raw.get("title") or ""
    origin = raw.get("origin") or "remocn"
    bundled = bool(raw.get("mediaPath"))
    title = raw.get("title") or family
    description = raw.get("description") or ""
    return {
        "id": raw["id"],
        "origin": origin,
        "family": family,
        "title": title,
        "category": raw.get("category") or "",
        "description": description,
        "description_zh": zh_names.get(family) or zh_names.get(title) or "",
        "tags_json": json_dumps(raw.get("tags") or []),
        "version": str(raw.get("version") or ""),
        "dependencies_json": json_dumps(raw.get("deps") or {}),
        "call_json": json_dumps(raw.get("call") or {}),
        "media_url": _media(f"fonts/{Path(raw['mediaPath']).name}") if bundled else None,
        "source_text": raw.get("sourceText") or "",
        "source_url": _blob(raw.get("source") or "data/fonts.json") if bundled is False else f"{JXD_REPO_URL}/blob/{JXD_COMMIT}/data/fonts.json",
        "license": "开放字体许可" if bundled else "本机系统字体",
        "license_url": FONTS_LICENSE_URL if bundled else "",
        "attribution": (
            f"Google Fonts · {family} · via @remotion/google-fonts · 许可见 licenses/fonts.txt"
            if bundled
            else f"{family} · 需本机已安装并遵守该字体的授权条款"
        ),
        "upstream_revision": JXD_COMMIT,
    }


def parse_duration(value: Any) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return round(float(value), 3)
    text = str(value).strip()
    if not text:
        return None
    if ":" in text:
        parts = text.split(":")
        try:
            numbers = [float(part) for part in parts]
        except ValueError:
            return None
        total = 0.0
        for number in numbers:
            total = total * 60 + number
        return round(total, 3)
    match = re.search(r"(\d+(?:\.\d+)?)\s*(?:s|sec|seconds?)?$", text)
    if match:
        return round(float(match.group(1)), 3)
    return None


def _local_sound_target(original_file: str) -> tuple[str, str]:
    """Return ``(category, relative_target)`` for one local jxd sound file."""
    for marker in ("/sfx/", "/cues/"):
        if marker in original_file:
            tail = original_file.split(marker, 1)[1]
            parts = tail.split("/")
            if len(parts) >= 2:
                return parts[0], f"{parts[0]}/{parts[-1]}"
            return "", parts[-1]
    name = Path(original_file).name
    return "", name


def map_local_sound(raw: dict[str, Any], zh_titles: dict[str, str]) -> dict[str, Any]:
    original_file = raw.get("file") or ""
    category, relative_target = _local_sound_target(original_file)
    title = raw.get("title") or Path(original_file).stem
    title_zh = zh_titles.get(title.strip().lower(), "")
    license_name = raw.get("license") or ""
    category_label = SOUND_CATEGORY_LABELS.get(category, category or "音效")
    tags = _dedupe([category_label, title_zh, "本地可试听", license_name])
    return {
        "id": raw["key"],
        "origin": "local",
        "local": 1,
        "category": category,
        "category_label": category_label,
        "title": title,
        "title_zh": title_zh,
        "description": raw.get("desc") or "",
        "duration_seconds": parse_duration(raw.get("dur")),
        "license": license_name,
        "license_url": raw.get("licenseUrl") or "",
        "page_url": raw.get("page") or "",
        "preview_url": "",
        "author": raw.get("author") or "",
        "credit": raw.get("credit") or "",
        "file_url": _media(f"sounds/{relative_target}"),
        "sha256": raw.get("sha256") or "",
        "tags_json": json_dumps(tags),
        "_target": relative_target,
        "_source": original_file,
    }


def map_online_sound(raw: dict[str, Any]) -> dict[str, Any]:
    key = raw.get("key") or ""
    prefix = key.split(":", 1)[0] if ":" in key else ""
    origin, origin_label = ONLINE_SOUND_ORIGINS.get(prefix, ("external", "外站索引"))
    title = raw.get("title") or key
    license_name = raw.get("license") or ""
    tags = _dedupe([origin_label, license_name, "外站索引"])
    return {
        "id": key,
        "origin": origin,
        "local": 0,
        "category": "",
        "category_label": origin_label,
        "title": title,
        "title_zh": "",
        "description": raw.get("desc") or "",
        "duration_seconds": parse_duration(raw.get("dur")),
        "license": license_name,
        "license_url": raw.get("licenseUrl") or "",
        "page_url": raw.get("page") or "",
        "preview_url": raw.get("preview") or "",
        "author": raw.get("author") or "",
        "credit": raw.get("credit") or "",
        "file_url": "",
        "sha256": "",
        "tags_json": json_dumps(tags),
    }


def map_atlas_style(
    raw: dict[str, Any],
    zh_alias: str,
    fetched: dict[str, Any] | None,
    poster_exists: bool,
) -> dict[str, Any]:
    slug = raw["id"].removeprefix("atlas-")
    effect = (fetched or {}).get("effect") or {}
    body = [part for part in effect.get("body") or [] if isinstance(part, dict) and part.get("text")]
    summary = ""
    for part in body:
        if str(part.get("label") or "").lower() in {"principle", "identify"}:
            summary = str(part.get("text") or "")
            break
    if not summary:
        summary = str(effect.get("short") or "")
    detail = {}
    if effect:
        detail = {
            **effect,
            "article": (fetched or {}).get("article") or f"/effect/{slug}",
        }
    tags = _dedupe([*(raw.get("tags") or []), zh_alias, raw.get("category") or ""])
    return {
        "id": raw["id"],
        "origin": "atlas",
        "group_key": "atlas",
        "category": raw.get("category") or "",
        "category_label": raw.get("category") or "",
        "title": effect.get("title") or raw.get("title") or slug,
        "title_zh": zh_alias,
        "summary": summary,
        "prompt": (fetched or {}).get("prompt") or "",
        "body_json": json_dumps(body),
        "detail_json": json_dumps(detail),
        "palette_json": "{}",
        "tokens_json": "{}",
        "source_text": "",
        "tags_json": json_dumps(tags),
        "poster_url": _media(f"atlas/images/{slug}.webp") if poster_exists else None,
        "source_url": f"{ATLAS_BASE_URL}/effect/{slug}",
        "license": "图片与资料按原署名许可使用",
        "license_url": f"{ATLAS_BASE_URL}/effect/{slug}",
        "attribution": str(effect.get("credit") or "Atlas of Visual Effects（含 AI 生成示意图与第三方图片）"),
        "upstream_revision": JXD_COMMIT,
    }


def map_local_style(raw: dict[str, Any], poster_exists: bool) -> dict[str, Any]:
    origin = raw.get("origin") or "user"
    title = raw.get("title") or raw["id"]
    palette = raw.get("palette") or {}
    tokens = raw.get("tokens") or raw.get("params") or {}
    tags = _dedupe([*(raw.get("tags") or []), raw.get("category") or ""])
    summary = raw.get("description") or ""
    if origin == "effects":
        license_name = "MIT"
        license_url = EFFECTS_LICENSE_URL
        attribution = "video-effects theme by Vivek Agarwal · MIT License · via jxd-vibemotion-library"
        if isinstance(tokens, dict) and tokens:
            scheme = {"dark": "深色主题", "light": "浅色主题"}.get(str(tokens.get("scheme") or ""), "主题令牌")
            bits = [scheme]
            if tokens.get("display"):
                bits.append(f"标题字 {tokens['display']}")
            if tokens.get("text"):
                bits.append(f"正文字 {tokens['text']}")
            if tokens.get("radius") is not None:
                bits.append(f"圆角 {tokens['radius']}")
            if tokens.get("stroke") is not None:
                bits.append(f"描边 {tokens['stroke']}")
            summary = " · ".join(bits)
    else:
        license_name = "非商业使用许可（江小道动效素材库）"
        license_url = JXD_LICENSE_URL
        attribution = "江小道动效素材库 · 非商业使用许可 · 第三方内容见 THIRD_PARTY.md"
    source = raw.get("source") or ""
    detail = {
        key: raw.get(key)
        for key in ("stylesheet", "paletteDemo", "compatible", "compatibleOrigins", "contract", "target", "sampledColors")
        if raw.get(key) not in (None, "", [], {})
    }
    detail["source"] = source
    detail["instructions"] = raw.get("instructions") or ""
    return {
        "id": raw["id"],
        "origin": origin,
        "group_key": "palette",
        "category": raw.get("category") or "配色主题",
        "category_label": raw.get("category") or "配色主题",
        "title": title,
        "title_zh": "",
        "summary": summary,
        "prompt": raw.get("prompt") or "",
        "body_json": "[]",
        "detail_json": json_dumps(detail),
        "palette_json": json_dumps(palette),
        "tokens_json": json_dumps(tokens),
        "source_text": raw.get("sourceText") or "",
        "tags_json": json_dumps(tags),
        "poster_url": _media(_poster_relative(raw["id"])) if poster_exists else None,
        "source_url": _blob(source) if source else None,
        "license": license_name,
        "license_url": license_url,
        "attribution": attribution,
        "upstream_revision": JXD_COMMIT,
    }


# ---------------------------------------------------------------------------
# Atlas cache (public read-only API)
# ---------------------------------------------------------------------------


def _atlas_slug(style_id: str) -> str:
    match = re.fullmatch(r"atlas-([a-z0-9][a-z0-9-]{0,99})", style_id)
    if not match:
        raise ValueError(f"无效的风格编号：{style_id}")
    return match.group(1)


def _atlas_validate(raw: bytes, slug: str) -> dict[str, Any]:
    info = json.loads(raw)
    if (
        not isinstance(info, dict)
        or info.get("requestedSlug") != slug
        or not isinstance(info.get("effect"), dict)
        or not isinstance(info.get("prompt"), str)
    ):
        raise ValueError("风格资料格式异常")
    return info


def _atlas_image_path(effect: dict[str, Any]) -> str:
    path = effect.get("image")
    if isinstance(path, str) and re.fullmatch(r"/images/fx/[A-Za-z0-9_-]+\.webp", path):
        return path
    slide = effect.get("slide")
    if isinstance(slide, int) and 0 < slide <= 99999:
        return f"/images/fx/s{slide:03d}.webp"
    raise ValueError("没有可用的风格预览图")


def _wait_webp(header: bytes, size: int) -> bool:
    return size > 16 and header[:4] == b"RIFF" and header[8:12] == b"WEBP" and int.from_bytes(header[4:8], "little") + 8 == size


def _write_atomic(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".part")
    tmp.write_bytes(data)
    os.replace(tmp, path)


def fetch_atlas_entry(slug: str, client: httpx.Client, *, refresh: bool = False) -> dict[str, Any]:
    """Fetch and cache one Atlas effect JSON. Returns the parsed entry."""
    json_path = JXD_ATLAS_ENTRY_DIR / f"{slug}.json"
    if json_path.is_file() and not refresh:
        try:
            return _atlas_validate(json_path.read_bytes(), slug)
        except (OSError, ValueError):
            pass
    url = f"{ATLAS_BASE_URL}/api/public/atlas/effects/{slug}"
    last_error: Exception | None = None
    for _ in range(2):
        try:
            response = client.get(url)
            if response.status_code != 200:
                raise OSError(f"HTTP {response.status_code}")
            raw = response.content
            info = _atlas_validate(raw, slug)
            _write_atomic(json_path, raw)
            return info
        except Exception as exc:  # noqa: BLE001 - retry once, then report
            last_error = exc
    raise OSError(f"图谱资料获取失败：{last_error}")


def fetch_atlas_poster(slug: str, effect: dict[str, Any], client: httpx.Client, *, refresh: bool = False) -> Path:
    """Download and cache the reference webp for one Atlas effect."""
    image_path = JXD_ATLAS_IMAGE_DIR / f"{slug}.webp"
    if image_path.is_file() and not refresh:
        with image_path.open("rb") as handle:
            header = handle.read(12)
        if _wait_webp(header, image_path.stat().st_size):
            return image_path
    url = ATLAS_BASE_URL + _atlas_image_path(effect)
    last_error: Exception | None = None
    for _ in range(2):
        try:
            response = client.get(url)
            if response.status_code != 200:
                raise OSError(f"HTTP {response.status_code}")
            data = response.content
            if not _wait_webp(data[:12], len(data)):
                raise ValueError("预览图格式异常")
            _write_atomic(image_path, data)
            return image_path
        except Exception as exc:  # noqa: BLE001
            last_error = exc
    raise OSError(f"图谱预览获取失败：{last_error}")


def _fetch_one_atlas(slug: str, refresh: bool, workers: int) -> dict[str, Any]:
    timeout = httpx.Timeout(25.0, connect=10.0)
    headers = {"User-Agent": "PersonalMotionHub/1.0 (local personal library)"}
    with httpx.Client(timeout=timeout, follow_redirects=True, headers=headers) as client:
        try:
            info = fetch_atlas_entry(slug, client, refresh=refresh)
        except Exception as exc:  # noqa: BLE001
            return {"slug": slug, "ok": False, "error": f"资料：{exc}"}
        try:
            fetch_atlas_poster(slug, info["effect"], client, refresh=refresh)
        except Exception as exc:  # noqa: BLE001
            return {"slug": slug, "ok": False, "info": info, "error": f"预览：{exc}"}
        return {"slug": slug, "ok": True, "info": info}


def cache_atlas(slugs: list[str], progress: Progress = None, *, workers: int = 5, refresh: bool = False) -> dict[str, Any]:
    total = len(slugs)
    ok = 0
    errors: list[dict[str, str]] = []
    done = 0
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(_fetch_one_atlas, slug, refresh, workers) for slug in slugs]
        for future in as_completed(futures):
            result = future.result()
            done += 1
            if result.get("ok"):
                ok += 1
            else:
                errors.append({"slug": result["slug"], "error": str(result.get("error"))})
            if done % 12 == 0 or done == total:
                report(progress, f"缓存 Atlas 图谱资料与预览 {done}/{total}", done / max(1, total))
    return {"total": total, "ok": ok, "failed": len(errors), "errors": errors[:40]}


# ---------------------------------------------------------------------------
# Database upserts
# ---------------------------------------------------------------------------

JXD_MOTION_COLUMNS = [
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
    "prompt",
    "instructions",
    "params_json",
    "files_json",
    "width",
    "height",
]


def _upsert_jxd_motions(items: list[dict[str, Any]]) -> None:
    if not items:
        return
    stamp = now_iso()
    update_cols = [column for column in JXD_MOTION_COLUMNS if column != "id"]
    placeholders = ",".join("?" for _ in JXD_MOTION_COLUMNS)
    set_clause = ", ".join(f"{column}=excluded.{column}" for column in update_cols)
    sql = (
        f"INSERT INTO motions ({','.join(JXD_MOTION_COLUMNS)}, status, created_at, updated_at) "
        f"VALUES ({placeholders}, 'candidate', ?, ?) "
        f"ON CONFLICT(id) DO UPDATE SET {set_clause}, updated_at=excluded.updated_at"
    )
    with db() as conn:
        for item in items:
            values = [item.get(column) for column in JXD_MOTION_COLUMNS]
            conn.execute(sql, (*values, stamp, stamp))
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


STYLE_COLUMNS = [
    "id",
    "origin",
    "group_key",
    "category",
    "category_label",
    "title",
    "title_zh",
    "summary",
    "prompt",
    "body_json",
    "detail_json",
    "palette_json",
    "tokens_json",
    "source_text",
    "tags_json",
    "poster_url",
    "source_url",
    "license",
    "license_url",
    "attribution",
    "upstream_revision",
]


def _upsert_rows(table: str, columns: list[str], items: list[dict[str, Any]]) -> None:
    if not items:
        return
    stamp = now_iso()
    update_cols = [column for column in columns if column != "id"]
    placeholders = ",".join("?" for _ in columns)
    set_clause = ", ".join(f"{column}=excluded.{column}" for column in update_cols)
    sql = (
        f"INSERT INTO {table} ({','.join(columns)}, created_at, updated_at) "
        f"VALUES ({placeholders}, ?, ?) "
        f"ON CONFLICT(id) DO UPDATE SET {set_clause}, updated_at=excluded.updated_at"
    )
    with db() as conn:
        for item in items:
            conn.execute(sql, (*[item.get(column) for column in columns], stamp, stamp))


FONT_COLUMNS = [
    "id",
    "origin",
    "family",
    "title",
    "category",
    "description",
    "description_zh",
    "tags_json",
    "version",
    "dependencies_json",
    "call_json",
    "media_url",
    "source_text",
    "source_url",
    "license",
    "license_url",
    "attribution",
    "upstream_revision",
]

SOUND_COLUMNS = [
    "id",
    "origin",
    "local",
    "category",
    "category_label",
    "title",
    "title_zh",
    "description",
    "duration_seconds",
    "license",
    "license_url",
    "page_url",
    "preview_url",
    "author",
    "credit",
    "file_url",
    "sha256",
    "tags_json",
]


# ---------------------------------------------------------------------------
# Style embeddings
# ---------------------------------------------------------------------------


def _style_doc(row: dict[str, Any]) -> str:
    tags = " ".join(json_loads(row.get("tags_json"), []))
    body = json_loads(row.get("body_json"), [])
    body_text = " ".join(str(part.get("text") or "") for part in body if isinstance(part, dict))
    palette = json_loads(row.get("palette_json"), {})
    palette_text = " ".join(f"{name} {value}" for name, value in palette.items()) if isinstance(palette, dict) else ""
    tokens = json_loads(row.get("tokens_json"), {})
    token_text = ""
    if isinstance(tokens, dict):
        token_text = " ".join(str(tokens.get(key) or "") for key in ("name", "display", "text", "font"))
    parts = [
        row.get("title") or "",
        row.get("title_zh") or "",
        row.get("category_label") or "",
        row.get("summary") or "",
        row.get("prompt") or "",
        body_text,
        palette_text,
        token_text,
        tags,
    ]
    return "passage: " + " \n".join(part for part in parts if part).strip()


def _doc_hash(text: str) -> str:
    return hashlib.sha256((MODEL_ID + "\n" + text).encode("utf-8")).hexdigest()


def rebuild_style_embeddings(*, force: bool = False, progress: Progress = None, batch_size: int = 16) -> dict[str, Any]:
    if not model_ready():
        return {"embedded": 0, "total": 0, "skipped": "semantic model not ready"}
    with db() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM styles ORDER BY rowid").fetchall()]
        existing = {
            row["style_id"]: row["doc_hash"]
            for row in conn.execute("SELECT style_id, doc_hash FROM style_embeddings").fetchall()
        }
    pending: list[tuple[str, str, str]] = []
    for row in rows:
        text = _style_doc(row)
        digest = _doc_hash(text)
        if force or existing.get(row["id"]) != digest:
            pending.append((row["id"], text, digest))
    if not pending:
        report(progress, "风格语义索引已是最新", 1.0)
        return {"embedded": 0, "total": len(rows)}
    done = 0
    for offset in range(0, len(pending), batch_size):
        batch = pending[offset : offset + batch_size]
        vectors = encode_texts([item[1] for item in batch])
        stamp = now_iso()
        with db() as conn:
            for (style_id, _text, digest), vector in zip(batch, vectors):
                conn.execute(
                    """
                    INSERT INTO style_embeddings(style_id, model, dim, vector, doc_hash, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(style_id) DO UPDATE SET
                        model=excluded.model, dim=excluded.dim, vector=excluded.vector,
                        doc_hash=excluded.doc_hash, updated_at=excluded.updated_at
                    """,
                    (style_id, MODEL_ID, int(vector.shape[0]), vector.tobytes(), digest, stamp),
                )
        done += len(batch)
        report(progress, f"建立风格语义向量 {done}/{len(pending)}", done / max(1, len(pending)))
    with db() as conn:
        conn.execute("DELETE FROM style_embeddings WHERE style_id NOT IN (SELECT id FROM styles)")
    return {"embedded": len(pending), "total": len(rows)}


# ---------------------------------------------------------------------------
# Import entry point
# ---------------------------------------------------------------------------


def _copy_static_assets(source_dir: Path, effects: list[dict[str, Any]], shots: list[dict[str, Any]], local_styles: list[dict[str, Any]], local_sounds: list[dict[str, Any]]) -> dict[str, Any]:
    copied = {"posters": 0, "fonts": 0, "sounds": 0, "sources": 0, "licenses": 0}
    # New motion posters.
    for raw in [*effects, *shots]:
        poster = raw.get("posterPath")
        if poster and _copy_file(source_dir / poster, JXD_POSTER_DIR / f"{raw['id']}.jpg"):
            copied["posters"] += 1
    # Palette / theme posters when the upstream ships one.
    for raw in local_styles:
        poster = raw.get("posterPath")
        if poster and _copy_file(source_dir / poster, JXD_POSTER_DIR / f"{raw['id']}.jpg"):
            copied["posters"] += 1
    # Fonts (the bundled woff2 subsets live under public/fonts).
    catalog = _read_json(source_dir / "data/catalog.json", []) or []
    for raw in catalog:
        if raw.get("kind") == "font" and raw.get("mediaPath") and _copy_file(source_dir / raw["mediaPath"], JXD_FONT_DIR / Path(raw["mediaPath"]).name):
            copied["fonts"] += 1
    # Local sounds.
    for raw in local_sounds:
        category, target = _local_sound_target(raw.get("file") or "")
        if raw.get("file") and _copy_file(source_dir / raw["file"], JXD_SOUND_DIR / target):
            copied["sounds"] += 1
    # Source code needed when a template is adopted into the formal library.
    copied["sources"] += _copy_tree(source_dir / "sources/effects/src", JXD_SOURCE_DIR / "effects" / "src")
    copied["sources"] += _copy_file(source_dir / "sources/effects/LICENSE", JXD_SOURCE_DIR / "effects" / "LICENSE") and 1 or 0
    copied["sources"] += _copy_file(source_dir / "sources/effects/public/ASSETS.md", JXD_SOURCE_DIR / "effects" / "ASSETS.md") and 1 or 0
    shot_lib = source_dir / "sources/local/remotion-code-motion-explainer/assets/shot-library"
    copied["sources"] += _copy_tree(shot_lib, JXD_SOURCE_DIR / "shot-library")
    # License and attribution documents.
    for relative in ("LICENSE", "THIRD_PARTY.md", "licenses/fonts.txt", "licenses/local.txt", "data/atlas-credits.md"):
        src = source_dir / relative
        name = relative.replace("/", "__")
        if _copy_file(src, JXD_LICENSE_DIR / name):
            copied["licenses"] += 1
    return copied


def import_jxd(
    source_dir: str | Path,
    *,
    progress: Progress = None,
    fetch_remote_atlas: bool = True,
    refresh_atlas: bool = False,
    rebuild_vectors: bool = True,
    atlas_workers: int = 5,
    manage_state: bool = True,
) -> dict[str, Any]:
    """Import jxd-vibemotion-library from a local clone.

    ``fetch_remote_atlas`` downloads the 504 Atlas entries/posters that are not
    bundled in the jxd repository (it only bundles their credits). Already
    cached files are reused, so an interrupted run can simply be repeated.
    """
    source_dir = Path(source_dir).expanduser().resolve()
    catalog_path = source_dir / "data/catalog.json"
    if not catalog_path.is_file():
        raise FileNotFoundError(f"找不到江小道素材库目录：{source_dir}")
    if not _lock.acquire(blocking=False):
        raise RuntimeError("已有导入任务正在运行")
    if manage_state:
        _set_state(running=True, stage="starting", message="读取江小道素材库目录", progress=0.0, error=None, started_at=now_iso(), finished_at=None)
    try:
        catalog: list[dict[str, Any]] = _read_json(catalog_path, []) or []
        effects = [item for item in catalog if item.get("kind") == "template" and item.get("origin") == "effects"]
        shots = [item for item in catalog if item.get("kind") == "template" and item.get("origin") == "shots"]
        atlas_styles = [item for item in catalog if item.get("kind") == "style" and item.get("origin") == "atlas"]
        local_styles = [item for item in catalog if item.get("kind") == "style" and item.get("origin") != "atlas"]
        fonts_raw = [item for item in catalog if item.get("kind") == "font"]
        sound_local_raw = (_read_json(source_dir / "support/sound/catalog/local_index.json", {}) or {}).get("items") or []
        sound_online_raw = _read_json(source_dir / "support/sound/online.json", {}) or {}
        if isinstance(sound_online_raw, dict):
            sound_online_raw = list(sound_online_raw.values())
        atlas_zh = _read_tsv_map(source_dir / "taxonomy/atlas.tsv")
        font_zh = _read_tsv_map(source_dir / "taxonomy/fonts.tsv")
        sound_zh = _read_tsv_map(source_dir / "taxonomy/sound-titles.tsv", lower_key=True)
        report(progress, "固定预览图、字体、音效原件与源码", 0.03)
        copy_stats = _copy_static_assets(source_dir, effects, shots, local_styles, sound_local_raw)

        atlas_result: dict[str, Any] = {"total": len(atlas_styles), "ok": 0, "failed": 0, "errors": []}
        if fetch_remote_atlas and atlas_styles:
            slugs = [_atlas_slug(item["id"]) for item in atlas_styles]
            atlas_result = cache_atlas(slugs, lambda msg, frac: report(progress, msg, 0.05 + frac * 0.55), workers=atlas_workers, refresh=refresh_atlas)
        else:
            cached = sum(
                1
                for item in atlas_styles
                if (JXD_ATLAS_IMAGE_DIR / f"{_atlas_slug(item['id'])}.webp").is_file()
            )
            atlas_result = {"total": len(atlas_styles), "ok": cached, "failed": len(atlas_styles) - cached, "errors": [], "skipped": True}

        report(progress, "写入动效、视觉风格、字体与音效目录", 0.64)
        motion_items = [map_effect_template(item) for item in effects] + [map_shot_template(item) for item in shots]
        _upsert_jxd_motions(motion_items)

        style_items: list[dict[str, Any]] = []
        for raw in atlas_styles:
            slug = _atlas_slug(raw["id"])
            info = _read_json(JXD_ATLAS_ENTRY_DIR / f"{slug}.json")
            poster_exists = (JXD_ATLAS_IMAGE_DIR / f"{slug}.webp").is_file()
            style_items.append(map_atlas_style(raw, atlas_zh.get(slug, ""), info, poster_exists))
        for raw in local_styles:
            poster_exists = (JXD_POSTER_DIR / f"{raw['id']}.jpg").is_file()
            style_items.append(map_local_style(raw, poster_exists))
        _upsert_rows("styles", STYLE_COLUMNS, style_items)

        font_items = [map_font(raw, font_zh) for raw in fonts_raw]
        _upsert_rows("fonts", FONT_COLUMNS, font_items)

        sound_items: list[dict[str, Any]] = []
        for raw in sound_local_raw:
            mapped = map_local_sound(raw, sound_zh)
            mapped.pop("_target", None)
            mapped.pop("_source", None)
            sound_items.append(mapped)
        sound_items.extend(map_online_sound(raw) for raw in sound_online_raw)
        _upsert_rows("sounds", SOUND_COLUMNS, sound_items)

        vector_result: dict[str, Any] = {}
        if rebuild_vectors:
            from .embeddings import rebuild_embeddings

            def motion_progress(message: str, fraction: float) -> None:
                report(progress, message, 0.68 + fraction * 0.16)

            def style_progress(message: str, fraction: float) -> None:
                report(progress, message, 0.84 + fraction * 0.16)

            vector_result["motions"] = rebuild_embeddings(force=False, progress=motion_progress)
            vector_result["styles"] = rebuild_style_embeddings(progress=style_progress)

        stamp = now_iso()
        summary = {
            "source": str(source_dir),
            "revision": JXD_COMMIT,
            "imported_at": stamp,
            "motions": {"effects": len(effects), "shots": len(shots), "total": len(motion_items)},
            "styles": {"atlas": len(atlas_styles), "palette": len(local_styles), "total": len(style_items)},
            "fonts": {"total": len(font_items), "bundled": sum(1 for item in font_items if item.get("media_url")), "system": sum(1 for item in font_items if not item.get("media_url"))},
            "sounds": {"local": len(sound_local_raw), "online": len(sound_online_raw), "total": len(sound_items)},
            "copied": copy_stats,
            "atlas": atlas_result,
            "vectors": vector_result,
        }
        with db() as conn:
            set_setting(conn, "jxd_import", summary)
        if manage_state:
            _set_state(running=False, stage="done", message="江小道素材导入完成", progress=1.0, finished_at=stamp, last_result=summary)
        return summary
    except Exception as exc:
        if manage_state:
            _set_state(running=False, stage="error", error=str(exc), message=str(exc), finished_at=now_iso())
        raise
    finally:
        _lock.release()
