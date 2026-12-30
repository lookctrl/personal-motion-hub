from __future__ import annotations

import os
import shutil
from typing import Any

from ..config import DATA_DIR, DB_PATH, ROOT
from ..providers.config_store import music_generation_config, save_music_generation_config
from . import hyperframes_worker, workspace_agent
from . import workspace as workspace_service


def platform_settings() -> dict[str, Any]:
    return {
        "musicGeneration": music_generation_config(public=True),
        "workspace": {
            **workspace_service.workspace_settings(),
            "sidecar": hyperframes_worker.sidecar_status(),
            "skill": workspace_service.skill_install_status(),
            "agent": workspace_agent.session_status(),
        },
        "downloader": {
            "configured": True,
            "path": "/api/settings/downloader",
        },
        "system": {
            "root": str(ROOT),
            "dataDir": str(DATA_DIR),
            "database": str(DB_PATH),
            "ffmpeg": bool(shutil.which("ffmpeg") and shutil.which("ffprobe")),
            "python": os.environ.get("PYTHON_VERSION") or "3.12",
        },
    }


def update_music_generation(payload: dict[str, Any]) -> dict[str, Any]:
    return save_music_generation_config(payload)
