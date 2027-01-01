from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import datetime, timezone
from typing import Any, Iterator

from .config import DB_PATH, VIBE_PROMPT_VERSION, ensure_dirs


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


_transaction: ContextVar[sqlite3.Connection | None] = ContextVar("pmh_transaction", default=None)


@contextmanager
def db() -> Iterator[sqlite3.Connection]:
    active = _transaction.get()
    if active is not None:
        yield active
        return
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


@contextmanager
def transaction() -> Iterator[sqlite3.Connection]:
    """Share one commit/rollback across synchronous service calls within this context."""
    with db() as conn:
        token = _transaction.set(conn)
        try:
            yield conn
        finally:
            _transaction.reset(token)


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
    runtime_status TEXT NOT NULL DEFAULT 'unverified',
    runtime_mode TEXT NOT NULL DEFAULT 'recipe',
    runtime_entry TEXT DEFAULT '',
    runtime_export TEXT DEFAULT '',
    runtime_note TEXT NOT NULL DEFAULT '',
    runtime_audited_at TEXT,
    smoke_rendered_at TEXT,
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
    analysis_json TEXT DEFAULT '{}',
    analyzed_at TEXT,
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

CREATE TABLE IF NOT EXISTS background_music (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    artist TEXT NOT NULL DEFAULT '',
    origin TEXT NOT NULL DEFAULT 'upload',
    local_path TEXT NOT NULL,
    source_url TEXT NOT NULL DEFAULT '',
    mime_type TEXT NOT NULL DEFAULT '',
    duration_seconds REAL,
    filesize INTEGER NOT NULL DEFAULT 0,
    sha256 TEXT NOT NULL DEFAULT '',
    library_status TEXT NOT NULL DEFAULT 'active',
    tags_json TEXT NOT NULL DEFAULT '[]',
    notes TEXT NOT NULL DEFAULT '',
    analysis_json TEXT NOT NULL DEFAULT '{}',
    analysis_updated_at TEXT,
    analysis_analyzer_version INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_background_music_updated ON background_music(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_background_music_origin ON background_music(origin);

CREATE TABLE IF NOT EXISTS studio_projects (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    prompt TEXT NOT NULL DEFAULT '',
    recipe_key TEXT NOT NULL,
    aspect_ratio TEXT NOT NULL,
    duration_seconds REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'planned',
    style_id TEXT,
    font_id TEXT,
    sound_id TEXT,
    bgm_id TEXT,
    brief_json TEXT NOT NULL DEFAULT '{}',
    plan_json TEXT NOT NULL DEFAULT '{}',
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_studio_projects_updated ON studio_projects(updated_at);

CREATE TABLE IF NOT EXISTS studio_revisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id TEXT NOT NULL REFERENCES studio_projects(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL,
    reason TEXT NOT NULL DEFAULT 'plan',
    brief_json TEXT NOT NULL DEFAULT '{}',
    plan_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    UNIQUE(project_id, revision)
);

CREATE TABLE IF NOT EXISTS studio_outputs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id TEXT NOT NULL REFERENCES studio_projects(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL,
    file_path TEXT NOT NULL,
    cover_path TEXT,
    mime_type TEXT NOT NULL DEFAULT 'video/mp4',
    renderer TEXT NOT NULL DEFAULT 'browser',
    duration_seconds REAL,
    width INTEGER,
    height INTEGER,
    fps REAL,
    filesize INTEGER,
    sha256 TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_studio_outputs_project ON studio_outputs(project_id, id DESC);

CREATE TABLE IF NOT EXISTS studio_render_jobs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES studio_projects(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'queued',
    stage TEXT NOT NULL DEFAULT 'queued',
    progress REAL NOT NULL DEFAULT 0,
    message TEXT NOT NULL DEFAULT '',
    error TEXT,
    output_id INTEGER REFERENCES studio_outputs(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    finished_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_studio_render_project ON studio_render_jobs(project_id, id DESC);

CREATE TABLE IF NOT EXISTS studio_final_reviews (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES studio_projects(id) ON DELETE CASCADE,
    output_id INTEGER NOT NULL REFERENCES studio_outputs(id) ON DELETE CASCADE,
    plan_hash TEXT NOT NULL,
    render_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    confirmed_by_user INTEGER NOT NULL DEFAULT 0,
    work_id INTEGER REFERENCES works(id) ON DELETE SET NULL,
    candidate_ids_json TEXT NOT NULL DEFAULT '[]',
    promotion_status_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    approved_at TEXT,
    UNIQUE(project_id, output_id)
);
CREATE INDEX IF NOT EXISTS idx_studio_final_reviews_project
ON studio_final_reviews(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS studio_conversations (
    id TEXT PRIMARY KEY,
    project_id TEXT REFERENCES studio_projects(id) ON DELETE SET NULL,
    title TEXT NOT NULL DEFAULT '新创作',
    provider_id TEXT NOT NULL,
    model_id TEXT NOT NULL,
    provider_session_id TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    turn_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_studio_conversations_updated ON studio_conversations(updated_at);

CREATE TABLE IF NOT EXISTS studio_provider_sessions (
    conversation_id TEXT NOT NULL REFERENCES studio_conversations(id) ON DELETE CASCADE,
    provider_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (conversation_id, provider_id)
);

CREATE TABLE IF NOT EXISTS studio_turns (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES studio_conversations(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    user_text TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued',
    provider_id TEXT NOT NULL,
    model_id TEXT NOT NULL,
    provider_session_id TEXT,
    assistant_text TEXT NOT NULL DEFAULT '',
    error TEXT,
    usage_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    finished_at TEXT,
    UNIQUE(conversation_id, seq)
);
CREATE INDEX IF NOT EXISTS idx_studio_turns_conversation ON studio_turns(conversation_id, seq DESC);

CREATE TABLE IF NOT EXISTS studio_turn_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    turn_id TEXT NOT NULL REFERENCES studio_turns(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    UNIQUE(turn_id, seq)
);

CREATE TABLE IF NOT EXISTS studio_artifacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT NOT NULL REFERENCES studio_conversations(id) ON DELETE CASCADE,
    turn_id TEXT REFERENCES studio_turns(id) ON DELETE SET NULL,
    kind TEXT NOT NULL,
    revision INTEGER NOT NULL,
    hash TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TEXT NOT NULL,
    UNIQUE(conversation_id, kind, revision)
);
CREATE INDEX IF NOT EXISTS idx_studio_artifacts_conversation ON studio_artifacts(conversation_id, kind, revision DESC);

-- Workspace-based HyperFrames projects (the new motion workbench).
CREATE TABLE IF NOT EXISTS workspace_categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    archived INTEGER NOT NULL DEFAULT 0,
    deleted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    user_text TEXT NOT NULL DEFAULT '',
    reference_mode TEXT NOT NULL DEFAULT 'none',
    category_id TEXT NOT NULL DEFAULT 'general',
    status TEXT NOT NULL DEFAULT 'active',
    current_revision TEXT NOT NULL DEFAULT '',
    thread_id TEXT NOT NULL DEFAULT '',
    permission TEXT NOT NULL DEFAULT 'auto',
    model_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workspaces_updated ON workspaces(updated_at DESC);

CREATE TABLE IF NOT EXISTS workspace_revisions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    parent_id TEXT,
    reason TEXT NOT NULL DEFAULT 'turn',
    turn_id TEXT,
    manifest_path TEXT NOT NULL,
    content_hash TEXT NOT NULL DEFAULT '',
    file_count INTEGER NOT NULL DEFAULT 0,
    total_bytes INTEGER NOT NULL DEFAULT 0,
    incomplete INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workspace_revisions_project ON workspace_revisions(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS workspace_turns (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    user_text TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued',
    permission TEXT NOT NULL DEFAULT 'auto',
    model_id TEXT NOT NULL DEFAULT '',
    base_revision TEXT,
    category_json TEXT,
    result_revision TEXT,
    assistant_text TEXT NOT NULL DEFAULT '',
    error TEXT,
    thread_id TEXT,
    turn_id TEXT,
    events_path TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    finished_at TEXT,
    duration_ms INTEGER,
    UNIQUE(project_id, seq)
);
CREATE INDEX IF NOT EXISTS idx_workspace_turns_project ON workspace_turns(project_id, seq DESC);

CREATE TABLE IF NOT EXISTS workspace_queue (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workspace_queue_project ON workspace_queue(project_id);

CREATE TABLE IF NOT EXISTS workspace_turn_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    turn_id TEXT NOT NULL REFERENCES workspace_turns(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    UNIQUE(turn_id, seq)
);

CREATE TABLE IF NOT EXISTS workspace_approvals (
    id TEXT PRIMARY KEY,
    turn_id TEXT NOT NULL REFERENCES workspace_turns(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL,
    method TEXT NOT NULL,
    request_id TEXT,
    payload_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'pending',
    decision TEXT,
    created_at TEXT NOT NULL,
    resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS workspace_renders (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    revision_id TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'final',
    sidecar_job_id TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'queued',
    stage TEXT NOT NULL DEFAULT 'queued',
    progress REAL NOT NULL DEFAULT 0,
    message TEXT NOT NULL DEFAULT '',
    error TEXT,
    output_path TEXT,
    cover_path TEXT,
    duration_seconds REAL,
    width INTEGER,
    height INTEGER,
    fps REAL,
    filesize INTEGER,
    sha256 TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    finished_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_workspace_renders_project ON workspace_renders(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS workspace_submissions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    revision_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    path TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    error TEXT,
    motion_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_reviews (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    render_id TEXT NOT NULL,
    revision_id TEXT NOT NULL,
    render_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'publishing',
    confirmed_by_user INTEGER NOT NULL DEFAULT 0,
    work_id INTEGER REFERENCES works(id) ON DELETE SET NULL,
    credits_json TEXT NOT NULL DEFAULT '{}',
    promotion_status_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    approved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_workspace_reviews_project ON workspace_reviews(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS workspace_works (
    project_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
    work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    project_id TEXT,
    revision_id TEXT,
    output_path TEXT NOT NULL,
    sha256 TEXT NOT NULL DEFAULT '',
    title TEXT DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_work_versions_work ON work_versions(work_id, created_at DESC);

CREATE TABLE IF NOT EXISTS workspace_artifacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    turn_id TEXT,
    revision_id TEXT,
    kind TEXT NOT NULL,
    path TEXT NOT NULL,
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workspace_artifacts_project ON workspace_artifacts(project_id, id DESC);

CREATE TABLE IF NOT EXISTS workspace_feedback (
    project_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    revision_id TEXT NOT NULL REFERENCES workspace_revisions(id) ON DELETE CASCADE,
    platform TEXT NOT NULL,
    period TEXT NOT NULL,
    metrics_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY(project_id, revision_id, platform, period)
);
"""

MOTION_EXTRA_COLUMNS: dict[str, str] = {
    "prompt": "TEXT DEFAULT ''",
    "instructions": "TEXT DEFAULT ''",
    "params_json": "TEXT DEFAULT '{}'",
    "files_json": "TEXT DEFAULT '[]'",
    "width": "INTEGER",
    "height": "INTEGER",
    "runtime_status": "TEXT NOT NULL DEFAULT 'unverified'",
    "runtime_mode": "TEXT NOT NULL DEFAULT 'recipe'",
    "runtime_entry": "TEXT DEFAULT ''",
    "runtime_export": "TEXT DEFAULT ''",
    "runtime_note": "TEXT NOT NULL DEFAULT ''",
    "runtime_audited_at": "TEXT",
    "smoke_rendered_at": "TEXT",
}


def _migrate(conn: sqlite3.Connection) -> None:
    """Additive migrations for databases created before a column existed."""
    if not any(r["name"] == "category_id" for r in conn.execute("PRAGMA table_info(workspaces)")):
        conn.execute("ALTER TABLE workspaces ADD COLUMN category_id TEXT NOT NULL DEFAULT 'general'")
    turn_columns = {r["name"] for r in conn.execute("PRAGMA table_info(workspace_turns)")}
    if "category_json" not in turn_columns:
        conn.execute("ALTER TABLE workspace_turns ADD COLUMN category_json TEXT")
    if "duration_ms" not in turn_columns:
        conn.execute("ALTER TABLE workspace_turns ADD COLUMN duration_ms INTEGER")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_workspace_category ON workspaces(category_id)")
    existing = {row["name"] for row in conn.execute("PRAGMA table_info(motions)").fetchall()}
    for column, ddl in MOTION_EXTRA_COLUMNS.items():
        if column not in existing:
            conn.execute(f"ALTER TABLE motions ADD COLUMN {column} {ddl}")
    output_columns = {
        row["name"] for row in conn.execute("PRAGMA table_info(studio_outputs)").fetchall()
    }
    if output_columns and "renderer" not in output_columns:
        conn.execute(
            "ALTER TABLE studio_outputs ADD COLUMN renderer TEXT NOT NULL DEFAULT 'browser'"
        )
    if output_columns and "fps" not in output_columns:
        conn.execute("ALTER TABLE studio_outputs ADD COLUMN fps REAL")
    if output_columns:
        conn.execute(
            "UPDATE studio_outputs SET renderer='remotion' WHERE file_path LIKE '%-remotion.mp4'"
        )
    project_columns = {
        row["name"] for row in conn.execute("PRAGMA table_info(studio_projects)").fetchall()
    }
    if project_columns and "bgm_id" not in project_columns:
        conn.execute("ALTER TABLE studio_projects ADD COLUMN bgm_id TEXT")
    collected_columns = {
        row["name"] for row in conn.execute("PRAGMA table_info(collected_videos)").fetchall()
    }
    if collected_columns and "analysis_json" not in collected_columns:
        conn.execute(
            "ALTER TABLE collected_videos ADD COLUMN analysis_json TEXT DEFAULT '{}'"
        )
    if collected_columns and "analyzed_at" not in collected_columns:
        conn.execute(
            "ALTER TABLE collected_videos ADD COLUMN analyzed_at TEXT"
        )
    bgm_columns = {
        row["name"] for row in conn.execute("PRAGMA table_info(background_music)").fetchall()
    }
    if bgm_columns and "library_status" not in bgm_columns:
        conn.execute(
            "ALTER TABLE background_music ADD COLUMN library_status TEXT NOT NULL DEFAULT 'active'"
        )
    if bgm_columns and "analysis_json" not in bgm_columns:
        conn.execute(
            "ALTER TABLE background_music ADD COLUMN analysis_json TEXT NOT NULL DEFAULT '{}'"
        )
    if bgm_columns and "analysis_updated_at" not in bgm_columns:
        conn.execute(
            "ALTER TABLE background_music ADD COLUMN analysis_updated_at TEXT"
        )
    if bgm_columns and "analysis_analyzer_version" not in bgm_columns:
        conn.execute(
            "ALTER TABLE background_music ADD COLUMN analysis_analyzer_version INTEGER NOT NULL DEFAULT 0"
        )


def init_db() -> None:
    ensure_dirs()
    conn = connect()
    try:
        conn.executescript(SCHEMA)
        _migrate(conn)
        conn.execute(
            """INSERT OR IGNORE INTO workspace_categories(id, name, version) VALUES
               ('general', '通用创作', 1), ('vibe-knowledge', 'Vibe 知识大赏', ?)""",
            (VIBE_PROMPT_VERSION,),
        )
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
