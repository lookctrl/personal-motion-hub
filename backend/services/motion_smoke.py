from __future__ import annotations

import json
import shutil
import subprocess
import tempfile
import uuid
from pathlib import Path
from typing import Any

from ..config import RENDERER_DIR
from ..db import db, now_iso
from .media import probe_video
from .motion_selection import runtime_category
from .motions import get_motion
from .native_motion_runtime import stage_native_motion, write_native_entry


def _scene_kind(category: str) -> str:
    if category in {"data", "chart", "counter"}:
        return "data"
    if category in {"info", "cards", "social"}:
        return "feature"
    if category in {"outro", "logo"}:
        return "outro"
    if category in {"camera", "transition", "transitions"}:
        return "feature"
    return "statement"


def _smoke_plan(
    item: dict[str, Any],
    native: dict[str, str] | None,
) -> dict[str, Any]:
    category = runtime_category(item.get("category"))
    return {
        "schema": "pmh.motion-smoke.v1",
        "title": f"{item['title']} smoke",
        "width": 640,
        "height": 360,
        "fps": 24,
        "durationSeconds": 2,
        "palette": {
            "bg": "#12151a",
            "bg2": "#080a0d",
            "ink": "#f6f7f8",
            "muted": "#9aa1ad",
            "accent": "#ff7b52",
            "accent2": "#62d6a6",
            "panel": "#222832",
        },
        "font": None,
        "sound": None,
        "bgm": None,
        "scenes": [
            {
                "id": "smoke-scene",
                "kind": _scene_kind(category),
                "startMs": 0,
                "durationMs": 2000,
                "eyebrow": "SMOKE",
                "headline": item["title"],
                "body": (item.get("summary") or "SceneGraph recipe runtime")[:120],
                "motionId": item["id"],
                "motionTitle": item["title"],
                "motionCategory": category,
                "motionRuntimeStatus": "runnable",
                "nativeMotionId": item["id"] if native else None,
                "nativeMotionKey": native.get("key", "") if native else "",
                "nativeMotionEntry": native.get("entry", "") if native else "",
                "nativeMotionExport": native.get("exportName", "") if native else "",
            }
        ],
    }


def run_motion_smoke_render(motion_id: str) -> dict[str, Any]:
    item = get_motion(motion_id, include_adoption=True)
    if not item:
        raise KeyError(motion_id)
    category = runtime_category(item.get("category"))
    if not category:
        raise ValueError("素材缺少可适配的动效分类")
    node = Path("/opt/homebrew/bin/node")
    if not node.is_file():
        discovered = shutil.which("node")
        if not discovered:
            raise RuntimeError("未找到 Node.js")
        node = Path(discovered)
    cli = RENDERER_DIR / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"
    if not cli.is_file():
        raise RuntimeError("Remotion 依赖尚未安装")
    native = stage_native_motion(motion_id)
    native_entry = (
        write_native_entry(
            f"smoke-{uuid.uuid4().hex[:10]}",
            {motion_id: native},
        )
        if native and not native.get("builtin")
        else None
    )
    with tempfile.TemporaryDirectory(prefix="pmh-motion-smoke-") as temp_dir:
        root = Path(temp_dir)
        props_path = root / "props.json"
        output_path = root / "smoke.mp4"
        props_path.write_text(
            json.dumps({"plan": _smoke_plan(item, native)}, ensure_ascii=False),
            encoding="utf-8",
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
            "--crf=24",
            "--overwrite",
            "--concurrency=1",
            "--log=error",
        ]
        chrome = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
        if chrome.is_file():
            command.extend(["--browser-executable", str(chrome)])
        result = subprocess.run(
            command,
            cwd=str(RENDERER_DIR),
            capture_output=True,
            text=True,
            timeout=180,
            check=False,
        )
        if result.returncode != 0 or not output_path.is_file():
            detail = (result.stderr or result.stdout or "Remotion 冒烟渲染失败")[-1200:]
            raise RuntimeError(detail)
        probe = probe_video(output_path)
        smoke = {
            "durationSeconds": probe.get("duration"),
            "width": probe.get("width"),
            "height": probe.get("height"),
            "fps": probe.get("fps"),
            "filesize": output_path.stat().st_size,
        }
    if native_entry:
        native_entry.unlink(missing_ok=True)
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            UPDATE motions
            SET runtime_status='runnable',
                runtime_mode=?, runtime_entry=?, runtime_export=?,
                runtime_note=?,
                smoke_rendered_at=?, runtime_audited_at=?, updated_at=?
            WHERE id=?
            """,
            (
                "native" if native else "recipe",
                native.get("entry", "") if native else "",
                native.get("exportName", "") if native else "",
                (
                    "候选素材的原生 Remotion 组件冒烟渲染已通过，等待用户最终确认后转正"
                    if native
                    else "候选素材的 SceneGraph recipe 冒烟渲染已通过，等待用户最终确认后转正"
                ),
                stamp,
                stamp,
                stamp,
                motion_id,
            ),
        )
    updated = get_motion(motion_id, include_adoption=True)
    assert updated is not None
    return {"motion": updated, "smoke": smoke}
