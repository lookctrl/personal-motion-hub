from __future__ import annotations

import hashlib
import json
import math
import os
import re
import shutil
import signal
import subprocess
import threading
import time
import uuid
from functools import wraps
from pathlib import Path
from typing import Any

from ..config import (
    BGM_AUDIO_DIR,
    JXD_FONT_DIR,
    JXD_SOUND_DIR,
    ROOT,
    RENDERER_DIR,
    RENDERER_PUBLIC_DIR,
    STUDIO_COVER_DIR,
    STUDIO_DIR,
    STUDIO_OUTPUT_DIR,
    STUDIO_TMP_DIR,
)
from ..db import db, json_dumps, json_loads, now_iso
from .activity import log_activity
from .background_music import (
    get_background_music,
    list_background_music,
)
from .collected import get_collected
from .library_assets import get_font, get_sound, get_style, search_fonts, search_sounds, search_styles
from .motion_selection import (
    QUALITY_THRESHOLD,
    is_builtin_native_motion,
    relevance_score,
    runtime_category,
    score_motion,
    select_motion_for_scene,
)
from .native_motion_runtime import (
    runtime_key,
    stage_plan_native_motions,
    write_native_entry,
)
from .motions import adopt_motion, get_motion, search_motions, unadopt_motion
from .works import find_work_by_sha256, get_work, publish_work


_render_start_lock = threading.Lock()
_final_review_lock = threading.Lock()
_render_registry_lock = threading.Lock()
_render_cancel_events: dict[str, threading.Event] = {}
_render_processes: dict[str, subprocess.Popen[str]] = {}


class RenderCancelled(RuntimeError):
    """Raised when the user cancels a running Remotion render."""


RECIPES: tuple[dict[str, Any], ...] = (
    {
        "key": "launch",
        "title": "品牌发布",
        "description": "用一个明确记忆点串联产品、品牌与收尾。",
        "samplePrompt": "为一款本地 AI 动效工作台做 15 秒发布短片。\n先亮出核心理念，再展示三个能力，最后落品牌名。",
        "durationSeconds": 15,
        "aspectRatio": "16:9",
        "tone": "大胆、清晰、有节奏",
        "defaultStyleId": "effects-theme-studio",
        "defaultFontId": "remocn-font-archivoblack",
        "defaultSoundCategory": "impact",
        "outro": "现在，开始创作",
        "palette": {
            "bg": "#14131a",
            "bg2": "#0b0a10",
            "ink": "#ffffff",
            "muted": "#a8a4b5",
            "accent": "#c77dff",
            "accent2": "#ffd166",
            "panel": "#221f2c",
        },
    },
    {
        "key": "explainer",
        "title": "知识讲解",
        "description": "把观点拆成结论、过程和下一步。",
        "samplePrompt": "用一条干净的 MG 动画讲清什么是可复现动效。\n先说清问题，再展示素材、计划和渲染三个步骤。",
        "durationSeconds": 18,
        "aspectRatio": "16:9",
        "tone": "克制、清楚、可信",
        "defaultStyleId": "effects-theme-broadsheet",
        "defaultFontId": "remocn-font-archivo",
        "defaultSoundCategory": "ui",
        "outro": "把方法留在画面里",
        "palette": {
            "bg": "#faf7f0",
            "bg2": "#ece7dc",
            "ink": "#14120e",
            "muted": "#57534e",
            "accent": "#c2410c",
            "accent2": "#1d4ed8",
            "panel": "#ffffff",
        },
    },
    {
        "key": "data",
        "title": "数据叙事",
        "description": "让数字、趋势与结论形成清楚的视觉层级。",
        "samplePrompt": "做一条年度复盘动效，突出效率提升、资产增长和交付缩短。\n用数据卡片、柱状图和一句结论收尾。",
        "durationSeconds": 12,
        "aspectRatio": "16:9",
        "tone": "理性、快速、有力度",
        "defaultStyleId": "style-grid",
        "defaultFontId": "remocn-font-azeretmono",
        "defaultSoundCategory": "counter",
        "outro": "每一帧，都有依据",
        "palette": {
            "bg": "#0a1c1f",
            "bg2": "#071315",
            "ink": "#f0f7ed",
            "muted": "#87a49e",
            "accent": "#83e2c0",
            "accent2": "#ffd166",
            "panel": "#1f3436",
        },
    },
)

STYLE_PALETTE_OVERRIDES: dict[str, dict[str, str]] = {
    "atlas-kinetic-typography": {
        "bg": "#f4ebdd",
        "bg2": "#d8ccb8",
        "ink": "#17130f",
        "muted": "#5f564c",
        "accent": "#e4572e",
        "accent2": "#2b7a78",
        "panel": "#fff8ed",
    },
}

STYLE_PROMPT_OVERRIDES: dict[str, str] = {
    "atlas-kinetic-typography": (
        "将文字作为画面主角，通过阶梯式位置残影、字重缩放、倾斜基线和"
        "有方向的运动拖影表现速度；采用克制的二十世纪中期现代主义配色，"
        "让文字围绕关键信息组织。"
    ),
}

RATIO_PARTS: dict[str, tuple[int, int]] = {
    "16:9": (16, 9),
    "9:16": (9, 16),
    "1:1": (1, 1),
}
RATIO_SIZES: dict[str, tuple[int, int]] = {
    "16:9": (1280, 720),
    "9:16": (720, 1280),
    "1:1": (720, 720),
}
SUPPORTED_FPS = (24, 25, 30, 50, 60)
MAX_RENDER_PIXELS = 8_500_000
MAX_RENDER_SIDE = 4096

def _recipe(key: str | None) -> dict[str, Any]:
    for recipe in RECIPES:
        if recipe["key"] == key:
            return recipe
    return RECIPES[0]


def _public_recipe(recipe: dict[str, Any]) -> dict[str, Any]:
    return {
        "key": recipe["key"],
        "title": recipe["title"],
        "description": recipe["description"],
        "samplePrompt": recipe["samplePrompt"],
        "durationSeconds": recipe["durationSeconds"],
        "aspectRatio": recipe["aspectRatio"],
        "tone": recipe["tone"],
        "palette": recipe["palette"],
    }


def _clamp_int(value: Any, minimum: int, maximum: int, fallback: int) -> int:
    try:
        number = int(round(float(value)))
    except (TypeError, ValueError):
        number = fallback
    return min(maximum, max(minimum, number))


def _dimensions_match_ratio(width: int, height: int, aspect_ratio: str) -> bool:
    ratio_width, ratio_height = RATIO_PARTS[aspect_ratio]
    expected = ratio_width / ratio_height
    actual = width / height
    return abs(expected - actual) <= 0.006


def _normalise_dimensions(payload: dict[str, Any], aspect_ratio: str) -> tuple[int, int]:
    try:
        width = int(payload.get("width") or 0)
        height = int(payload.get("height") or 0)
    except (TypeError, ValueError):
        width, height = RATIO_SIZES[aspect_ratio]
    valid = (
        width > 0
        and height > 0
        and width % 2 == 0
        and height % 2 == 0
        and max(width, height) <= MAX_RENDER_SIDE
        and width * height <= MAX_RENDER_PIXELS
        and _dimensions_match_ratio(width, height, aspect_ratio)
    )
    return (width, height) if valid else RATIO_SIZES[aspect_ratio]


def _clean_text(value: Any, limit: int = 20000) -> str:
    return str(value or "").replace("\r\n", "\n").replace("\r", "\n").strip()[:limit]


def _first_sentence(text: str, limit: int = 34) -> str:
    part = re.split(r"[\n。！？!?；;]", text, maxsplit=1)[0].strip()
    part = re.sub(r"^(?:标题|主题|需求|提示词)\s*[：:]\s*", "", part)
    if not part:
        return ""
    return part if len(part) <= limit else part[:limit].rstrip("，,、 ")


def _strip_prompt_prefix(value: str) -> str:
    cleaned = re.sub(
        r"^(?:请|帮我|帮忙)?(?:做|制作|生成)(?:一条|一支|一段|一个)?\s*"
        r"(?:\d+\s*秒(?:的)?)?\s*",
        "",
        value.strip(),
    )
    cleaned = re.sub(r"^(?:的|一个|一条|一支|一段)\s*", "", cleaned)
    return cleaned.strip(" ，,、：:")


def _derive_title(prompt: str, recipe: dict[str, Any]) -> str:
    first_clause = re.split(r"[，,。！？!?；;\n]", prompt, maxsplit=1)[0].strip()
    first_clause = _strip_prompt_prefix(first_clause)
    if not first_clause:
        return f"{recipe['title']}动效"
    return first_clause if len(first_clause) <= 28 else f"{first_clause[:26].rstrip()}…"


def _choose_recipe(prompt: str, title: str, explicit: str | None) -> dict[str, Any]:
    if explicit in {recipe["key"] for recipe in RECIPES}:
        return _recipe(explicit)
    text = f"{title}\n{prompt}".lower()
    scores = {
        "data": sum(word in text for word in ("数据", "增长", "指标", "统计", "图表", "百分", "复盘", "转化", "效率")),
        "explainer": sum(word in text for word in ("知识", "科普", "原理", "为什么", "如何", "流程", "教程", "讲清", "步骤")),
        "launch": sum(word in text for word in ("发布", "品牌", "产品", "上线", "片头", "主张", "logo", "新品")),
    }
    winner = max(scores, key=lambda key: (scores[key], 1 if key == "launch" else 0))
    return _recipe(winner)


def _normalise_brief(payload: dict[str, Any]) -> dict[str, Any]:
    prompt = _clean_text(payload.get("prompt"))
    explicit_recipe = str(payload.get("recipeKey") or "").strip()
    recipe = _choose_recipe(prompt, "", explicit_recipe)
    title = _clean_text(payload.get("title"), 120) or _derive_title(prompt, recipe)
    aspect_ratio = str(payload.get("aspectRatio") or recipe["aspectRatio"])
    if aspect_ratio not in RATIO_SIZES:
        aspect_ratio = recipe["aspectRatio"]
    width, height = _normalise_dimensions(payload, aspect_ratio)
    try:
        fps = int(payload.get("fps") or 30)
    except (TypeError, ValueError):
        fps = 30
    if fps not in SUPPORTED_FPS:
        fps = 30
    duration = _clamp_int(payload.get("durationSeconds"), 8, 300, int(recipe["durationSeconds"]))
    try:
        requested_scene_count = int(round(float(payload.get("sceneCount") or 0)))
    except (TypeError, ValueError):
        requested_scene_count = 0
    scene_count = (
        requested_scene_count
        if 3 <= requested_scene_count <= 20
        else 0
    )
    motion_ids = payload.get("motionIds")
    if not isinstance(motion_ids, list):
        motion_ids = []
    motion_ids = [str(value).strip() for value in motion_ids if str(value).strip()][:8]
    reference_motion_ids = payload.get("referenceMotionIds")
    if not isinstance(reference_motion_ids, list):
        reference_motion_ids = []
    reference_motion_ids = [
        str(value).strip()
        for value in reference_motion_ids
        if str(value).strip()
    ][:8]
    sound_enabled = bool(payload.get("soundEnabled", False))
    bgm_enabled = bool(payload.get("bgmEnabled", False))
    try:
        bgm_volume = float(payload.get("bgmVolume", 0.18))
    except (TypeError, ValueError):
        bgm_volume = 0.18
    bgm_volume = min(0.6, max(0.03, bgm_volume))
    reference_video_ids = payload.get("referenceVideoIds")
    if not isinstance(reference_video_ids, list):
        reference_video_ids = []
    clean_reference_video_ids: list[int] = []
    for value in reference_video_ids[:4]:
        try:
            video_id = int(value)
        except (TypeError, ValueError):
            continue
        if video_id > 0:
            clean_reference_video_ids.append(video_id)
    return {
        "title": title,
        "prompt": prompt,
        "keyMessage": _clean_text(payload.get("keyMessage"), 240),
        "cta": _clean_text(payload.get("cta"), 80),
        "recipeKey": recipe["key"],
        "aspectRatio": aspect_ratio,
        "width": width,
        "height": height,
        "fps": fps,
        "durationSeconds": duration,
        "sceneCount": scene_count or None,
        "styleId": str(payload.get("styleId") or "").strip(),
        "fontId": str(payload.get("fontId") or "").strip(),
        "motionIds": list(dict.fromkeys(motion_ids)),
        "referenceMotionIds": list(dict.fromkeys(reference_motion_ids)),
        "soundId": str(payload.get("soundId") or "").strip() if sound_enabled else "",
        "soundEnabled": sound_enabled,
        "bgmId": str(payload.get("bgmId") or "").strip() if bgm_enabled else "",
        "bgmEnabled": bgm_enabled,
        "bgmVolume": round(bgm_volume, 2),
        "referenceVideoIds": list(dict.fromkeys(clean_reference_video_ids)),
        "referenceStyleSummary": _clean_text(
            payload.get("referenceStyleSummary"),
            1000,
        ),
    }


def _valid_hex(value: Any, fallback: str) -> str:
    text = str(value or "").strip()
    return text if re.fullmatch(r"#[0-9a-fA-F]{3,8}", text) else fallback


def _palette_from_style(style: dict[str, Any] | None, recipe: dict[str, Any]) -> dict[str, str]:
    fallback = {
        **recipe["palette"],
        **(
            STYLE_PALETTE_OVERRIDES.get(str(style.get("id") or ""), {})
            if style
            else {}
        ),
    }
    if not style:
        return dict(fallback)
    tokens = style.get("tokens") if isinstance(style.get("tokens"), dict) else {}
    return {
        "bg": _valid_hex(tokens.get("bg"), fallback["bg"]),
        "bg2": _valid_hex(tokens.get("bgDeep") or tokens.get("bg2"), fallback["bg2"]),
        "ink": _valid_hex(tokens.get("ink") or tokens.get("body"), fallback["ink"]),
        "muted": _valid_hex(tokens.get("muted"), fallback["muted"]),
        "accent": _valid_hex(tokens.get("accent"), fallback["accent"]),
        "accent2": _valid_hex(tokens.get("pair"), fallback["accent2"]),
        "panel": _valid_hex(tokens.get("surface") or tokens.get("panel"), fallback["panel"]),
    }


def _select_style(brief: dict[str, Any], recipe: dict[str, Any]) -> dict[str, Any] | None:
    style = get_style(brief["styleId"]) if brief.get("styleId") else None
    if not style:
        style = get_style(recipe["defaultStyleId"])
    if not style:
        styles = search_styles(group="palette", limit=1)["items"]
        style = styles[0] if styles else None
    return style


def _select_font(brief: dict[str, Any], recipe: dict[str, Any]) -> dict[str, Any] | None:
    font = get_font(brief["fontId"]) if brief.get("fontId") else None
    if not font:
        font = get_font(recipe["defaultFontId"])
    if not font:
        bundled = [item for item in search_fonts(limit=200)["items"] if item.get("bundled")]
        font = bundled[0] if bundled else None
    return font


def _select_sound(brief: dict[str, Any], recipe: dict[str, Any]) -> dict[str, Any] | None:
    if not brief.get("soundEnabled"):
        return None
    sound = get_sound(brief["soundId"]) if brief.get("soundId") else None
    if sound and sound.get("local"):
        return sound
    items = search_sounds(
        scope="local",
        category=recipe["defaultSoundCategory"],
        limit=1,
    )["items"]
    return items[0] if items else None


def _select_bgm(brief: dict[str, Any]) -> dict[str, Any] | None:
    if not brief.get("bgmEnabled"):
        return None
    return get_background_music(brief["bgmId"]) if brief.get("bgmId") else None


def _adopted_motion_ids() -> list[dict[str, Any]]:
    with db() as conn:
        rows = conn.execute(
            """
            SELECT id, category, category_label, title
            FROM motions
            WHERE status='adopted'
            ORDER BY
              CASE category
                WHEN 'typography' THEN 0
                WHEN 'effects' THEN 1
                WHEN 'camera' THEN 2
                WHEN 'transitions' THEN 3
                WHEN 'outro' THEN 4
                ELSE 5
              END,
              title
            """
        ).fetchall()
    return [dict(row) for row in rows]


def _motion_snapshot(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": item["id"],
        "source": item.get("source", ""),
        "upstreamRevision": item.get("upstreamRevision", ""),
        "title": item["title"],
        "category": item.get("category", ""),
        "categoryLabel": item.get("categoryLabel", ""),
        "summary": item.get("summary", ""),
        "durationSeconds": item.get("durationSeconds"),
        "previewUrl": item.get("previewUrl"),
        "posterUrl": item.get("posterUrl"),
        "previewKind": item.get("previewKind"),
        "status": item.get("status", ""),
        "runtimeStatus": item.get("runtimeStatus", "unverified"),
        "runtimeMode": item.get("runtimeMode", "recipe"),
        "runtimeEntry": item.get("runtimeEntry", ""),
        "runtimeExport": item.get("runtimeExport", ""),
        "runtimeNote": item.get("runtimeNote", ""),
        "qualityScore": item.get("score"),
        "qualityDimensions": item.get("dimensions"),
        "selectionReason": item.get("selectionReason", ""),
        "explicitRequest": bool(item.get("explicitRequest", False)),
        "relevanceBasis": (
            "explicit-baseline" if item.get("explicitRequest") else "search"
        ),
        "license": item.get("license", ""),
        "licenseUrl": item.get("licenseUrl", ""),
        "attribution": item.get("attribution", ""),
    }


def _style_snapshot(item: dict[str, Any] | None) -> dict[str, Any] | None:
    if not item:
        return None
    return {
        "id": item["id"],
        "title": item.get("titleZh") or item.get("title") or item["id"],
        "category": item.get("category", ""),
        "prompt": item.get("prompt", ""),
        "upstreamRevision": item.get("upstreamRevision", ""),
        "license": item.get("license", ""),
        "licenseUrl": item.get("licenseUrl", ""),
        "attribution": item.get("attribution", ""),
    }


def _font_snapshot(item: dict[str, Any] | None) -> dict[str, Any] | None:
    if not item:
        return None
    return {
        "id": item["id"],
        "family": item.get("family", ""),
        "title": item.get("title") or item.get("family") or item["id"],
        "mediaUrl": item.get("mediaUrl"),
        "version": item.get("version", ""),
        "dependencies": item.get("dependencies", {}),
        "license": item.get("license", ""),
        "licenseUrl": item.get("licenseUrl", ""),
    }


def _sound_snapshot(item: dict[str, Any] | None) -> dict[str, Any] | None:
    if not item:
        return None
    return {
        "id": item["id"],
        "title": item.get("titleZh") or item.get("title") or item["id"],
        "category": item.get("category", ""),
        "fileUrl": item.get("fileUrl", ""),
        "durationSeconds": item.get("durationSeconds"),
        "license": item.get("license", ""),
        "licenseUrl": item.get("licenseUrl", ""),
        "author": item.get("author", ""),
        "credit": item.get("credit", ""),
        "sha256": item.get("sha256", ""),
    }


def _bgm_snapshot(item: dict[str, Any] | None, volume: float) -> dict[str, Any] | None:
    if not item:
        return None
    return {
        "id": item["id"],
        "title": item["title"],
        "artist": item.get("artist", ""),
        "fileUrl": item.get("fileUrl", ""),
        "durationSeconds": item.get("durationSeconds"),
        "origin": item.get("origin", ""),
        "tags": item.get("tags", []),
        "sha256": item.get("sha256", ""),
        "volume": volume,
    }


def _reference_video_snapshot(item: dict[str, Any]) -> dict[str, Any]:
    analysis = item.get("analysis") or {}
    return {
        "id": item["id"],
        "title": item["title"],
        "platform": item.get("platformLabel", ""),
        "sourceUrl": item.get("sourceUrl", ""),
        "duration": item.get("duration"),
        "width": item.get("width"),
        "height": item.get("height"),
        "fps": item.get("fps"),
        "tags": item.get("tags", []),
        "analysis": {
            key: analysis.get(key)
            for key in (
                "version",
                "source",
                "model",
                "visualStyle",
                "palette",
                "pacing",
                "typography",
                "transitions",
                "styleTags",
                "safeTransferNotes",
                "warnings",
                "analyzedAt",
            )
            if analysis.get(key) is not None
        },
    }


def _reference_style_summary(
    brief: dict[str, Any],
    style: dict[str, Any] | None,
    palette: dict[str, str],
    reference_videos: list[dict[str, Any]],
) -> str:
    if reference_videos:
        summaries = []
        for video in reference_videos:
            analysis = video.get("analysis") or {}
            visual_style = str(analysis.get("visualStyle") or "").strip()
            pacing = str(analysis.get("pacing") or "").strip()
            if visual_style or pacing:
                summaries.append(
                    "；".join(part for part in (visual_style, pacing) if part)
                )
        if summaries:
            return "参考视频抽象风格：" + "。".join(summaries)
    if brief.get("referenceVideoIds") and brief.get("referenceStyleSummary"):
        return str(brief["referenceStyleSummary"])[:1000]
    if style:
        title = style.get("titleZh") or style.get("title") or style["id"]
        prompt = STYLE_PROMPT_OVERRIDES.get(
            str(style.get("id") or ""),
            str(style.get("prompt") or "").strip(),
        ).rstrip("。；;，, ")
        palette_text = (
            f"实际配色为背景 {palette['bg']}、主文字 {palette['ink']}、"
            f"主强调 {palette['accent']}、辅助强调 {palette['accent2']}"
        )
        return "：".join(
            part
            for part in (
                f"{title}（{style['id']}）",
                "；".join(item for item in (prompt, palette_text) if item),
            )
            if part
        )[:1000]
    return ""


def _prompt_parts(prompt: str) -> list[str]:
    cleaned = re.sub(r"^\s*(?:[-*•]|\d+[.、)])\s*", "", prompt, flags=re.MULTILINE)
    chunks = [
        _strip_prompt_prefix(
            re.sub(r"^(?:标题|主题|需求|提示词|画面|文案)\s*[：:]\s*", "", part)
        )
        for part in re.split(r"[\n。！？!?；;，,]+", cleaned)
    ]
    return [part for part in dict.fromkeys(chunks) if len(part) >= 2]


def _scene_count(duration_seconds: int, requested: int | None = None) -> int:
    if requested and 3 <= requested <= 20:
        return requested
    if duration_seconds <= 10:
        return 3
    if duration_seconds <= 18:
        return 4
    if duration_seconds <= 30:
        return 5
    if duration_seconds <= 60:
        return max(5, math.ceil(duration_seconds / 8))
    if duration_seconds <= 120:
        return max(7, math.ceil(duration_seconds / 10))
    return min(20, max(9, math.ceil(duration_seconds / 15)))


def _scene_durations(duration_ms: int, count: int) -> list[int]:
    if count <= 1:
        return [duration_ms]
    open_ms = min(8_000, max(3_000, int(round(duration_ms * 0.18))))
    outro_ms = min(7_000, max(2_500, int(round(duration_ms * 0.12))))
    middle_count = max(1, count - 2)
    middle_ms = max(1_000, (duration_ms - open_ms - outro_ms) // middle_count)
    values = [open_ms, *([middle_ms] * middle_count), outro_ms]
    values[-1] += duration_ms - sum(values)
    return values


def _fallback_lines(recipe_key: str) -> list[str]:
    return {
        "launch": [
            "先建立记忆点",
            "交代品牌出现的理由",
            "让核心理念成为第一视觉焦点",
            "用产品细节建立可信度",
            "把关键能力拆成清楚的层次",
            "让文字与图形共享同一节奏",
            "用一个动作连接前后场景",
            "把抽象价值变成可见变化",
            "让真实场景承接产品能力",
            "用对比强化前后差异",
            "给用户留下一个具体印象",
            "把品牌语气延续到每个镜头",
            "在信息密度和留白之间切换",
            "让重点信息拥有独立停留时间",
            "用色块和运动方向组织视线",
            "把分散信息收束成一句主张",
            "在结尾前完成情绪抬升",
            "让品牌名成为最后一个记忆点",
        ],
        "explainer": [
            "先说结论",
            "解释这个问题为什么重要",
            "拆开问题的背景",
            "指出最常见的误解",
            "给出判断问题的标准",
            "把过程拆成清楚的步骤",
            "展示第一个关键环节",
            "解释每一步之间的因果关系",
            "用具体例子替代抽象描述",
            "把复杂概念压缩成一个比喻",
            "强调容易被忽略的边界条件",
            "对比正确与错误的做法",
            "总结方法的适用场景",
            "指出实施时的主要风险",
            "给出一个可以立即执行的建议",
            "把完整流程重新串成一条线",
            "回到开场提出的问题",
            "最后留下可执行的下一步",
        ],
        "data": [
            "先给出结论",
            "说明数据从哪里来",
            "让关键指标成为视觉主角",
            "交代统计口径",
            "用趋势解释变化",
            "把绝对值放进上下文",
            "对比不同阶段的增长",
            "指出拐点出现的时间",
            "拆解增长来自哪些环节",
            "区分数量变化和效率变化",
            "用基准线提供参照",
            "显示波动背后的原因",
            "把最重要的数字停留更久",
            "让图表间保持同一尺度",
            "解释异常值的来源",
            "归纳出一条可验证的规律",
            "说明这套结论的边界",
            "最后给出一句明确结论",
        ],
    }.get(recipe_key, ["让信息进入画面", "让节奏服务内容", "让最后一帧留下记忆"])


def _scene_kinds(recipe_key: str, count: int) -> list[str]:
    if recipe_key == "data":
        middle_kinds = ["data", "process", "statement"]
    elif recipe_key == "explainer":
        middle_kinds = ["process", "statement", "data"]
    else:
        middle_kinds = ["feature", "statement", "process"]
    return [
        "open",
        *[middle_kinds[index % len(middle_kinds)] for index in range(count - 2)],
        "outro",
    ]


def _build_scenes(
    brief: dict[str, Any],
    recipe: dict[str, Any],
    motions: list[dict[str, Any]],
    selections: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    duration_ms = int(brief["durationSeconds"] * 1000)
    count = _scene_count(brief["durationSeconds"], brief.get("sceneCount"))
    durations = _scene_durations(duration_ms, count)
    prompt_parts = _prompt_parts(brief["prompt"])
    title = brief["title"]
    parts = [part for part in prompt_parts if part != title]
    fallback = _fallback_lines(recipe["key"])
    while len(parts) < count - 2:
        parts.append(fallback[len(parts) % len(fallback)])

    kinds = _scene_kinds(recipe["key"], count)
    scenes: list[dict[str, Any]] = []
    cursor = 0
    for index, kind in enumerate(kinds):
        duration = durations[index]
        if kind == "open":
            headline = title
            body = brief.get("keyMessage") or (parts[0] if parts else recipe["description"])
            eyebrow = recipe["title"]
        elif kind == "outro":
            headline = brief.get("cta") or recipe["outro"]
            body = brief.get("keyMessage") or title
            eyebrow = "NEXT"
        else:
            source = parts[(index - 1) % len(parts)]
            headline = _first_sentence(source, 24)
            body = source
            eyebrow = f"{index + 1:02d}"
        selection = selections[index] if selections and index < len(selections) else {}
        motion = selection.get("formal")
        if motion is None and not selections and motions:
            motion = motions[index % len(motions)]
        candidate = selection.get("candidate")
        scenes.append(
            {
                "id": f"scene-{index + 1}",
                "kind": kind,
                "startMs": cursor,
                "durationMs": duration,
                "eyebrow": eyebrow,
                "headline": headline,
                "body": body,
                "motionId": motion["id"] if motion else None,
                "motionTitle": motion["title"] if motion else None,
                "motionCategory": runtime_category(motion.get("category")) if motion else "",
                "motionQualityScore": motion.get("score") if motion else None,
                "motionRuntimeStatus": motion.get("runtimeStatus") if motion else None,
                "nativeMotionId": (
                    motion.get("id")
                    if motion
                    and motion.get("runtimeMode") == "native"
                    and (
                        motion.get("runtimeEntry")
                        or is_builtin_native_motion(motion.get("id"))
                    )
                    else None
                ),
                "nativeMotionKey": (
                    runtime_key(motion["id"])
                    if motion
                    and motion.get("runtimeMode") == "native"
                    and (
                        motion.get("runtimeEntry")
                        or is_builtin_native_motion(motion.get("id"))
                    )
                    else ""
                ),
                "nativeMotionEntry": (
                    motion.get("runtimeEntry", "") if motion else ""
                ),
                "nativeMotionExport": (
                    motion.get("runtimeExport", "") if motion else ""
                ),
                "referenceMotionId": candidate["id"] if candidate else None,
                "referenceMotionTitle": candidate["title"] if candidate else None,
                "referenceMotionCategory": runtime_category(candidate.get("category")) if candidate else "",
                "referenceMotionQualityScore": candidate.get("score") if candidate else None,
            }
        )
        cursor += duration
    return scenes


def _explicit_relevance_baseline(search_items: list[dict[str, Any]]) -> float:
    """Explicitly requested motions were not retrieved by the search, so they get
    the median relevance of the retrieved pool instead of a fabricated score."""
    scores = sorted(relevance_score(item) for item in search_items)
    if not scores:
        return 60.0
    middle = len(scores) // 2
    if len(scores) % 2:
        return round(scores[middle], 2)
    return round((scores[middle - 1] + scores[middle]) / 2, 2)


def _explicit_drop_reason(motion_id: str, item: dict[str, Any] | None) -> str:
    if not item:
        return f"指定的正式动效 {motion_id} 在素材库中不存在，已跳过。"
    title = item.get("title") or motion_id
    if item.get("status") != "adopted":
        return f"指定的动效 {title} 不是正式库素材，已跳过。"
    if item.get("runtimeStatus") != "runnable":
        runtime = item.get("runtimeStatus") or "unverified"
        return f"指定的动效 {title} 运行状态为 {runtime}，已跳过。"
    return (
        f"指定的动效 {title} 未通过 {QUALITY_THRESHOLD:.0f} 分质量门槛或未被任何镜头采用，已跳过。"
    )


def build_plan(payload: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    brief = _normalise_brief(payload)
    recipe = _recipe(brief["recipeKey"])
    style = _select_style(brief, recipe)
    font = _select_font(brief, recipe)
    sound = _select_sound(brief, recipe)
    bgm = _select_bgm(brief)
    scene_count = _scene_count(brief["durationSeconds"], brief.get("sceneCount"))
    kinds = _scene_kinds(recipe["key"], scene_count)
    duration_ms = int(brief["durationSeconds"] * 1000)
    scene_durations = _scene_durations(duration_ms, scene_count)
    search_result = search_motions(
        brief["prompt"],
        status="all",
        limit=240,
    )
    search_items = list(search_result["items"])
    known_ids = {item["id"] for item in search_items}
    explicit_relevance = _explicit_relevance_baseline(search_items)
    dropped_explicit: list[str] = []
    requested_ids = list(brief.get("motionIds") or [])
    for motion_id in requested_ids:
        if motion_id in known_ids:
            continue
        requested = get_motion(motion_id, include_adoption=True)
        if requested:
            requested["relevanceOverride"] = explicit_relevance
            requested["explicitRequest"] = True
            search_items.append(requested)
            known_ids.add(motion_id)
    selections: list[dict[str, Any]] = []
    used_formal: set[str] = set()
    used_candidates: set[str] = set()
    for index, role in enumerate(kinds):
        if len(used_formal) >= 5:
            available = [
                item for item in search_items if item["id"] in used_formal
            ]
        else:
            available = [
                item
                for item in search_items
                if item["id"] not in used_formal and item["id"] not in used_candidates
            ]
        selection = select_motion_for_scene(
            search_items=available,
            role=role,
            target_duration=scene_durations[index] / 1000,
            requested_motion_ids=requested_ids,
            threshold=QUALITY_THRESHOLD,
        )
        if selection["formal"]:
            used_formal.add(selection["formal"]["id"])
        if selection["candidate"]:
            used_candidates.add(selection["candidate"]["id"])
        selections.append(selection)
    for index, motion_id in enumerate(brief.get("referenceMotionIds") or []):
        if motion_id in used_candidates:
            continue
        requested_candidate = get_motion(motion_id, include_adoption=True)
        if (
            not requested_candidate
            or requested_candidate.get("status") != "candidate"
            or requested_candidate.get("runtimeStatus") != "reference_only"
        ):
            continue
        role = kinds[min(index, len(kinds) - 1)]
        scored_candidate = {
            **requested_candidate,
            "relevanceOverride": explicit_relevance,
            "explicitRequest": True,
            **score_motion(
                requested_candidate,
                role=role,
                target_duration=scene_durations[min(index, len(scene_durations) - 1)] / 1000,
            ),
            "selectionReason": "Agent 选择候选库参考",
        }
        if scored_candidate["score"] < QUALITY_THRESHOLD:
            dropped_explicit.append(
                f"指定的候选参考 {requested_candidate.get('title') or motion_id} "
                f"得分 {scored_candidate['score']}，未达到 {QUALITY_THRESHOLD:.0f} 分质量门槛，已跳过。"
            )
            continue
        target = next(
            (
                selection
                for selection in selections
                if not selection.get("candidate") and not selection.get("formal")
            ),
            None,
        )
        if target is None:
            continue
        target["candidate"] = scored_candidate
        used_candidates.add(motion_id)
    motions = list(
        {
            selection["formal"]["id"]: selection["formal"]
            for selection in selections
            if selection.get("formal")
        }.values()
    )
    reference_motions = list(
        {
            selection["candidate"]["id"]: selection["candidate"]
            for selection in selections
            if selection.get("candidate")
        }.values()
    )
    palette = _palette_from_style(style, recipe)
    width = brief["width"]
    height = brief["height"]
    scenes = _build_scenes(brief, recipe, motions, selections=selections)
    warnings: list[str] = []
    selected_ids = {
        *(item["id"] for item in motions),
        *(item["id"] for item in reference_motions),
    }
    items_by_id = {item["id"]: item for item in search_items}
    for motion_id in requested_ids:
        if motion_id in selected_ids:
            continue
        dropped_explicit.append(
            _explicit_drop_reason(motion_id, items_by_id.get(motion_id))
        )
    warnings.extend(dropped_explicit)
    missing_motion_scenes = sum(
        1 for selection in selections if not selection.get("formal")
    )
    if not motions:
        warnings.append("没有正式动效通过 80 分质量门槛，当前使用内置结构预览。")
    elif missing_motion_scenes:
        warnings.append(
            f"{missing_motion_scenes} 个镜头没有正式动效通过质量门槛，使用内置结构预览。"
        )
    if reference_motions:
        warnings.append("部分镜头使用了候选动效作为参考，候选不会进入成片。")
    if sound and not sound.get("fileUrl"):
        warnings.append("所选音效没有本地文件，导出时将保持静音。")
    if brief.get("bgmEnabled") and not bgm:
        warnings.append("尚未选择有效的背景音乐。")
    motion_snapshot = [_motion_snapshot(item) for item in motions]
    reference_motion_snapshot = [
        _motion_snapshot(item) for item in reference_motions
    ]
    style_snapshot = _style_snapshot(style)
    font_snapshot = _font_snapshot(font)
    sound_snapshot = _sound_snapshot(sound)
    bgm_snapshot = _bgm_snapshot(bgm, brief["bgmVolume"])
    reference_videos = [
        _reference_video_snapshot(video)
        for video_id in brief.get("referenceVideoIds") or []
        if (video := get_collected(video_id, include_frames=False))
    ]
    if reference_videos:
        warnings.append("参考视频只迁移抽象风格，不复用画面、音轨、文案或镜头顺序。")
    if brief.get("referenceVideoIds") and not reference_videos:
        warnings.append("已记录的参考视频不存在或已被移除。")
    plan = {
        "schema": "pmh.motion-plan.v1",
        "title": brief["title"],
        "recipeKey": recipe["key"],
        "recipeLabel": recipe["title"],
        "aspectRatio": brief["aspectRatio"],
        "width": width,
        "height": height,
        "fps": brief["fps"],
        "durationSeconds": brief["durationSeconds"],
        "palette": palette,
        "style": style_snapshot,
        "font": font_snapshot,
        "sound": sound_snapshot,
        "bgm": bgm_snapshot,
        "referenceVideos": reference_videos,
        "referenceStyleSummary": _reference_style_summary(
            brief,
            style,
            palette,
            reference_videos,
        ),
        "motions": motion_snapshot,
        "referenceMotions": reference_motion_snapshot,
        "motionQualityThreshold": QUALITY_THRESHOLD,
        "scenes": scenes,
        "warnings": warnings,
    }
    brief_hash = hashlib.sha256(json.dumps(brief, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()
    plan_hash = hashlib.sha256(json.dumps(plan, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()
    plan["briefHash"] = brief_hash
    plan["planHash"] = plan_hash
    return brief, plan


def _media_url(relative_path: str | None) -> str | None:
    return f"/media/studio/{relative_path}" if relative_path else None


def _file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _project_row(row: dict[str, Any]) -> dict[str, Any]:
    plan = json_loads(row.get("plan_json"), {})
    return {
        "id": row["id"],
        "title": row["title"],
        "prompt": row["prompt"],
        "recipeKey": row["recipe_key"],
        "recipeLabel": (_recipe(row["recipe_key"]).get("title") or row["recipe_key"]),
        "aspectRatio": row["aspect_ratio"],
        "durationSeconds": row["duration_seconds"],
        "status": row["status"],
        "styleId": row.get("style_id"),
        "fontId": row.get("font_id"),
        "soundId": row.get("sound_id"),
        "bgmId": row.get("bgm_id"),
        "revision": row["revision"],
        "brief": json_loads(row.get("brief_json"), {}),
        "plan": plan,
        "videoUrl": _media_url(row.get("latest_file_path")),
        "coverUrl": _media_url(row.get("latest_cover_path")),
        "outputDuration": row.get("latest_duration"),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def list_projects(limit: int = 30, offset: int = 0) -> dict[str, Any]:
    with db() as conn:
        total = conn.execute("SELECT COUNT(*) AS n FROM studio_projects").fetchone()["n"]
        rows = conn.execute(
            """
            SELECT p.*,
              (SELECT o.file_path FROM studio_outputs o WHERE o.project_id=p.id ORDER BY o.id DESC LIMIT 1) AS latest_file_path,
              (SELECT o.cover_path FROM studio_outputs o WHERE o.project_id=p.id ORDER BY o.id DESC LIMIT 1) AS latest_cover_path,
              (SELECT o.duration_seconds FROM studio_outputs o WHERE o.project_id=p.id ORDER BY o.id DESC LIMIT 1) AS latest_duration
            FROM studio_projects p
            ORDER BY p.updated_at DESC, p.created_at DESC
            LIMIT ? OFFSET ?
            """,
            (limit, offset),
        ).fetchall()
    return {
        "items": [_project_row(dict(row)) for row in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


def get_project(project_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute(
            """
            SELECT p.*,
              (SELECT o.file_path FROM studio_outputs o WHERE o.project_id=p.id ORDER BY o.id DESC LIMIT 1) AS latest_file_path,
              (SELECT o.cover_path FROM studio_outputs o WHERE o.project_id=p.id ORDER BY o.id DESC LIMIT 1) AS latest_cover_path,
              (SELECT o.duration_seconds FROM studio_outputs o WHERE o.project_id=p.id ORDER BY o.id DESC LIMIT 1) AS latest_duration
            FROM studio_projects p
            WHERE p.id=?
            """,
            (project_id,),
        ).fetchone()
        if not row:
            return None
        revisions = conn.execute(
            "SELECT revision, reason, created_at FROM studio_revisions WHERE project_id=? ORDER BY revision DESC",
            (project_id,),
        ).fetchall()
        outputs = conn.execute(
            """
            SELECT id, revision, file_path, cover_path, renderer, duration_seconds,
                   width, height, fps, filesize, sha256, created_at
            FROM studio_outputs WHERE project_id=? ORDER BY id DESC
            """,
            (project_id,),
        ).fetchall()
        final_review = (
            conn.execute(
                """
                SELECT * FROM studio_final_reviews
                WHERE project_id=? AND output_id=?
                ORDER BY created_at DESC, id DESC
                LIMIT 1
                """,
                (project_id, outputs[0]["id"]),
            ).fetchone()
            if outputs
            else None
        )
    item = _project_row(dict(row))
    item["revisions"] = [dict(entry) for entry in revisions]
    item["outputs"] = [
        {
            "id": entry["id"],
            "revision": entry["revision"],
            "videoUrl": _media_url(entry["file_path"]),
            "coverUrl": _media_url(entry["cover_path"]),
            "renderer": entry["renderer"],
            "durationSeconds": entry["duration_seconds"],
            "width": entry["width"],
            "height": entry["height"],
            "fps": entry["fps"],
            "filesize": entry["filesize"],
            "sha256": entry["sha256"],
            "createdAt": entry["created_at"],
        }
        for entry in outputs
    ]
    item["renderJob"] = get_render_job(project_id)
    item["finalReview"] = (
        {
            "id": final_review["id"],
            "outputId": final_review["output_id"],
            "planHash": final_review["plan_hash"],
            "renderHash": final_review["render_hash"],
            "status": final_review["status"],
            "confirmedByUser": bool(final_review["confirmed_by_user"]),
            "workId": final_review["work_id"],
            "candidateIds": json_loads(final_review["candidate_ids_json"], []),
            "promotionStatus": json_loads(
                final_review["promotion_status_json"],
                {},
            ),
            "createdAt": final_review["created_at"],
            "approvedAt": final_review["approved_at"],
        }
        if final_review
        else None
    )
    return item


def create_project(
    payload: dict[str, Any],
    *,
    actor: str = "user",
    scene_count_override: int | None = None,
) -> dict[str, Any]:
    if scene_count_override:
        payload = {**payload, "sceneCount": scene_count_override}
    brief, plan = build_plan(payload)
    project_id = uuid.uuid4().hex
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            INSERT INTO studio_projects(
              id, title, prompt, recipe_key, aspect_ratio, duration_seconds, status,
              style_id, font_id, sound_id, bgm_id, brief_json, plan_json, revision,
              created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'planned', ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                project_id,
                brief["title"],
                brief["prompt"],
                brief["recipeKey"],
                brief["aspectRatio"],
                brief["durationSeconds"],
                brief.get("styleId") or (plan.get("style") or {}).get("id"),
                brief.get("fontId") or (plan.get("font") or {}).get("id"),
                brief.get("soundId") or (plan.get("sound") or {}).get("id"),
                brief.get("bgmId") or (plan.get("bgm") or {}).get("id"),
                json_dumps(brief),
                json_dumps(plan),
                stamp,
                stamp,
            ),
        )
        conn.execute(
            """
            INSERT INTO studio_revisions(project_id, revision, reason, brief_json, plan_json, created_at)
            VALUES (?, 1, 'create', ?, ?, ?)
            """,
            (project_id, json_dumps(brief), json_dumps(plan), stamp),
        )
    log_activity(
        "studio",
        "create",
        actor=actor,
        target_id=project_id,
        message=f"创建动效计划：{brief['title']}",
        meta={"recipe": brief["recipeKey"], "motionIds": [item["id"] for item in plan["motions"]]},
    )
    item = get_project(project_id)
    if not item:
        raise RuntimeError("创建动效项目失败")
    return item


def update_project(project_id: str, payload: dict[str, Any], *, actor: str = "user") -> dict[str, Any]:
    current = get_project(project_id)
    if not current:
        raise KeyError(project_id)
    if current.get("status") == "rendering":
        raise ValueError("项目正在渲染，完成后再更新计划")
    merged = {**current.get("brief", {}), **payload}
    brief, plan = build_plan(merged)
    revision = int(current["revision"]) + 1
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            UPDATE studio_projects
            SET title=?, prompt=?, recipe_key=?, aspect_ratio=?, duration_seconds=?,
                status='planned', style_id=?, font_id=?, sound_id=?, bgm_id=?,
                brief_json=?, plan_json=?, revision=?, updated_at=?
            WHERE id=?
            """,
            (
                brief["title"],
                brief["prompt"],
                brief["recipeKey"],
                brief["aspectRatio"],
                brief["durationSeconds"],
                brief.get("styleId") or (plan.get("style") or {}).get("id"),
                brief.get("fontId") or (plan.get("font") or {}).get("id"),
                brief.get("soundId") or (plan.get("sound") or {}).get("id"),
                brief.get("bgmId") or (plan.get("bgm") or {}).get("id"),
                json_dumps(brief),
                json_dumps(plan),
                revision,
                stamp,
                project_id,
            ),
        )
        conn.execute(
            """
            INSERT INTO studio_revisions(project_id, revision, reason, brief_json, plan_json, created_at)
            VALUES (?, ?, 'replan', ?, ?, ?)
            """,
            (project_id, revision, json_dumps(brief), json_dumps(plan), stamp),
        )
    log_activity(
        "studio",
        "replan",
        actor=actor,
        target_id=project_id,
        message=f"更新动效计划：{brief['title']}",
        meta={"revision": revision, "recipe": brief["recipeKey"]},
    )
    item = get_project(project_id)
    if not item:
        raise RuntimeError("更新动效项目失败")
    return item


def delete_project(project_id: str, *, actor: str = "user") -> bool:
    current = get_project(project_id)
    if not current:
        return False
    if current.get("status") == "rendering":
        raise ValueError("项目正在渲染，暂时不能删除")
    with db() as conn:
        conn.execute("DELETE FROM studio_projects WHERE id=?", (project_id,))
    for output in current.get("outputs", []):
        for url_key in ("videoUrl", "coverUrl"):
            url = output.get(url_key)
            if not url or not url.startswith("/media/studio/"):
                continue
            target = (STUDIO_DIR / url.removeprefix("/media/studio/")).resolve()
            if target.is_relative_to(STUDIO_DIR.resolve()):
                target.unlink(missing_ok=True)
    log_activity(
        "studio",
        "delete",
        actor=actor,
        target_id=project_id,
        message=f"删除动效项目：{current['title']}",
    )
    return True


def _run(command: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(command, check=True, capture_output=True, text=True, timeout=1800)


def _probe_video(path: Path) -> dict[str, Any]:
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        return {}
    result = _run(
        [
            ffprobe,
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height,r_frame_rate",
            "-show_entries",
            "format=duration",
            "-of",
            "json",
            str(path),
        ]
    )
    payload = json.loads(result.stdout or "{}")
    stream = (payload.get("streams") or [{}])[0]
    duration = (payload.get("format") or {}).get("duration")
    frame_rate = stream.get("r_frame_rate")
    fps = None
    if isinstance(frame_rate, str) and "/" in frame_rate:
        numerator, denominator = frame_rate.split("/", 1)
        try:
            fps = float(numerator) / float(denominator)
        except (ValueError, ZeroDivisionError):
            fps = None
    elif frame_rate is not None:
        try:
            fps = float(frame_rate)
        except (TypeError, ValueError):
            fps = None
    return {
        "width": int(stream.get("width") or 0) or None,
        "height": int(stream.get("height") or 0) or None,
        "fps": round(fps, 3) if fps is not None else None,
        "durationSeconds": float(duration) if duration is not None else None,
    }


def _create_cover(output_path: Path, cover_path: Path, metadata: dict[str, Any] | None = None) -> None:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("本机未安装 ffmpeg，无法生成视频封面")
    details = metadata if metadata is not None else _probe_video(output_path)
    seek = min(1.0, max(0.1, float(details.get("durationSeconds") or 1) * 0.18))
    _run(
        [
            ffmpeg,
            "-y",
            "-ss",
            f"{seek:.3f}",
            "-i",
            str(output_path),
            "-frames:v",
            "1",
            "-q:v",
            "2",
            str(cover_path),
        ]
    )


def _insert_output_record(
    project: dict[str, Any],
    output_path: Path,
    cover_path: Path,
    metadata: dict[str, Any] | None = None,
    *,
    renderer: str = "browser",
) -> int:
    details = metadata if metadata is not None else _probe_video(output_path)
    digest = hashlib.sha256(output_path.read_bytes()).hexdigest()
    relative_output = output_path.relative_to(STUDIO_DIR).as_posix()
    relative_cover = cover_path.relative_to(STUDIO_DIR).as_posix()
    stamp = now_iso()
    with db() as conn:
        cursor = conn.execute(
            """
            INSERT INTO studio_outputs(
              project_id, revision, file_path, cover_path, mime_type, renderer, duration_seconds,
              width, height, fps, filesize, sha256, created_at
            ) VALUES (?, ?, ?, ?, 'video/mp4', ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                project["id"],
                project["revision"],
                relative_output,
                relative_cover,
                renderer,
                details.get("durationSeconds"),
                details.get("width"),
                details.get("height"),
                details.get("fps"),
                output_path.stat().st_size,
                digest,
                stamp,
            ),
        )
        conn.execute(
            "UPDATE studio_projects SET status='rendered', updated_at=? WHERE id=?",
            (stamp, project["id"]),
        )
    return int(cursor.lastrowid)


def save_output(project_id: str, temporary_file: Path, *, source_name: str = "") -> dict[str, Any]:
    project = get_project(project_id)
    if not project:
        raise KeyError(project_id)
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("本机未安装 ffmpeg，无法导出 MP4")
    suffix = Path(source_name).suffix.lower()
    if suffix not in {".webm", ".mp4", ".mov", ".m4v"}:
        suffix = ".webm"
    token = uuid.uuid4().hex[:10]
    stem = f"{project_id}-r{project['revision']}-{token}"
    output_name = f"{stem}.mp4"
    cover_name = f"{stem}.jpg"
    output_path = STUDIO_OUTPUT_DIR / output_name
    cover_path = STUDIO_COVER_DIR / cover_name
    try:
        _run(
            [
                ffmpeg,
                "-y",
                "-i",
                str(temporary_file),
                "-map",
                "0:v:0",
                "-map",
                "0:a:0?",
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "19",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "160k",
                "-movflags",
                "+faststart",
                str(output_path),
            ]
        )
        metadata = _probe_video(output_path)
        _create_cover(output_path, cover_path, metadata)
    except Exception:
        output_path.unlink(missing_ok=True)
        cover_path.unlink(missing_ok=True)
        raise
    _insert_output_record(project, output_path, cover_path, metadata, renderer="browser")
    log_activity(
        "studio",
        "export",
        target_id=project_id,
        message=f"导出动效视频：{project['title']}",
        meta={"revision": project["revision"], "duration": metadata.get("durationSeconds")},
    )
    item = get_project(project_id)
    if not item:
        raise RuntimeError("导出后无法读取动效项目")
    return item


def _render_job_dict(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "projectId": row["project_id"],
        "status": row["status"],
        "stage": row["stage"],
        "progress": row["progress"],
        "message": row["message"],
        "error": row.get("error"),
        "outputId": row.get("output_id"),
        "videoUrl": _media_url(row.get("file_path")),
        "coverUrl": _media_url(row.get("cover_path")),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "finishedAt": row.get("finished_at"),
    }


def get_render_job(project_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute(
            """
            SELECT j.*, o.file_path, o.cover_path
            FROM studio_render_jobs j
            LEFT JOIN studio_outputs o ON o.id=j.output_id
            WHERE j.project_id=?
            ORDER BY j.rowid DESC
            LIMIT 1
            """,
            (project_id,),
        ).fetchone()
    return _render_job_dict(dict(row)) if row else None


def _update_render_job(
    job_id: str,
    *,
    status: str,
    stage: str,
    progress: float,
    message: str,
    error: str | None = None,
    output_id: int | None = None,
    finished: bool = False,
) -> None:
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            UPDATE studio_render_jobs
            SET status=?, stage=?, progress=?, message=?, error=?,
                output_id=COALESCE(?, output_id), updated_at=?,
                finished_at=CASE WHEN ? THEN ? ELSE finished_at END
            WHERE id=?
            """,
            (
                status,
                stage,
                min(1.0, max(0.0, progress)),
                message[:500],
                error,
                output_id,
                stamp,
                1 if finished else 0,
                stamp,
                job_id,
            ),
        )


def _copy_render_asset(source_url: str | None, source_root: Path, media_prefix: str, destination: Path) -> Path | None:
    if not source_url or not source_url.startswith(media_prefix):
        return None
    relative = source_url.removeprefix(media_prefix)
    source = (source_root / relative).resolve()
    if not source.is_file() or not source.is_relative_to(source_root.resolve()):
        return None
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)
    return destination


def _terminate_render_process(process: subprocess.Popen[str]) -> None:
    if process.poll() is not None:
        return
    try:
        os.killpg(os.getpgid(process.pid), signal.SIGTERM)
    except (ProcessLookupError, PermissionError, OSError):
        process.terminate()
    try:
        process.wait(timeout=10)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(os.getpgid(process.pid), signal.SIGKILL)
        except (ProcessLookupError, PermissionError, OSError):
            process.kill()


def _run_remotion_render(
    command: list[str],
    cwd: Path,
    job_id: str,
    cancel_event: threading.Event | None = None,
) -> None:
    process = subprocess.Popen(
        command,
        cwd=str(cwd),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
        start_new_session=True,
    )
    if process.stdout is None:
        _terminate_render_process(process)
        raise RuntimeError("无法读取 Remotion 渲染日志")
    with _render_registry_lock:
        _render_processes[job_id] = process
    recent_lines: list[str] = []
    started = time.monotonic()
    last_update = 0.0
    last_progress = -1.0
    ansi = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]")

    def handle_line(raw: str) -> None:
        nonlocal last_update, last_progress
        line = ansi.sub("", raw).strip()
        if not line:
            return
        recent_lines.append(line)
        if len(recent_lines) > 120:
            recent_lines.pop(0)
        now = time.monotonic()
        if now - last_update < 0.8:
            return
        stage = ""
        progress = 0.0
        message = ""
        bundling = re.search(r"Bundling\s+(\d+)%", line, re.IGNORECASE)
        rendered = re.search(r"Rendered\s+(\d+)/(\d+)", line, re.IGNORECASE)
        encoded = re.search(r"Encoded\s+(\d+)/(\d+)", line, re.IGNORECASE)
        if bundling:
            ratio = int(bundling.group(1)) / 100
            stage = "bundling"
            progress = 0.08 + ratio * 0.16
            message = f"编译合成 {int(ratio * 100)}%"
        elif rendered:
            done, total = int(rendered.group(1)), max(1, int(rendered.group(2)))
            ratio = done / total
            stage = "rendering"
            progress = 0.25 + ratio * 0.62
            message = f"逐帧渲染 {done}/{total}"
        elif encoded:
            done, total = int(encoded.group(1)), max(1, int(encoded.group(2)))
            ratio = done / total
            stage = "finalizing"
            progress = 0.88 + ratio * 0.08
            message = f"编码封装 {done}/{total}"
        if not stage or abs(progress - last_progress) < 0.002:
            return
        last_update = now
        last_progress = progress
        _update_render_job(
            job_id,
            status="running",
            stage=stage,
            progress=progress,
            message=message,
        )

    try:
        while True:
            if cancel_event is not None and cancel_event.is_set():
                _terminate_render_process(process)
                raise RenderCancelled("用户取消渲染")
            line = process.stdout.readline()
            if line:
                handle_line(line)
            elif process.poll() is not None:
                break
            if time.monotonic() - started > 7200:
                _terminate_render_process(process)
                raise RuntimeError("Remotion 渲染超过 2 小时，任务已终止")
        if cancel_event is not None and cancel_event.is_set():
            raise RenderCancelled("用户取消渲染")
        code = process.wait(timeout=30)
    finally:
        with _render_registry_lock:
            _render_processes.pop(job_id, None)
        if process.stdout is not None:
            process.stdout.close()
        _terminate_render_process(process)
    if code != 0:
        detail = "\n".join(recent_lines[-30:]).strip()
        raise RuntimeError(detail or "Remotion 渲染失败")


def _run_render_job(
    job_id: str,
    project_id: str,
    cancel_event: threading.Event | None = None,
) -> None:
    project = get_project(project_id)
    if not project:
        _update_render_job(
            job_id,
            status="failed",
            stage="failed",
            progress=1,
            message="项目不存在",
            error="项目不存在",
            finished=True,
        )
        return
    work_dir = STUDIO_TMP_DIR / f"render-{job_id}"
    asset_dir = RENDERER_PUBLIC_DIR / "render-assets" / job_id
    output_path: Path | None = None
    native_entry: Path | None = None
    try:
        if cancel_event is not None and cancel_event.is_set():
            raise RenderCancelled("用户取消渲染")
        _update_render_job(
            job_id,
            status="running",
            stage="preparing",
            progress=0.08,
            message="准备字体、音效与渲染参数",
        )
        work_dir.mkdir(parents=True, exist_ok=True)
        asset_dir.mkdir(parents=True, exist_ok=True)
        plan = project["plan"]
        staged_native = stage_plan_native_motions(plan)
        native_entry = (
            write_native_entry(job_id, staged_native) if staged_native else None
        )
        font_source = (plan.get("font") or {}).get("mediaUrl")
        sound_source = (plan.get("sound") or {}).get("fileUrl")
        bgm_source = (plan.get("bgm") or {}).get("fileUrl")
        font_path = _copy_render_asset(
            font_source,
            JXD_FONT_DIR,
            "/media/upstream/jxd/fonts/",
            asset_dir / "font.woff2",
        )
        sound_suffix = Path(sound_source).suffix if sound_source else ".mp3"
        sound_path = _copy_render_asset(
            sound_source,
            JXD_SOUND_DIR,
            "/media/upstream/jxd/sounds/",
            asset_dir / f"cue{sound_suffix or '.mp3'}",
        )
        bgm_suffix = Path(bgm_source).suffix if bgm_source else ".mp3"
        bgm_path = _copy_render_asset(
            bgm_source,
            BGM_AUDIO_DIR,
            "/media/bgm/audio/",
            asset_dir / f"bgm{bgm_suffix or '.mp3'}",
        )
        props = {
            "plan": plan,
            **(
                {"fontAsset": f"render-assets/{job_id}/{font_path.name}"}
                if font_path
                else {}
            ),
            **(
                {"soundAsset": f"render-assets/{job_id}/{sound_path.name}"}
                if sound_path
                else {}
            ),
            **(
                {"bgmAsset": f"render-assets/{job_id}/{bgm_path.name}"}
                if bgm_path
                else {}
            ),
        }
        props_path = work_dir / "props.json"
        props_path.write_text(json.dumps(props, ensure_ascii=False), encoding="utf-8")

        node = Path("/opt/homebrew/bin/node")
        if not node.is_file():
            discovered = shutil.which("node")
            if not discovered:
                raise RuntimeError("未找到 Node.js")
            node = Path(discovered)
        cli = RENDERER_DIR / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"
        if not cli.is_file():
            raise RuntimeError("Remotion 依赖尚未安装，请先在 renderer/ 目录执行 npm install")

        token = uuid.uuid4().hex[:10]
        stem = f"{project_id}-r{project['revision']}-{token}"
        output_path = STUDIO_OUTPUT_DIR / f"{stem}-remotion.mp4"
        cover_path = STUDIO_COVER_DIR / f"{stem}-remotion.jpg"
        _update_render_job(
            job_id,
            status="running",
            stage="bundling",
            progress=0.24,
            message="编译 Remotion 合成",
        )
        command = [
            str(node),
            str(cli),
            "render",
            (
                str(native_entry.relative_to(RENDERER_DIR))
                if native_entry
                else "src/index.ts"
            ),
            "MotionStudio",
            str(output_path),
            "--props",
            str(props_path),
            "--codec=h264",
            "--audio-codec=aac",
            "--crf=18",
            "--overwrite",
            "--concurrency=2",
            "--log=info",
        ]
        chrome = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
        if chrome.is_file():
            command.extend(["--browser-executable", str(chrome)])
        _update_render_job(
            job_id,
            status="running",
            stage="rendering",
            progress=0.48,
            message="逐帧渲染与编码",
        )
        _run_remotion_render(command, RENDERER_DIR, job_id, cancel_event)
        _update_render_job(
            job_id,
            status="running",
            stage="finalizing",
            progress=0.92,
            message="生成封面并登记成片",
        )
        metadata = _probe_video(output_path)
        _create_cover(output_path, cover_path, metadata)
        output_id = _insert_output_record(project, output_path, cover_path, metadata, renderer="remotion")
        _update_render_job(
            job_id,
            status="succeeded",
            stage="done",
            progress=1,
            message="Remotion 渲染完成",
            output_id=output_id,
            finished=True,
        )
        log_activity(
            "studio",
            "render",
            target_id=project_id,
            message=f"Remotion 渲染完成：{project['title']}",
            meta={"revision": project["revision"], "duration": metadata.get("durationSeconds")},
        )
    except RenderCancelled:
        if output_path:
            output_path.unlink(missing_ok=True)
        with db() as conn:
            conn.execute(
                """
                UPDATE studio_projects SET status='planned', updated_at=?
                WHERE id=? AND status='rendering'
                """,
                (now_iso(), project_id),
            )
        _update_render_job(
            job_id,
            status="failed",
            stage="cancelled",
            progress=1,
            message="渲染已取消",
            error="用户取消渲染",
            finished=True,
        )
        log_activity(
            "studio",
            "render_cancelled",
            target_id=project_id,
            message=f"已取消渲染：{project['title']}",
        )
    except Exception as exc:
        if output_path:
            output_path.unlink(missing_ok=True)
        message = str(exc)[-1000:] or "Remotion 渲染失败"
        with db() as conn:
            conn.execute(
                "UPDATE studio_projects SET status='failed', updated_at=? WHERE id=?",
                (now_iso(), project_id),
            )
        _update_render_job(
            job_id,
            status="failed",
            stage="failed",
            progress=1,
            message="Remotion 渲染失败",
            error=message,
            finished=True,
        )
        log_activity(
            "studio",
            "render_failed",
            target_id=project_id,
            message=f"Remotion 渲染失败：{project['title']}",
            meta={"error": message[:300]},
        )
    finally:
        with _render_registry_lock:
            _render_cancel_events.pop(job_id, None)
        if native_entry:
            native_entry.unlink(missing_ok=True)
        shutil.rmtree(work_dir, ignore_errors=True)
        shutil.rmtree(asset_dir, ignore_errors=True)


def start_render_job(project_id: str) -> dict[str, Any]:
    project = get_project(project_id)
    if not project:
        raise KeyError(project_id)
    with _render_start_lock:
        active = get_render_job(project_id)
        if active and active["status"] in {"queued", "running"}:
            return active
        with db() as conn:
            other = conn.execute(
                """
                SELECT id, project_id FROM studio_render_jobs
                WHERE project_id<>? AND status IN ('queued','running')
                ORDER BY rowid DESC LIMIT 1
                """,
                (project_id,),
            ).fetchone()
        if other:
            raise RuntimeError("已有 Remotion 渲染任务正在运行，请完成后再试")
        ffmpeg = shutil.which("ffmpeg")
        ffprobe = shutil.which("ffprobe")
        if not ffmpeg or not ffprobe:
            raise RuntimeError("本机未安装 ffmpeg 或 ffprobe")
        cli = RENDERER_DIR / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"
        if not cli.is_file():
            raise RuntimeError("Remotion 依赖尚未安装，请先在 renderer/ 目录执行 npm install")
        job_id = uuid.uuid4().hex
        stamp = now_iso()
        cancel_event = threading.Event()
        with _render_registry_lock:
            _render_cancel_events[job_id] = cancel_event
        with db() as conn:
            conn.execute(
                """
                INSERT INTO studio_render_jobs(
                  id, project_id, status, stage, progress, message, created_at, updated_at
                ) VALUES (?, ?, 'queued', 'queued', 0, '等待渲染', ?, ?)
                """,
                (job_id, project_id, stamp, stamp),
            )
            conn.execute(
                "UPDATE studio_projects SET status='rendering', updated_at=? WHERE id=?",
                (stamp, project_id),
            )
        thread = threading.Thread(
            target=_run_render_job,
            args=(job_id, project_id, cancel_event),
            name=f"pmh-render-{job_id[:8]}",
            daemon=True,
        )
        thread.start()
    job = get_render_job(project_id)
    if not job:
        raise RuntimeError("无法创建渲染任务")
    return job


def cancel_render_job(project_id: str) -> dict[str, Any]:
    job = get_render_job(project_id)
    if not job:
        raise KeyError(project_id)
    if job["status"] not in {"queued", "running"}:
        raise ValueError("当前没有正在运行的渲染任务")
    job_id = job["id"]
    with _render_registry_lock:
        cancel_event = _render_cancel_events.get(job_id)
        process = _render_processes.get(job_id)
    if cancel_event is not None:
        cancel_event.set()
    if process is not None:
        _terminate_render_process(process)
    _update_render_job(
        job_id,
        status="failed",
        stage="cancelled",
        progress=job["progress"],
        message="渲染已取消",
        error="用户取消渲染",
        finished=True,
    )
    with db() as conn:
        conn.execute(
            """
            UPDATE studio_projects SET status='planned', updated_at=?
            WHERE id=? AND status='rendering'
            """,
            (now_iso(), project_id),
        )
    log_activity(
        "studio",
        "render_cancelled",
        target_id=project_id,
        message="已取消渲染任务",
    )
    return get_render_job(project_id) or job


def recover_render_jobs() -> None:
    stamp = now_iso()
    with db() as conn:
        rows = conn.execute(
            "SELECT id, project_id FROM studio_render_jobs WHERE status IN ('queued','running')"
        ).fetchall()
        for row in rows:
            conn.execute(
                """
                UPDATE studio_render_jobs
                SET status='failed', stage='interrupted', progress=1,
                    message='服务重启，渲染任务已中断', error='服务重启，渲染任务已中断',
                    updated_at=?, finished_at=?
                WHERE id=?
                """,
                (stamp, stamp, row["id"]),
            )
            conn.execute(
                "UPDATE studio_projects SET status='failed', updated_at=? WHERE id=? AND status='rendering'",
                (stamp, row["project_id"]),
            )


def _promote_candidates(
    work_id: int,
    candidate_ids: list[str],
    promotion_status: dict[str, Any],
) -> dict[str, Any]:
    promoted_candidates: list[str] = []
    promotion_errors: list[dict[str, str]] = []
    for candidate_id in candidate_ids:
        candidate = get_motion(candidate_id, include_adoption=True)
        if (
            not candidate
            or candidate.get("runtimeStatus") != "runnable"
            or not candidate.get("smokeRenderedAt")
        ):
            continue
        try:
            promoted = adopt_motion(candidate_id)
            if promoted.get("runtimeStatus") != "runnable":
                unadopt_motion(candidate_id)
                raise RuntimeError(
                    promoted.get("runtimeNote") or "候选素材转正后的运行审计未通过"
                )
            promoted_candidates.append(candidate_id)
            with db() as conn:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO work_motions(
                      work_id, motion_id, motion_title, motion_version
                    ) VALUES (?, ?, ?, ?)
                    """,
                    (
                        work_id,
                        promoted["id"],
                        promoted["title"],
                        promoted.get("upstreamRevision", ""),
                    ),
                )
        except Exception as exc:
            promotion_errors.append({"id": candidate_id, "error": str(exc)[:500]})
    if promoted_candidates or promotion_errors:
        promotion_status["candidates"] = {
            "promoted": promoted_candidates,
            "errors": promotion_errors,
        }
        promotion_status["status"] = (
            "completed"
            if len(promoted_candidates) == len(candidate_ids) and not promotion_errors
            else "partial"
        )
    return promotion_status


def _activate_generated_music(bgm_id: str | None, stamp: str) -> list[str]:
    if not bgm_id:
        return []
    with db() as conn:
        row = conn.execute(
            """
            SELECT id FROM background_music
            WHERE id=? AND origin='generated' AND library_status='pending'
            """,
            (bgm_id,),
        ).fetchone()
        if not row:
            return []
        conn.execute(
            """
            UPDATE background_music
            SET library_status='active', updated_at=?
            WHERE id=?
            """,
            (stamp, bgm_id),
        )
    return [bgm_id]


def _serialized_final_review(function):
    @wraps(function)
    def wrapper(*args, **kwargs):
        with _final_review_lock:
            return function(*args, **kwargs)

    return wrapper


@_serialized_final_review
def approve_project(
    project_id: str,
    *,
    confirmed_by_user: bool,
    title: str = "",
    description: str = "",
    tags: list[str] | None = None,
) -> dict[str, Any]:
    if not confirmed_by_user:
        raise ValueError("只有用户确认满意并同意收录后才能发布作品")
    project = get_project(project_id)
    if not project:
        raise KeyError(project_id)
    if project.get("status") != "rendered":
        raise ValueError("项目还没有成功渲染的成片")
    outputs = project.get("outputs") or []
    if not outputs:
        raise ValueError("项目没有可验收的成片")
    output = outputs[0]
    if output["revision"] != project["revision"]:
        raise ValueError("当前成片不是最新计划版本，请重新渲染")
    source = (STUDIO_DIR / output["videoUrl"].removeprefix("/media/studio/")).resolve()
    if not source.is_file() or not source.is_relative_to(STUDIO_DIR.resolve()):
        raise ValueError("成片文件不存在")
    render_hash = _file_sha256(source)
    recorded_hash = str(output.get("sha256") or "").strip()
    if not recorded_hash:
        raise ValueError("成片缺少渲染哈希记录，请重新渲染后再确认")
    if recorded_hash != render_hash:
        raise ValueError("成片哈希与渲染记录不一致")

    existing = project.get("finalReview")
    if existing and existing["status"] == "approved" and existing.get("workId"):
        work = get_work(existing["workId"])
        return {
            "review": existing,
            "work": work,
            "project": get_project(project_id),
            "idempotent": True,
        }

    plan = project["plan"]
    plan_hash = plan["planHash"]
    candidate_ids = [
        item["id"] for item in plan.get("referenceMotions", []) if item.get("id")
    ]
    promotion_status = (
        {
            "status": "pending_smoke",
            "candidateIds": candidate_ids,
            "message": "候选动效未进入成片；运行适配与冒烟渲染通过后才允许转正。",
        }
        if candidate_ids
        else {"status": "none", "candidateIds": []}
    )
    review_id = existing["id"] if existing else uuid.uuid4().hex
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            INSERT INTO studio_final_reviews(
              id, project_id, output_id, plan_hash, render_hash, status,
              confirmed_by_user, candidate_ids_json, promotion_status_json,
              created_at
            ) VALUES (?, ?, ?, ?, ?, 'publishing', 1, ?, ?, ?)
            ON CONFLICT(project_id, output_id) DO UPDATE SET
              status='publishing',
              confirmed_by_user=1,
              plan_hash=excluded.plan_hash,
              render_hash=excluded.render_hash,
              candidate_ids_json=excluded.candidate_ids_json,
              promotion_status_json=excluded.promotion_status_json
            """,
            (
                review_id,
                project_id,
                output["id"],
                plan_hash,
                render_hash,
                json_dumps(candidate_ids),
                json_dumps(promotion_status),
                stamp,
            ),
        )
        conversation = conn.execute(
            """
            SELECT provider_id, model_id FROM studio_conversations
            WHERE project_id=? ORDER BY updated_at DESC LIMIT 1
            """,
            (project_id,),
        ).fetchone()
    models = (
        [f"{conversation['provider_id']}:{conversation['model_id']}"]
        if conversation
        else []
    )
    work = None
    reused_work = False
    try:
        existing_work = find_work_by_sha256(render_hash)
        if existing_work:
            # The same rendered file is already in the collection; never insert it twice.
            work = existing_work
            reused_work = True
        else:
            work = publish_work(
                source,
                title=title.strip() or project["title"],
                published_by="agent",
                description=description.strip(),
                tags=[
                    "动效工作台",
                    "Remotion",
                    *(tags or []),
                ],
                project=project["title"],
                tools=["Remotion", "Personal Motion Hub"],
                models=models,
                script=json.dumps(
                    {
                        "script": plan.get("script", {}),
                        "storyboard": plan.get("storyboard", {}),
                    },
                    ensure_ascii=False,
                ),
                prompt=project["prompt"],
                project_path=str(ROOT),
                motion_ids=[item["id"] for item in plan.get("motions", [])],
            )
        promotion_status = _promote_candidates(
            work["id"],
            candidate_ids,
            promotion_status,
        )
        bgm_id = (plan.get("bgm") or {}).get("id")
        approved_at = now_iso()
        activated_music = _activate_generated_music(bgm_id, approved_at)
        if activated_music:
            promotion_status["music"] = {
                "status": "activated",
                "ids": activated_music,
            }
        with db() as conn:
            conn.execute(
                """
                UPDATE studio_final_reviews
                SET status='approved', work_id=?, approved_at=?,
                    promotion_status_json=?
                WHERE id=?
                """,
                (
                    work["id"],
                    approved_at,
                    json_dumps(promotion_status),
                    review_id,
                ),
            )
    except Exception as exc:
        with db() as conn:
            conn.execute(
                """
                UPDATE studio_final_reviews
                SET status='failed', promotion_status_json=?
                WHERE id=?
                """,
                (
                    json_dumps(
                        {
                            **promotion_status,
                            "error": str(exc)[:1000],
                        }
                    ),
                    review_id,
                ),
            )
        raise
    log_activity(
        "studio",
        "final_review",
        actor="user",
        target_id=project_id,
        message=f"用户确认满意并收录作品：{work['title']}",
        meta={
            "workId": work["id"],
            "planHash": plan_hash,
            "renderHash": render_hash,
        },
    )
    approved_project = get_project(project_id)
    assert approved_project is not None
    return {
        "review": approved_project.get("finalReview"),
        "work": work,
        "project": approved_project,
        "idempotent": False,
        "reusedWork": reused_work,
    }


def recover_final_reviews() -> dict[str, int]:
    recovered = 0
    failed = 0
    stamp = now_iso()
    with db() as conn:
        rows = [
            dict(row)
            for row in conn.execute(
                """
                SELECT r.*, p.plan_json
                FROM studio_final_reviews r
                JOIN studio_projects p ON p.id=r.project_id
                WHERE r.status='publishing'
                """
            ).fetchall()
        ]
    for row in rows:
        work = find_work_by_sha256(row["render_hash"])
        status = json_loads(row["promotion_status_json"], {}) or {}
        if not work:
            status["error"] = "发布事务中断，成片尚未进入作品集；请在页面重新确认收录。"
            with db() as conn:
                conn.execute(
                    """
                    UPDATE studio_final_reviews
                    SET status='failed', promotion_status_json=?
                    WHERE id=?
                    """,
                    (json_dumps(status), row["id"]),
                )
            failed += 1
            continue
        plan = json_loads(row["plan_json"], {}) or {}
        bgm_id = (plan.get("bgm") or {}).get("id")
        activated_music = _activate_generated_music(bgm_id, stamp)
        if activated_music:
            status["music"] = {"status": "activated", "ids": activated_music}
        candidate_ids = [
            str(item)
            for item in (json_loads(row["candidate_ids_json"], []) or [])
            if item
        ]
        if candidate_ids:
            status.setdefault("candidateIds", candidate_ids)
            status = _promote_candidates(int(work["id"]), candidate_ids, status)
        with db() as conn:
            conn.execute(
                """
                UPDATE studio_final_reviews
                SET status='approved', work_id=?, approved_at=?,
                    promotion_status_json=?
                WHERE id=?
                """,
                (work["id"], stamp, json_dumps(status), row["id"]),
            )
        recovered += 1
    return {"recovered": recovered, "failed": failed}


def studio_catalog() -> dict[str, Any]:
    styles = search_styles(group="palette", limit=40)["items"]
    fonts = [item for item in search_fonts(limit=200)["items"] if item.get("bundled")][:24]
    sounds = search_sounds(scope="local", limit=40)["items"]
    bgms = list_background_music(include_pending=True, limit=80)["items"]
    motion_rows = _adopted_motion_ids()
    motions = [
        item
        for motion_id in motion_rows
        if (item := get_motion(motion_id["id"]))
        and item.get("runtimeStatus") == "runnable"
    ]
    return {
        "recipes": [_public_recipe(recipe) for recipe in RECIPES],
        "options": {
            "styles": [
                {
                    "id": item["id"],
                    "title": item.get("titleZh") or item.get("title") or item["id"],
                    "category": item.get("category", ""),
                    "palette": item.get("palette", {}),
                    "tokens": item.get("tokens", {}),
                }
                for item in styles
            ],
            "fonts": [
                {
                    "id": item["id"],
                    "title": item.get("title") or item.get("family"),
                    "family": item.get("family"),
                    "mediaUrl": item.get("mediaUrl"),
                }
                for item in fonts
            ],
            "motions": [_motion_snapshot(item) for item in motions],
            "sounds": [
                {
                    "id": item["id"],
                    "title": item.get("titleZh") or item.get("title"),
                    "category": item.get("category", ""),
                    "fileUrl": item.get("fileUrl", ""),
                    "durationSeconds": item.get("durationSeconds"),
                }
                for item in sounds
            ],
            "bgms": [
                {
                    "id": item["id"],
                    "title": item["title"],
                    "artist": item["artist"],
                    "fileUrl": item["fileUrl"],
                    "durationSeconds": item["durationSeconds"],
                    "libraryStatus": item["libraryStatus"],
                    "tags": item["tags"],
                }
                for item in bgms
            ],
        },
        "counts": {
            "styles": len(styles),
            "fonts": len(fonts),
            "motions": len(motions),
            "sounds": len(sounds),
            "bgms": len(bgms),
        },
    }


def studio_counts() -> dict[str, int]:
    with db() as conn:
        projects = conn.execute("SELECT COUNT(*) AS n FROM studio_projects").fetchone()["n"]
        outputs = conn.execute("SELECT COUNT(*) AS n FROM studio_outputs").fetchone()["n"]
    return {"projects": projects, "outputs": outputs}
