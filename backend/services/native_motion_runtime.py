from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from ..config import RENDERER_DIR
from .motion_selection import (
    builtin_native_motion_export,
    inspect_native_component,
)
from .motions import get_motion


NATIVE_ASSET_ROOT = RENDERER_DIR / "src" / "pmh-runtime" / "assets"
NATIVE_ENTRY_ROOT = RENDERER_DIR / "src" / "pmh-runtime" / "entries"


def runtime_key(motion_id: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]+", "_", motion_id).strip("_")[:120]


def stage_native_motion(motion_id: str) -> dict[str, str] | None:
    item = get_motion(motion_id, include_adoption=True)
    if not item:
        raise KeyError(motion_id)
    builtin_export = builtin_native_motion_export(motion_id)
    if builtin_export:
        return {
            "id": motion_id,
            "key": runtime_key(motion_id),
            "entry": f"builtin:{motion_id}",
            "exportName": builtin_export,
            "builtin": True,
        }
    adoption = item.get("adoption") or {}
    native = inspect_native_component(item, adoption)
    if not native:
        return None
    local_dir = Path(native["localDir"])
    key = runtime_key(motion_id)
    destination = NATIVE_ASSET_ROOT / key
    if destination.exists():
        for path in sorted(destination.rglob("*"), reverse=True):
            if path.is_file() or path.is_symlink():
                path.unlink(missing_ok=True)
            elif path.is_dir():
                path.rmdir()
    destination.mkdir(parents=True, exist_ok=True)
    for relative in native.get("files") or []:
        source = local_dir / str(relative)
        if not source.is_file():
            continue
        target = destination / str(relative)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(source.read_bytes())
    entry = native["entry"]
    if not (destination / entry).is_file():
        raise RuntimeError(f"原生动效入口未复制成功：{entry}")
    return {
        "id": motion_id,
        "key": key,
        "entry": entry,
        "exportName": native["exportName"],
        "builtin": False,
    }


def stage_plan_native_motions(plan: dict[str, Any]) -> dict[str, dict[str, str]]:
    staged: dict[str, dict[str, str]] = {}
    for scene in plan.get("scenes") or []:
        motion_id = scene.get("nativeMotionId")
        if not motion_id or motion_id in staged:
            continue
        result = stage_native_motion(str(motion_id))
        if result is None:
            raise RuntimeError(f"动效 {motion_id} 的原生组件不可用")
        if not result.get("builtin"):
            staged[str(motion_id)] = result
    return staged


def write_native_entry(
    job_id: str,
    staged: dict[str, dict[str, str]],
) -> Path:
    if not staged:
        raise ValueError("没有可用的原生动效")
    NATIVE_ENTRY_ROOT.mkdir(parents=True, exist_ok=True)
    safe_job = re.sub(r"[^A-Za-z0-9_-]+", "_", job_id)[:80]
    entry_path = NATIVE_ENTRY_ROOT / f"{safe_job}.tsx"
    imports: list[str] = []
    registry_rows: list[str] = []
    for index, item in enumerate(staged.values()):
        import_path = (
            f"../assets/{item['key']}/{Path(item['entry']).with_suffix('').as_posix()}"
        )
        if item["exportName"] == "default":
            imports.append(
                f'import motionComponent{index} from "{import_path}";'
            )
        else:
            imports.append(
                f'import {{ {item["exportName"]} as motionComponent{index} }} '
                f'from "{import_path}";'
            )
        registry_rows.append(
            f'  "{item["key"]}": {{ Component: motionComponent{index}, '
            f'exportName: "{item["exportName"]}" }},'
        )
    source = "\n".join(
        [
            'import React from "react";',
            'import { Composition, registerRoot } from "remotion";',
            'import { MotionStudio } from "../../MotionStudio";',
            'import { defaultProps } from "../../Root";',
            'import type { MotionStudioProps } from "../../types";',
            *imports,
            "",
            "const nativeRegistry = {",
            *registry_rows,
            "};",
            "",
            "function NativeComposition(props: MotionStudioProps) {",
            "  return (",
            "    <MotionStudio {...props} nativeRegistry={nativeRegistry} />",
            "  );",
            "}",
            "",
            "export function GeneratedNativeRoot() {",
            "  return (",
            "    <Composition",
            '      id="MotionStudio"',
            "      component={NativeComposition}",
            "      defaultProps={defaultProps}",
            "      width={defaultProps.plan.width}",
            "      height={defaultProps.plan.height}",
            "      fps={defaultProps.plan.fps}",
            "      durationInFrames={defaultProps.plan.durationSeconds * defaultProps.plan.fps}",
            "      calculateMetadata={({ props }) => ({",
            "        durationInFrames: Math.max(1, Math.round(props.plan.durationSeconds * props.plan.fps)),",
            "        width: props.plan.width,",
            "        height: props.plan.height,",
            "        fps: props.plan.fps,",
            "      })}",
            "    />",
            "  );",
            "}",
            "",
            "registerRoot(GeneratedNativeRoot);",
            "",
        ]
    )
    entry_path.write_text(source, encoding="utf-8")
    return entry_path
