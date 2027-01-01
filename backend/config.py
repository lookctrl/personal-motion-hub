from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = Path(os.environ.get("PMH_DATA_DIR", ROOT / "data")).expanduser().resolve()
DB_PATH = DATA_DIR / "motion_hub.sqlite3"

UPSTREAM_DIR = DATA_DIR / "upstream"
REMOCN_DIR = UPSTREAM_DIR / "remocn"
REMOCN_THUMB_DIR = REMOCN_DIR / "thumbs"
SHOTCRAFT_DIR = UPSTREAM_DIR / "shotcraft"
SHOTCRAFT_MEDIA_DIR = SHOTCRAFT_DIR / "media"
SHOTCRAFT_POSTER_DIR = SHOTCRAFT_DIR / "posters"
SHOTCRAFT_SOURCE_DIR = SHOTCRAFT_DIR / "sources"

LIBRARY_DIR = DATA_DIR / "library"
COLLECTED_DIR = DATA_DIR / "collected"
COLLECTED_ORIGINAL_DIR = COLLECTED_DIR / "originals"
COLLECTED_PROXY_DIR = COLLECTED_DIR / "proxies"
COLLECTED_COVER_DIR = COLLECTED_DIR / "covers"
COLLECTED_FRAME_DIR = COLLECTED_DIR / "frames"
WORKS_DIR = DATA_DIR / "works"
WORKS_ORIGINAL_DIR = WORKS_DIR / "originals"
WORKS_PROXY_DIR = WORKS_DIR / "proxies"
WORKS_COVER_DIR = WORKS_DIR / "covers"
STUDIO_DIR = DATA_DIR / "studio"
STUDIO_OUTPUT_DIR = STUDIO_DIR / "outputs"
STUDIO_COVER_DIR = STUDIO_DIR / "covers"
STUDIO_TMP_DIR = STUDIO_DIR / "tmp"
BGM_DIR = DATA_DIR / "bgm"
BGM_AUDIO_DIR = BGM_DIR / "audio"
BGM_TMP_DIR = BGM_DIR / "tmp"
MODEL_DIR = DATA_DIR / "models" / "multilingual-e5-small"
TMP_DIR = DATA_DIR / "tmp"
CONFIG_DIR = DATA_DIR / "config"
COOKIE_FILE = CONFIG_DIR / "cookies.txt"
RENDERER_DIR = ROOT / "renderer"
RENDERER_PUBLIC_DIR = RENDERER_DIR / "public"

HOST = os.environ.get("PMH_HOST", "127.0.0.1")
PORT = int(os.environ.get("PMH_PORT", "4780"))
VIBE_PROMPT_VERSION = 8

REMOCN_COMMIT = "7a7e03f67858f1959d5d404eada792ccca212bd1"
REMOCN_DOCS_URL = "https://remocn.dev"
REMOCN_LICENSE_URL = (
    f"https://github.com/Remocn/remocn/blob/{REMOCN_COMMIT}/LICENSE"
)
SHOTCRAFT_COMMIT = "71d8bb7baa8c06a1bf74e2b6b6ce25169f314dc1"
SHOTCRAFT_REPO = "Vincentwei1021/video-shotcraft"
SHOTCRAFT_LICENSE_URL = (
    f"https://github.com/{SHOTCRAFT_REPO}/blob/{SHOTCRAFT_COMMIT}/LICENSE"
)
SHOTCRAFT_MEDIA_ZIP_URL = (
    f"https://github.com/{SHOTCRAFT_REPO}/releases/download/gallery-media/gallery-media.zip"
)

# jxd-vibemotion-library (江小道动效素材库) snapshot. The repository's own
# license is non-commercial; each third-party family keeps its own license.
JXD_DIR = UPSTREAM_DIR / "jxd"
JXD_POSTER_DIR = JXD_DIR / "posters"
JXD_FONT_DIR = JXD_DIR / "fonts"
JXD_SOUND_DIR = JXD_DIR / "sounds"
JXD_SOURCE_DIR = JXD_DIR / "sources"
JXD_LICENSE_DIR = JXD_DIR / "licenses"
JXD_ATLAS_DIR = JXD_DIR / "atlas"
JXD_ATLAS_ENTRY_DIR = JXD_ATLAS_DIR / "entries"
JXD_ATLAS_IMAGE_DIR = JXD_ATLAS_DIR / "images"
JXD_REPO = "Jiangdaolai/jxd-vibemotion-library"
JXD_COMMIT = "70f48f9f8450033a62f0a51d725248e14d52a85f"
JXD_VERSION = "1.2.0"
JXD_REPO_URL = f"https://github.com/{JXD_REPO}"
JXD_LICENSE_URL = f"{JXD_REPO_URL}/blob/{JXD_COMMIT}/LICENSE"
JXD_THIRD_PARTY_URL = f"{JXD_REPO_URL}/blob/{JXD_COMMIT}/THIRD_PARTY.md"
ATLAS_BASE_URL = "https://atlas.letz.ai"
ATLAS_REPO_URL = f"{JXD_REPO_URL}/blob/{JXD_COMMIT}/data/atlas-credits.md"

ALL_DIRS = [
    DATA_DIR,
    UPSTREAM_DIR,
    REMOCN_DIR,
    REMOCN_THUMB_DIR,
    SHOTCRAFT_DIR,
    SHOTCRAFT_MEDIA_DIR,
    SHOTCRAFT_POSTER_DIR,
    SHOTCRAFT_SOURCE_DIR,
    JXD_DIR,
    JXD_POSTER_DIR,
    JXD_FONT_DIR,
    JXD_SOUND_DIR,
    JXD_SOURCE_DIR,
    JXD_LICENSE_DIR,
    JXD_ATLAS_DIR,
    JXD_ATLAS_ENTRY_DIR,
    JXD_ATLAS_IMAGE_DIR,
    LIBRARY_DIR,
    COLLECTED_ORIGINAL_DIR,
    COLLECTED_PROXY_DIR,
    COLLECTED_COVER_DIR,
    COLLECTED_FRAME_DIR,
    WORKS_ORIGINAL_DIR,
    WORKS_PROXY_DIR,
    WORKS_COVER_DIR,
    STUDIO_OUTPUT_DIR,
    STUDIO_COVER_DIR,
    STUDIO_TMP_DIR,
    BGM_AUDIO_DIR,
    BGM_TMP_DIR,
    MODEL_DIR,
    TMP_DIR,
    CONFIG_DIR,
    RENDERER_PUBLIC_DIR,
]


def ensure_dirs() -> None:
    for directory in ALL_DIRS:
        if not directory.is_dir():
            directory.mkdir(parents=True, exist_ok=True)
