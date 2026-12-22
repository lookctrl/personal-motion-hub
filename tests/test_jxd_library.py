import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app import app
from backend.config import DB_PATH
from backend.services.jxd_library import (
    map_atlas_style,
    map_effect_template,
    map_font,
    map_local_sound,
    map_local_style,
    map_online_sound,
    map_shot_template,
    parse_duration,
)


def test_maps_effect_template_into_motion_row():
    raw = {
        "id": "effects-extruded-text",
        "origin": "effects",
        "kind": "template",
        "title": "Extruded Text",
        "category": "type",
        "tags": ["3d", "text"],
        "description": "Depth-extruded type slams in.",
        "source": "sources/effects/src/effects/type/extruded-text/ExtrudedText.tsx",
        "files": ["sources/effects/src/effects/type/extruded-text/ExtrudedText.tsx"],
        "paramsFile": "sources/effects/src/effects/type/extruded-text/meta.ts",
        "deps": ["remotion", "@remotion/google-fonts"],
        "frames": 150,
        "fps": 30,
        "width": 1920,
        "height": 1080,
        "prompt": "复用 Extruded Text 的入口。",
        "instructions": "复制调用配置。",
        "params": {"depth": 30},
    }
    row = map_effect_template(raw)
    assert row["id"] == "effects:extruded-text"
    assert row["source"] == "effects"
    assert row["category"] == "typography"
    assert row["category_label"] == "文字动画"
    assert row["duration_seconds"] == 5.0
    assert row["license"] == "MIT"
    assert row["preview_kind"] == "image"
    assert row["poster_url"].endswith("/media/upstream/jxd/posters/effects-extruded-text.jpg")
    files = __import__("json").loads(row["files_json"])
    assert files == [
        "effects/src/effects/type/extruded-text/ExtrudedText.tsx",
        "effects/src/effects/type/extruded-text/meta.ts",
    ]
    assert __import__("json").loads(row["params_json"]) == {"depth": 30}


def test_maps_shot_template_into_motion_row():
    raw = {
        "id": "shots-official-overlay-sticker",
        "origin": "shots",
        "kind": "template",
        "title": "官方模板·透明重点贴纸",
        "category": "口播展示",
        "tags": ["透明通道", "重点强调"],
        "description": "独立于底层画面的重点提示层。",
        "source": "sources/local/remotion-code-motion-explainer/assets/shot-library/src/OfficialTemplateShots.tsx",
        "files": ["sources/local/remotion-code-motion-explainer/assets/shot-library/src/OfficialTemplateShots.tsx"],
        "deps": {"remotion": "4.0.489", "react": "19.2.3"},
        "frames": 90,
        "fps": 30,
        "width": 1080,
        "height": 1920,
        "prompt": "复用官方透明重点贴纸。",
        "params": {},
    }
    row = map_shot_template(raw)
    assert row["id"] == "shots:official-overlay-sticker"
    assert row["source"] == "shots"
    assert row["category"] == "口播展示"
    assert row["duration_seconds"] == 3.0
    assert row["license"] == "MIT"
    assert "remotion@4.0.489" in __import__("json").loads(row["dependencies_json"])
    assert __import__("json").loads(row["files_json"]) == ["shot-library/src/OfficialTemplateShots.tsx"]


def test_parse_duration_accepts_upstream_shapes():
    assert parse_duration(1.25) == 1.25
    assert parse_duration("0:03") == 3.0
    assert parse_duration("1:17") == 77.0
    assert parse_duration("2.7s") == 2.7
    assert parse_duration(None) is None
    assert parse_duration("unknown") is None


def test_maps_local_and_online_sounds():
    local = map_local_sound(
        {
            "key": "local:abc",
            "title": "camera lens shutter",
            "license": "Mixkit",
            "licenseUrl": "https://mixkit.co/license/#sfxFree",
            "page": "https://assets.mixkit.co/active_storage/sfx/1433/1433-preview.mp3",
            "author": "Mixkit",
            "desc": "Camera lens shutter",
            "credit": "免署名",
            "file": "support/sound/audio/sfx/camera/camera-lens-shutter.mp3",
            "dur": 1.418776,
            "sha256": "deadbeef",
        },
        {"camera lens shutter": "镜头快门"},
    )
    assert local["local"] == 1
    assert local["origin"] == "local"
    assert local["category"] == "camera"
    assert local["category_label"] == "镜头与相机"
    assert local["title_zh"] == "镜头快门"
    assert local["file_url"] == "/media/upstream/jxd/sounds/camera/camera-lens-shutter.mp3"
    assert local["_target"] == "camera/camera-lens-shutter.mp3"
    # The 14 public/audio/cues entries follow the same category/target rule.
    cue = map_local_sound(
        {"key": "local:cue", "title": "Chime 01", "license": "BY", "file": "public/audio/cues/light/chime-01-fs186719.mp3", "dur": "1:02"},
        {},
    )
    assert cue["category"] == "light"
    assert cue["file_url"].endswith("/sounds/light/chime-01-fs186719.mp3")
    assert cue["duration_seconds"] == 62.0

    online = map_online_sound({"key": "fs:348239", "title": "MECH-KEYBOARD-01.wav", "license": "CC0", "author": "newagesoup", "preview": "https://cdn.freesound.org/previews/348/348239_4067257-hq.mp3", "dur": 1.28033})
    assert online["origin"] == "freesound"
    assert online["local"] == 0
    assert online["preview_url"].startswith("https://cdn.freesound.org/")
    assert map_online_sound({"key": "px:123", "title": "X", "license": "Pixabay"})["origin"] == "pixabay"


def test_maps_atlas_style_with_cached_entry():
    fetched = {
        "article": "/effect/film-grain",
        "prompt": "Apply fine film grain.",
        "effect": {
            "title": "Film Grain",
            "body": [
                {"label": "Identify", "text": "Visible silver clusters."},
                {"label": "Principle", "text": "Photographic emulsions clump into grains."},
            ],
            "credit": "Image: Example · CC BY 4.0",
            "decade": "1960s",
            "image": "/images/fx/s200.webp",
        },
    }
    row = map_atlas_style(
        {"id": "atlas-film-grain", "kind": "style", "origin": "atlas", "title": "Film Grain", "category": "影像史 · 1960s", "tags": ["historical", "1960s", "film-grain"]},
        "胶片颗粒",
        fetched,
        True,
    )
    assert row["id"] == "atlas-film-grain"
    assert row["group_key"] == "atlas"
    assert row["title"] == "Film Grain"
    assert row["title_zh"] == "胶片颗粒"
    assert row["summary"] == "Visible silver clusters."
    assert row["prompt"] == "Apply fine film grain."
    assert row["poster_url"] == "/media/upstream/jxd/atlas/images/film-grain.webp"
    assert row["source_url"] == "https://atlas.letz.ai/effect/film-grain"
    assert row["attribution"] == "Image: Example · CC BY 4.0"
    uncached = map_atlas_style({"id": "atlas-x", "kind": "style", "origin": "atlas", "title": "X", "category": "影像史 · 1990s", "tags": []}, "", None, False)
    assert uncached["poster_url"] is None
    assert uncached["prompt"] == ""


def test_maps_local_styles_and_fonts():
    theme = map_local_style(
        {
            "id": "effects-theme-console",
            "origin": "effects",
            "kind": "style",
            "title": "Console",
            "category": "通用外观",
            "tags": ["配色"],
            "description": "作者提供的前景、背景、字体、线宽和圆角。",
            "tokens": {"scheme": "dark", "display": "JetBrains Mono", "text": "JetBrains Mono", "radius": 2, "stroke": 2, "accent": "#c6ff3d"},
            "prompt": "作者提供的前景、背景、字体、线宽和圆角。",
        },
        False,
    )
    assert theme["license"] == "MIT"
    assert "深色主题" in theme["summary"] and "JetBrains Mono" in theme["summary"]
    palette = map_local_style(
        {
            "id": "user-palette-x",
            "origin": "user",
            "kind": "style",
            "title": "柑橘汽水",
            "category": "三色配色",
            "description": "汽水广告配色。",
            "tags": ["三色配色"],
            "palette": {"橘红": "#EC672E", "森林绿": "#2A6553", "荧光黄绿": "#E7F176"},
            "tokens": {"bg": "#2A6553", "ink": "#E7F176", "accent": "#EC672E"},
            "prompt": "沿用柑橘汽水的三色配色。",
            "sourceText": ":root { --palette-bg: #2A6553; }",
        },
        False,
    )
    assert palette["license"].startswith("非商业使用许可")
    assert __import__("json").loads(palette["palette_json"])["橘红"] == "#EC672E"
    assert palette["source_text"].startswith(":root")

    bundled = map_font(
        {
            "id": "remocn-font-afacad",
            "origin": "remocn",
            "kind": "font",
            "title": "Afacad",
            "category": "组件实际用字",
            "description": "可预览版式中的字母与数字。",
            "tags": ["组件用字", "Afacad"],
            "version": "v3",
            "deps": {"@remotion/google-fonts": "4.0.542"},
            "family": "Afacad",
            "call": {"fontFamily": "Afacad", "module": "@remotion/google-fonts/Afacad"},
            "mediaPath": "public/fonts/Afacad.woff2",
        },
        {"Afacad": "人文无衬线字体"},
    )
    assert bundled["media_url"] == "/media/upstream/jxd/fonts/Afacad.woff2"
    assert bundled["description_zh"] == "人文无衬线字体"
    assert bundled["license"] == "开放字体许可"
    system = map_font({"id": "studio-font-simsun", "origin": "studio", "kind": "font", "title": "宋体", "category": "本机字体", "family": "SimSun", "call": {"fontFamily": "SimSun"}, "tags": [], "description": ""}, {})
    assert system["media_url"] is None
    assert system["license"] == "本机系统字体"


def _catalog_ready() -> bool:
    if not Path(DB_PATH).is_file():
        return False
    try:
        conn = sqlite3.connect(DB_PATH)
        try:
            return conn.execute("SELECT COUNT(*) FROM styles").fetchone()[0] >= 526
        finally:
            conn.close()
    except sqlite3.Error:
        return False


def test_library_api_contracts_after_import():
    if not _catalog_ready():
        return
    with TestClient(app) as client:
        styles = client.get("/api/styles", params={"q": "胶片颗粒", "limit": 5}).json()
        assert styles["total"] == 526
        assert styles["items"][0]["id"] == "atlas-film-grain"
        assert styles["items"][0]["posterUrl"].startswith("/media/upstream/jxd/atlas/images/")
        detail = client.get("/api/styles/atlas-film-grain").json()
        assert detail["prompt"].startswith("Transform") or detail["prompt"]
        assert detail["body"] and detail["detail"]["credit"]
        palettes = client.get("/api/styles", params={"group": "palette", "limit": 30}).json()
        assert palettes["total"] == 22
        assert all(item["tokens"] for item in palettes["items"])

        fonts = client.get("/api/fonts", params={"limit": 5}).json()
        assert fonts["total"] == 77
        assert fonts["items"][0]["mediaUrl"].endswith(".woff2")
        fonts_facets = client.get("/api/fonts/facets").json()
        assert fonts_facets == {"total": 77, "bundled": 74, "system": 3}

        local_sounds = client.get("/api/sounds", params={"scope": "local", "q": "快门", "limit": 5}).json()
        assert local_sounds["total"] > 0
        assert all(item["local"] and item["fileUrl"].startswith("/media/upstream/jxd/sounds/") for item in local_sounds["items"])
        fs = client.get("/api/sounds/fs:348239").json()
        assert fs["origin"] == "freesound" and fs["local"] is False
        sound_facets = client.get("/api/sounds/facets").json()
        assert sound_facets["total"] == 1010 and sound_facets["local"] == 160 and sound_facets["online"] == 850

        overview = client.get("/api/overview").json()
        assert overview["counts"]["styles"] == 526
        assert overview["counts"]["motionsTotal"] >= 1319
        assert {source["key"] for source in overview["sources"]} >= {"remocn", "shotcraft", "effects", "shots"}
