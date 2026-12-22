"""Read-only queries for the visual-style, font and sound libraries."""
from __future__ import annotations

import json
import re
from typing import Any

import numpy as np

from ..db import db, json_loads
from .embeddings import embed_query, model_ready
from .jxd_library import SOUND_ORIGIN_LABELS, STYLE_GROUP_LABELS

STYLE_GLOSSARY: dict[str, str] = {
    "故障": "glitch datamosh corruption",
    "蒸汽波": "vaporwave",
    "复古": "retro vintage analog",
    "胶片": "film analog grain",
    "颗粒": "grain",
    "老照片": "vintage photography early photograph",
    "老电影": "old film silent cinema",
    "黑白": "black and white monochrome",
    "网点": "halftone dot screen",
    "半调": "halftone",
    "像素": "pixel pixel art",
    "霓虹": "neon glow",
    "赛博": "cyberpunk",
    "录像带": "vhs tape",
    "电视": "crt television scanlines",
    "扫描线": "scanlines crt",
    "蓝晒": "cyanotype",
    "水彩": "watercolor",
    "油画": "oil painting",
    "铅笔": "pencil sketch drawing",
    "版画": "printmaking woodcut",
    "印刷": "print risograph halftone",
    "光晕": "flare glow",
    "漏光": "light leak",
    "景深": "depth of field bokeh",
    "移轴": "tilt shift",
    "鱼眼": "fisheye",
    "色差": "chromatic aberration",
    "热成像": "thermal infrared",
    "夜视": "night vision",
    "动态模糊": "motion blur",
    "多重曝光": "multiple exposure",
    "拼贴": "collage",
    "玻璃": "glass",
    "金属": "metal",
    "漫画": "comic manga",
    "动漫": "anime cel",
    "赛璐璐": "cel animation",
    "点阵": "dot matrix dither",
    "抖动": "dithering dither",
    "未来": "futuristic future",
    "太空": "space",
    "水下": "underwater",
    "影子": "shadow silhouette",
    "折射": "refraction",
    "镜像": "mirror reflection",
    "模糊": "blur soft focus",
    "发光": "glow luminous",
    "描边": "outline edge contour",
    "像素化": "pixelation mosaic",
    "马赛克": "mosaic pixelation",
}

SOUND_GLOSSARY: dict[str, str] = {
    "转场": "transition whoosh sweep",
    "滑动": "swipe slide whoosh",
    "快门": "shutter camera",
    "相机": "camera shutter lens",
    "打字": "typing typewriter keyboard",
    "键盘": "keyboard keypress typing",
    "点击": "click tap press",
    "按钮": "button click ui",
    "界面": "ui interface",
    "提示": "notification alert beep chime ding",
    "通知": "notification alert",
    "警告": "alert alarm error",
    "成功": "success confirm complete",
    "升级": "level up power up",
    "胶片": "film projector tape",
    "倒带": "rewind tape",
    "打字机": "typewriter",
    "纸张": "paper page turn",
    "书写": "write pencil pen",
    "风声": "wind whoosh air",
    "气泡": "bubble pop",
    "水滴": "water drop waterdrop",
    "上升": "riser rise up whoosh",
    "蓄力": "riser build up",
    "冲击": "impact hit bass boom punch",
    "重音": "impact hit bass boom",
    "鼓掌": "applause clap",
    "人群": "crowd applause",
    "心跳": "heartbeat",
    "闪烁": "sparkle shimmer chime",
    "铃": "bell chime ding",
    "开关": "switch toggle click",
    "齿轮": "gear mech",
    "时钟": "clock tick timer",
    "倒计时": "countdown bleep tick",
    "故障": "glitch static electric",
    "电流": "electric glitch zap",
    "科幻": "scifi sci-fi futuristic space",
    "激光": "laser",
    "弹出": "pop",
    "确认": "confirm confirmation",
    "取消": "cancel back",
    "数据": "data compute digital",
    "扫描": "scan sweep",
    "加载": "load power up",
    "电影": "cinematic trailer",
    "低音": "bass low",
    "环境": "ambience ambient",
    "音乐": "music beat melody jingle loop",
    "节拍": "beat rhythm loop bpm",
    "节奏": "rhythm beat loop",
    "钢琴": "piano",
    "吉他": "guitar",
    "合成器": "synth",
    "游戏": "game arcade level up jump",
    "金币": "coin",
    "跳跃": "jump",
    "复古": "retro vintage arcade",
    "呼气": "breath",
    "呼吸": "breath",
    "爆炸": "explosion boom",
    "引擎": "engine",
    "快门声": "shutter camera",
    "提示音": "beep notification alert chime",
}


def expand_terms(query: str, glossary: dict[str, str]) -> str:
    lowered = query.lower()
    extras: list[str] = []
    for phrase, translation in glossary.items():
        if phrase in lowered:
            extras.extend(translation.split())
    if not extras:
        return query
    return query + " " + " ".join(dict.fromkeys(extras))


def query_terms(text: str) -> list[str]:
    words = re.findall(r"[a-z0-9][a-z0-9\-]{1,}|[\u4e00-\u9fff]{2,}", text.lower())
    out: list[str] = []
    for word in words:
        out.append(word)
        if re.fullmatch(r"[\u4e00-\u9fff]+", word) and len(word) > 2:
            out.extend(word[i : i + 2] for i in range(len(word) - 1))
    return list(dict.fromkeys(out))[:24]


# ---------------------------------------------------------------------------
# Styles
# ---------------------------------------------------------------------------

STYLE_LIST_COLUMNS = """
rowid AS __rowid, id, origin, group_key, category, category_label, title, title_zh, summary, prompt,
body_json, palette_json, tokens_json, tags_json, poster_url, source_url, license,
license_url, attribution, updated_at
"""


def _decorate_style(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "origin": row["origin"],
        "group": row["group_key"],
        "groupLabel": STYLE_GROUP_LABELS.get(row["group_key"], row["group_key"]),
        "category": row["category"],
        "categoryLabel": row["category_label"] or row["category"],
        "title": row["title"],
        "titleZh": row["title_zh"] or "",
        "summary": row["summary"] or "",
        "prompt": row["prompt"] or "",
        "posterUrl": row["poster_url"],
        "sourceUrl": row["source_url"],
        "license": row["license"] or "",
        "licenseUrl": row["license_url"] or "",
        "attribution": row["attribution"] or "",
        "tags": json_loads(row.get("tags_json"), []),
        "palette": json_loads(row.get("palette_json"), {}),
        "tokens": json_loads(row.get("tokens_json"), {}),
        "updatedAt": row.get("updated_at") or "",
    }


def _style_lexical_score(terms: list[str], item: dict[str, Any]) -> float:
    if not terms:
        return 0.0
    title = (item["title"] or "").lower()
    title_zh = (item["titleZh"] or "").lower()
    category = f"{item['category']} {item['categoryLabel']}".lower()
    summary = (item["summary"] or "").lower()
    prompt = (item["prompt"] or "").lower()
    tags = " ".join(item.get("tags") or []).lower()
    score = 0.0
    for term in terms:
        if term in title or term in title_zh:
            score += 4.0
        if term in category or term in tags:
            score += 1.4
        if term in summary:
            score += 1.6
        if term in prompt:
            score += 0.9
    return round(score, 4)


def _load_style_vectors(ids: list[str]) -> tuple[list[str], np.ndarray]:
    if not ids:
        return [], np.zeros((0, 0), dtype=np.float32)
    found: list[str] = []
    vectors: list[np.ndarray] = []
    with db() as conn:
        for offset in range(0, len(ids), 400):
            chunk = ids[offset : offset + 400]
            marks = ",".join("?" for _ in chunk)
            rows = conn.execute(
                f"SELECT style_id, dim, vector FROM style_embeddings WHERE style_id IN ({marks})",
                chunk,
            ).fetchall()
            for row in rows:
                found.append(row["style_id"])
                vectors.append(np.frombuffer(row["vector"], dtype=np.float32, count=row["dim"]))
    if not vectors:
        return [], np.zeros((0, 0), dtype=np.float32)
    return found, np.stack(vectors)


def style_facets() -> dict[str, Any]:
    with db() as conn:
        total = conn.execute("SELECT COUNT(*) AS n FROM styles").fetchone()["n"]
        group_rows = conn.execute("SELECT group_key, COUNT(*) AS n FROM styles GROUP BY group_key").fetchall()
        category_rows = conn.execute(
            """
            SELECT group_key, category, category_label, COUNT(*) AS n, MIN(rowid) AS first_row
            FROM styles GROUP BY group_key, category, category_label
            ORDER BY CASE group_key WHEN 'palette' THEN 0 ELSE 1 END, first_row
            """
        ).fetchall()
    counts = {row["group_key"]: row["n"] for row in group_rows}
    return {
        "total": total,
        "groups": [
            {"key": "all", "label": "全部", "count": total},
            {"key": "palette", "label": STYLE_GROUP_LABELS["palette"], "count": counts.get("palette", 0)},
            {"key": "atlas", "label": STYLE_GROUP_LABELS["atlas"], "count": counts.get("atlas", 0)},
        ],
        "categories": [
            {
                "key": row["category"],
                "label": row["category_label"] or row["category"],
                "group": row["group_key"],
                "count": row["n"],
            }
            for row in category_rows
        ],
    }


def search_styles(query: str = "", *, group: str = "", category: str = "", limit: int = 24, offset: int = 0) -> dict[str, Any]:
    where: list[str] = []
    params: list[Any] = []
    if group in {"atlas", "palette"}:
        where.append("group_key=?")
        params.append(group)
    if category:
        where.append("category=?")
        params.append(category)
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    with db() as conn:
        rows = [dict(r) for r in conn.execute(f"SELECT {STYLE_LIST_COLUMNS} FROM styles {clause} ORDER BY rowid", params).fetchall()]
    items = []
    for row in rows:
        item = _decorate_style(row)
        item["__order"] = row["__rowid"]
        items.append(item)
    q = (query or "").strip()
    semantic_active = False
    if q:
        expanded = expand_terms(q, STYLE_GLOSSARY)
        terms = query_terms(expanded)
        query_vec = embed_query(expanded) if model_ready() else None
        semantic: dict[str, float] = {}
        if query_vec is not None:
            found, vectors = _load_style_vectors([item["id"] for item in items])
            if found:
                semantic_active = True
                scores = vectors @ query_vec
                semantic = {style_id: float(score) for style_id, score in zip(found, scores)}
        z_scores: dict[str, float] = {}
        if semantic_active:
            for group_key in {item["group"] for item in items}:
                values = [semantic[item["id"]] for item in items if item["group"] == group_key and item["id"] in semantic]
                if not values:
                    continue
                arr = np.asarray(values, dtype=np.float32)
                mean = float(arr.mean())
                std = float(arr.std())
                for item in items:
                    if item["group"] == group_key and item["id"] in semantic:
                        z_scores[item["id"]] = (semantic[item["id"]] - mean) / std if std > 1e-6 else 0.0
        # Palette and Atlas records have different text lengths; rank inside each
        # group and blend semantic + keyword evidence.
        ranked: list[tuple[float, dict[str, Any]]] = []
        for item in items:
            sem = semantic.get(item["id"], 0.0)
            lex = _style_lexical_score(terms, item)
            if semantic_active:
                score = z_scores.get(item["id"], -2.5) + 0.3 * (sem - 0.82) + lex * 0.12
            else:
                score = lex
            if semantic_active and lex <= 0 and item["id"] not in semantic:
                score -= 5.0
            item["semanticScore"] = round(sem, 5) if semantic_active else None
            item["lexicalScore"] = round(lex, 4)
            item["score"] = round(float(score), 5)
            ranked.append((score, item))
        ranked.sort(key=lambda pair: (-pair[0], pair[1]["title"]))
        ordered = [item for _, item in ranked]
    else:
        # Colour palettes and themes are directly actionable, so they lead the
        # unfiltered view; Atlas entries keep the upstream chronological order.
        ordered = sorted(items, key=lambda item: (0 if item["group"] == "palette" else 1, item["__order"]))
        for item in ordered:
            item["semanticScore"] = None
            item["lexicalScore"] = 0.0
            item["score"] = 0.0
    for item in items:
        item.pop("__order", None)
    total = len(ordered)
    return {
        "items": ordered[offset : offset + limit],
        "total": total,
        "available": len(items),
        "limit": limit,
        "offset": offset,
        "query": q,
        "expandedQuery": expand_terms(q, STYLE_GLOSSARY) if q else "",
        "semanticActive": semantic_active and bool(q),
    }


def get_style(style_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute("SELECT * FROM styles WHERE id=?", (style_id,)).fetchone()
    if not row:
        return None
    data = dict(row)
    item = _decorate_style(data)
    item.update(
        {
            "body": json_loads(data["body_json"], []),
            "detail": json_loads(data["detail_json"], {}),
            "palette": json_loads(data["palette_json"], {}),
            "tokens": json_loads(data["tokens_json"], {}),
            "sourceText": data["source_text"] or "",
        }
    )
    return item


# ---------------------------------------------------------------------------
# Fonts
# ---------------------------------------------------------------------------


def _decorate_font(row: dict[str, Any]) -> dict[str, Any]:
    bundled = bool(row.get("media_url"))
    return {
        "id": row["id"],
        "origin": row["origin"],
        "kind": "bundled" if bundled else "system",
        "bundled": bundled,
        "family": row["family"],
        "title": row["title"],
        "category": row["category"] or "",
        "description": row["description"] or "",
        "descriptionZh": row["description_zh"] or "",
        "tags": json_loads(row["tags_json"], []),
        "version": row["version"] or "",
        "dependencies": json_loads(row["dependencies_json"], {}),
        "call": json_loads(row["call_json"], {}),
        "mediaUrl": row["media_url"],
        "sourceText": row["source_text"] or "",
        "sourceUrl": row["source_url"],
        "license": row["license"] or "",
        "licenseUrl": row["license_url"] or "",
        "attribution": row["attribution"] or "",
    }


def _font_score(terms: list[str], item: dict[str, Any]) -> float:
    family = item["family"].lower()
    title = item["title"].lower()
    zh = (item["descriptionZh"] or "").lower()
    description = item["description"].lower()
    tags = " ".join(item["tags"]).lower()
    score = 0.0
    for term in terms:
        if term == family or term == title:
            score += 8.0
        elif term in family or term in title:
            score += 4.0
        if term in zh:
            score += 2.4
        if term in description or term in tags:
            score += 1.0
    return score


def font_facets() -> dict[str, Any]:
    with db() as conn:
        rows = conn.execute(
            "SELECT CASE WHEN media_url IS NULL OR media_url='' THEN 'system' ELSE 'bundled' END AS kind, COUNT(*) AS n FROM fonts GROUP BY kind"
        ).fetchall()
    counts = {row["kind"]: row["n"] for row in rows}
    return {
        "total": counts.get("bundled", 0) + counts.get("system", 0),
        "bundled": counts.get("bundled", 0),
        "system": counts.get("system", 0),
    }


def search_fonts(query: str = "", *, kind: str = "", limit: int = 100, offset: int = 0) -> dict[str, Any]:
    where: list[str] = []
    params: list[Any] = []
    if kind == "bundled":
        where.append("media_url IS NOT NULL AND media_url<>''")
    elif kind == "system":
        where.append("(media_url IS NULL OR media_url='')")
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    with db() as conn:
        rows = [dict(r) for r in conn.execute(f"SELECT * FROM fonts {clause} ORDER BY rowid", params).fetchall()]
    items = [_decorate_font(row) for row in rows]
    q = (query or "").strip()
    if q:
        terms = query_terms(q)
        scored = [(_font_score(terms, item), item) for item in items]
        scored = [(score, item) for score, item in scored if score > 0]
        scored.sort(key=lambda pair: (-pair[0], pair[1]["family"]))
        ordered = [item for _, item in scored]
    else:
        ordered = items
    total = len(ordered)
    return {
        "items": ordered[offset : offset + limit],
        "total": total,
        "available": len(items),
        "limit": limit,
        "offset": offset,
        "query": q,
    }


def get_font(font_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute("SELECT * FROM fonts WHERE id=?", (font_id,)).fetchone()
    return _decorate_font(dict(row)) if row else None


# ---------------------------------------------------------------------------
# Sounds
# ---------------------------------------------------------------------------


def _decorate_sound(row: dict[str, Any]) -> dict[str, Any]:
    origin = row["origin"]
    return {
        "id": row["id"],
        "origin": origin,
        "originLabel": SOUND_ORIGIN_LABELS.get(origin, origin),
        "local": bool(row["local"]),
        "category": row["category"] or "",
        "categoryLabel": row["category_label"] or "",
        "title": row["title"],
        "titleZh": row["title_zh"] or "",
        "description": row["description"] or "",
        "durationSeconds": row["duration_seconds"],
        "license": row["license"] or "",
        "licenseUrl": row["license_url"] or "",
        "pageUrl": row["page_url"] or "",
        "previewUrl": row["preview_url"] or "",
        "author": row["author"] or "",
        "credit": row["credit"] or "",
        "fileUrl": row["file_url"] or "",
        "sha256": row["sha256"] or "",
        "tags": json_loads(row["tags_json"], []),
    }


def _sound_score(terms: list[str], item: dict[str, Any]) -> float:
    title = item["title"].lower()
    title_zh = (item["titleZh"] or "").lower()
    description = item["description"].lower()
    author = item["author"].lower()
    category = f"{item['category']} {item['categoryLabel']}".lower()
    tags = " ".join(item["tags"]).lower()
    score = 0.0
    for term in terms:
        if term in title_zh or term in title:
            score += 4.0
        if term in description:
            score += 1.2
        if term in category or term in tags:
            score += 1.0
        if term in author:
            score += 0.4
    if score > 0 and item["local"]:
        # Locally playable files are immediately usable in a timeline.
        score += 1.0
    return round(score, 4)


def sound_facets() -> dict[str, Any]:
    with db() as conn:
        total = conn.execute("SELECT COUNT(*) AS n FROM sounds").fetchone()["n"]
        local = conn.execute("SELECT COUNT(*) AS n FROM sounds WHERE local=1").fetchone()["n"]
        categories = conn.execute(
            "SELECT category, category_label, COUNT(*) AS n FROM sounds WHERE local=1 AND category<>'' GROUP BY category, category_label ORDER BY n DESC, category"
        ).fetchall()
        origins = conn.execute("SELECT origin, COUNT(*) AS n FROM sounds GROUP BY origin ORDER BY CASE WHEN origin='local' THEN 0 ELSE 1 END, n DESC").fetchall()
    return {
        "total": total,
        "local": local,
        "online": total - local,
        "categories": [
            {"key": row["category"], "label": row["category_label"] or row["category"], "count": row["n"]}
            for row in categories
        ],
        "origins": [
            {"key": row["origin"], "label": SOUND_ORIGIN_LABELS.get(row["origin"], row["origin"]), "count": row["n"]}
            for row in origins
        ],
    }


def search_sounds(
    query: str = "",
    *,
    scope: str = "all",
    origin: str = "",
    category: str = "",
    limit: int = 48,
    offset: int = 0,
) -> dict[str, Any]:
    where: list[str] = []
    params: list[Any] = []
    if scope == "local":
        where.append("local=1")
    elif scope == "online":
        where.append("local=0")
    if origin:
        where.append("origin=?")
        params.append(origin)
    if category:
        where.append("category=?")
        params.append(category)
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    with db() as conn:
        rows = [dict(r) for r in conn.execute(f"SELECT * FROM sounds {clause} ORDER BY local DESC, rowid", params).fetchall()]
    items = [_decorate_sound(row) for row in rows]
    q = (query or "").strip()
    if q:
        expanded = expand_terms(q, SOUND_GLOSSARY)
        terms = query_terms(expanded)
        scored = [(_sound_score(terms, item), item) for item in items]
        scored = [(score, item) for score, item in scored if score > 0]
        scored.sort(key=lambda pair: (-pair[0], not pair[1]["local"], pair[1]["title"].lower()))
        ordered = [item for _, item in scored]
    else:
        ordered = items
    total = len(ordered)
    return {
        "items": ordered[offset : offset + limit],
        "total": total,
        "available": len(items),
        "limit": limit,
        "offset": offset,
        "query": q,
        "expandedQuery": expand_terms(q, SOUND_GLOSSARY) if q else "",
    }


def get_sound(sound_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute("SELECT * FROM sounds WHERE id=?", (sound_id,)).fetchone()
    return _decorate_sound(dict(row)) if row else None


def library_counts() -> dict[str, int]:
    with db() as conn:
        styles = conn.execute("SELECT COUNT(*) AS n FROM styles").fetchone()["n"]
        styles_atlas = conn.execute("SELECT COUNT(*) AS n FROM styles WHERE group_key='atlas'").fetchone()["n"]
        fonts = conn.execute("SELECT COUNT(*) AS n FROM fonts").fetchone()["n"]
        fonts_bundled = conn.execute("SELECT COUNT(*) AS n FROM fonts WHERE media_url IS NOT NULL AND media_url<>''").fetchone()["n"]
        sounds = conn.execute("SELECT COUNT(*) AS n FROM sounds").fetchone()["n"]
        sounds_local = conn.execute("SELECT COUNT(*) AS n FROM sounds WHERE local=1").fetchone()["n"]
    return {
        "styles": styles,
        "stylesAtlas": styles_atlas,
        "stylesPalette": styles - styles_atlas,
        "fonts": fonts,
        "fontsBundled": fonts_bundled,
        "fontsSystem": fonts - fonts_bundled,
        "sounds": sounds,
        "soundsLocal": sounds_local,
        "soundsOnline": sounds - sounds_local,
    }
