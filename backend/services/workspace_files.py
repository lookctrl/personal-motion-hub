"""Read-only access to user-visible files in the live creation workspace."""
from __future__ import annotations

import os
import stat
from pathlib import Path

from . import workspace as ws


def _visible(name: str) -> bool:
    return bool(name) and not name.startswith(".") and name not in {
        "node_modules", "__pycache__", "Thumbs.db",
    } and "\\" not in name and not any(ord(c) < 32 for c in name)


def _root(project_id: str) -> Path:
    if not ws.current_revision(project_id):
        raise KeyError(project_id)
    root = ws.workspace_dir(project_id)
    if root.is_symlink() or not root.is_dir():
        raise KeyError(project_id)
    return root


def list_files(project_id: str) -> list[dict]:
    # Use file metadata only. A turn can be writing files long before its snapshot exists.
    root = _root(project_id)
    items = []
    for folder, dirs, names in os.walk(root):
        directory = Path(folder)
        dirs[:] = sorted(d for d in dirs if _visible(d) and not (directory / d).is_symlink())
        for name in sorted(names):
            if not _visible(name):
                continue
            file = directory / name
            try:
                info = file.lstat()
            except OSError:
                # Files can be renamed or removed while a turn is running.
                continue
            if stat.S_ISREG(info.st_mode):
                items.append({
                    "path": file.relative_to(root).as_posix(), "size": info.st_size,
                    "modified": info.st_mtime_ns // 1_000_000,
                })
    return items


def file_path(project_id: str, path: str) -> Path:
    root = _root(project_id)
    target = root
    for part in path.split("/"):
        if not _visible(part):
            raise KeyError(path)
        target /= part
        if target.is_symlink():
            raise KeyError(path)
    if not target.is_file() or not target.resolve().is_relative_to(root.resolve()):
        raise KeyError(path)
    return target
