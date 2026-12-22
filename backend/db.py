from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator

from .config import DB_PATH, ensure_dirs


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def json_dumps(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def json_loads(value: str | None, default: Any = None) -> Any:
    if not value:
        return default
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return default


def connect() -> sqlite3.Connection:
    ensure_dirs()
    conn = sqlite3.connect(DB_PATH, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA busy_timeout=30000")
    return conn


@contextmanager
def db() -> Iterator[sqlite3.Connection]:
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


SCHEMA = """
CREATE TABLE IF NOT EXISTS motions (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    upstream_id TEXT NOT NULL,
    variant_key TEXT,
    title TEXT NOT NULL,
    summary TEXT DEFAULT '',
    looks_like TEXT DEFAULT '',
    use_for TEXT DEFAULT '',
    avoid_for TEXT DEFAULT '',
    intention TEXT DEFAULT '',
    energy TEXT DEFAULT '',
    category TEXT DEFAULT '',
    category_label TEXT DEFAULT '',
    tags_json TEXT DEFAULT '[]',
    vibe TEXT DEFAULT '',
    tier TEXT DEFAULT '',
    duration_text TEXT DEFAULT '',
    duration_frames REAL,
    fps REAL,
    duration_seconds REAL,
    dependencies_json TEXT DEFAULT '[]',
    docs_url TEXT,
    source_url TEXT,
    code_urls_json TEXT DEFAULT '[]',
    preview_url TEXT,
    poster_url TEXT,
    remote_preview_url TEXT,
    preview_kind TEXT DEFAULT 'image',
    license TEXT DEFAULT '',
    license_url TEXT DEFAULT '',
    attribution TEXT DEFAULT '',
    upstream_revision TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'candidate',
    adopted_at TEXT,
    local_dir TEXT,
    adopted_manifest_json TEXT,
    prompt TEXT DEFAULT '',
    instructions TEXT DEFAULT '',
    params_json TEXT DEFAULT '{}',
    files_json TEXT DEFAULT '[]',
    width INTEGER,
    height INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_motions_source ON motions(source);
CREATE INDEX IF NOT EXISTS idx_motions_status ON motions(status);
CREATE INDEX IF NOT EXISTS idx_motions_category ON motions(category);

CREATE TABLE IF NOT EXISTS motion_embeddings (
    motion_id TEXT PRIMARY KEY REFERENCES motions(id) ON DELETE CASCADE,
    model TEXT NOT NULL,
    dim INTEGER NOT NULL,
    vector BLOB NOT NULL,
    doc_hash TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS motions_fts USING fts5(
    id UNINDEXED,
    title,
    summary,
    looks_like,
    use_for,
    avoid_for,
    intention,
    category_label,
    tags,
    tokenize='trigram'
);

CREATE TABLE IF NOT EXISTS collected_videos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dedupe_key TEXT NOT NULL UNIQUE,
    platform TEXT NOT NULL DEFAULT 'douyin',
    platform_label TEXT DEFAULT '',
    video_id TEXT DEFAULT '',
    source_url TEXT NOT NULL,
    canonical_url TEXT DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    author TEXT DEFAULT '',
    description TEXT DEFAULT '',
    duration REAL,
    width INTEGER,
    height INTEGER,
    fps REAL,
    filesize INTEGER,
    local_path TEXT,
    proxy_path TEXT,
    cover_path TEXT,
    tags_json TEXT DEFAULT '[]',
    notes TEXT DEFAULT '',
    raw_meta_json TEXT DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS video_frames (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    video_id INTEGER NOT NULL REFERENCES collected_videos(id) ON DELETE CASCADE,
    timestamp_ms INTEGER NOT NULL,
    image_path TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS download_jobs (
    id TEXT PRIMARY KEY,
    input_url TEXT NOT NULL,
    platform TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'queued',
    stage TEXT DEFAULT '',
    progress REAL DEFAULT 0,
    message TEXT DEFAULT '',
    video_pk INTEGER,
    result_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS works (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    tags_json TEXT DEFAULT '[]',
    project TEXT DEFAULT '',
    tools_json TEXT DEFAULT '[]',
    models_json TEXT DEFAULT '[]',
    script TEXT DEFAULT '',
    prompt TEXT DEFAULT '',
    project_path TEXT DEFAULT '',
    local_path TEXT NOT NULL,
    proxy_path TEXT,
    cover_path TEXT,
    duration REAL,
    width INTEGER,
    height INTEGER,
    fps REAL,
    aspect_ratio TEXT DEFAULT '',
    filesize INTEGER,
    sha256 TEXT DEFAULT '',
    published_by TEXT NOT NULL DEFAULT 'manual',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_motions (
    work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    motion_id TEXT NOT NULL,
    motion_title TEXT DEFAULT '',
    motion_version TEXT DEFAULT '',
    PRIMARY KEY (work_id, motion_id)
);

CREATE TABLE IF NOT EXISTS activity_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    action TEXT NOT NULL,
    actor TEXT NOT NULL DEFAULT 'user',
    target_id TEXT,
    message TEXT DEFAULT '',
    meta_json TEXT DEFAULT '{}',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- Visual styles: Atlas reference effects, palettes, themes and studio styles
-- imported from jxd-vibemotion-library.
CREATE TABLE IF NOT EXISTS styles (
    id TEXT PRIMARY KEY,
    origin TEXT NOT NULL DEFAULT '',
    group_key TEXT NOT NULL DEFAULT 'atlas',
    category TEXT NOT NULL DEFAULT '',
    category_label TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    title_zh TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    prompt TEXT NOT NULL DEFAULT '',
    body_json TEXT NOT NULL DEFAULT '[]',
    detail_json TEXT NOT NULL DEFAULT '{}',
    palette_json TEXT NOT NULL DEFAULT '{}',
    tokens_json TEXT NOT NULL DEFAULT '{}',
    source_text TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    poster_url TEXT,
    source_url TEXT,
    license TEXT NOT NULL DEFAULT '',
    license_url TEXT NOT NULL DEFAULT '',
    attribution TEXT NOT NULL DEFAULT '',
    upstream_revision TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_styles_group ON styles(group_key);
CREATE INDEX IF NOT EXISTS idx_styles_category ON styles(category);

CREATE TABLE IF NOT EXISTS style_embeddings (
    style_id TEXT PRIMARY KEY REFERENCES styles(id) ON DELETE CASCADE,
    model TEXT NOT NULL,
    dim INTEGER NOT NULL,
    vector BLOB NOT NULL,
    doc_hash TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fonts (
    id TEXT PRIMARY KEY,
    origin TEXT NOT NULL DEFAULT '',
    family TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    description_zh TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    version TEXT NOT NULL DEFAULT '',
    dependencies_json TEXT NOT NULL DEFAULT '{}',
    call_json TEXT NOT NULL DEFAULT '{}',
    media_url TEXT,
    source_text TEXT NOT NULL DEFAULT '',
    source_url TEXT,
    license TEXT NOT NULL DEFAULT '',
    license_url TEXT NOT NULL DEFAULT '',
    attribution TEXT NOT NULL DEFAULT '',
    upstream_revision TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sounds (
    id TEXT PRIMARY KEY,
    origin TEXT NOT NULL DEFAULT '',
    local INTEGER NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT '',
    category_label TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    title_zh TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    duration_seconds REAL,
    license TEXT NOT NULL DEFAULT '',
    license_url TEXT NOT NULL DEFAULT '',
    page_url TEXT NOT NULL DEFAULT '',
    preview_url TEXT NOT NULL DEFAULT '',
    author TEXT NOT NULL DEFAULT '',
    credit TEXT NOT NULL DEFAULT '',
    file_url TEXT NOT NULL DEFAULT '',
    sha256 TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sounds_local ON sounds(local);
CREATE INDEX IF NOT EXISTS idx_sounds_category ON sounds(category);
"""

MOTION_EXTRA_COLUMNS: dict[str, str] = {
    "prompt": "TEXT DEFAULT ''",
    "instructions": "TEXT DEFAULT ''",
    "params_json": "TEXT DEFAULT '{}'",
    "files_json": "TEXT DEFAULT '[]'",
    "width": "INTEGER",
    "height": "INTEGER",
}


def _migrate(conn: sqlite3.Connection) -> None:
    """Additive migrations for databases created before a column existed."""
    existing = {row["name"] for row in conn.execute("PRAGMA table_info(motions)").fetchall()}
    for column, ddl in MOTION_EXTRA_COLUMNS.items():
        if column not in existing:
            conn.execute(f"ALTER TABLE motions ADD COLUMN {column} {ddl}")


def init_db() -> None:
    ensure_dirs()
    conn = connect()
    try:
        conn.executescript(SCHEMA)
        _migrate(conn)
        conn.commit()
    finally:
        conn.close()


def row_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    return dict(row) if row is not None else None


def get_setting(conn: sqlite3.Connection, key: str, default: Any = None) -> Any:
    row = conn.execute("SELECT value_json FROM settings WHERE key=?", (key,)).fetchone()
    return json_loads(row["value_json"], default) if row else default


def set_setting(conn: sqlite3.Connection, key: str, value: Any) -> None:
    conn.execute(
        """
        INSERT INTO settings(key, value_json, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_at=excluded.updated_at
        """,
        (key, json_dumps(value), now_iso()),
    )
