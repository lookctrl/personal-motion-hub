from __future__ import annotations

from typing import Any

from ..db import db, json_dumps, now_iso


def log_activity(
    kind: str,
    action: str,
    *,
    actor: str = "user",
    target_id: str | None = None,
    message: str = "",
    meta: dict[str, Any] | None = None,
) -> None:
    with db() as conn:
        conn.execute(
            """
            INSERT INTO activity_log(kind, action, actor, target_id, message, meta_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                kind,
                action,
                actor,
                str(target_id) if target_id is not None else None,
                message[:500],
                json_dumps(meta or {}),
                now_iso(),
            ),
        )
