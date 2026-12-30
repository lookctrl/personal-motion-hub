from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from ..config import RENDERER_DIR
from ..db import db, json_loads, now_iso
from .motions import get_motion, search_motions


QUALITY_THRESHOLD = 80.0

BUILTIN_NATIVE_MOTION_ADAPTERS: dict[str, str] = {
    "shotcraft:letter-drop-physics": "BuiltinLetterDropPhysics",
    "shotcraft:grain-dissolve": "BuiltinGrainDissolve",
    "shotcraft:misregistration-hit": "BuiltinMisregistrationHit",
    "remocn:impact-shake": "BuiltinImpactShake",
    "shots:kinetic-statement": "BuiltinKineticStatement",
    "shots:data-counter": "BuiltinDataCounter",
    "shots:split-comparison": "BuiltinSplitComparison",
    "shots:official-caption-focus": "BuiltinOfficialCaptionFocus",
}


def is_builtin_native_motion(motion_id: Any) -> bool:
    return str(motion_id or "") in BUILTIN_NATIVE_MOTION_ADAPTERS


def builtin_native_motion_export(motion_id: Any) -> str:
    return BUILTIN_NATIVE_MOTION_ADAPTERS.get(str(motion_id or ""), "")


MOTION_ROLE_CATEGORIES: dict[str, tuple[str, ...]] = {
    "open": ("typography", "intro", "effects", "camera"),
    "statement": ("typography", "effects", "info", "camera"),
    "process": ("info", "chart", "data", "typography"),
    "data": ("chart", "data", "counter", "typography"),
    "feature": ("effects", "typography", "cards", "social"),
    "outro": ("outro", "logo", "typography", "effects"),
}

RUNTIME_CATEGORIES = {
    "typography",
    "intro",
    "effects",
    "camera",
    "transitions",
    "transition",
    "info",
    "chart",
    "data",
    "counter",
    "cards",
    "social",
    "outro",
    "logo",
    "background",
}

RUNTIME_CATEGORY_MAP = {
    "ui": "cards",
    "shaders": "effects",
    "对比展示": "data",
    "字幕动画": "typography",
    "文字动画": "typography",
    "数据展示": "data",
}


def runtime_category(value: Any) -> str:
    category = str(value or "")
    return RUNTIME_CATEGORY_MAP.get(category, category)


def _has_runtime_source(item: dict[str, Any], adoption: dict[str, Any]) -> bool:
    files = adoption.get("files") if isinstance(adoption.get("files"), list) else []
    if files:
        return True
    local_dir = item.get("localDir")
    if not local_dir:
        return False
    root = Path(str(local_dir))
    if not root.is_dir():
        return False
    if any(
        path.is_file()
        for path in (
            root / "manifest.json",
            root / "notes.json",
            root / "preview" / "preview.mp4",
        )
    ):
        return True
    source_dir = root / "source"
    return source_dir.is_dir() and any(path.is_file() for path in source_dir.rglob("*"))


def _resolve_local_import(source: Path, specifier: str) -> Path | None:
    base = (source.parent / specifier).resolve()
    candidates = [
        base,
        base.with_suffix(".tsx"),
        base.with_suffix(".ts"),
        base.with_suffix(".jsx"),
        base.with_suffix(".js"),
        base.with_suffix(".css"),
        base / "index.tsx",
        base / "index.ts",
        base / "index.jsx",
        base / "index.js",
    ]
    return next((candidate for candidate in candidates if candidate.is_file()), None)


def _package_available(specifier: str) -> bool:
    if specifier.startswith(("node:", "data:", "http:", "https:")):
        return True
    if specifier.startswith("@"):
        parts = specifier.split("/")
        package = "/".join(parts[:2])
    else:
        package = specifier.split("/")[0]
    return (RENDERER_DIR / "node_modules" / package).is_dir()


def _export_entries(source: Path) -> list[str]:
    try:
        text = source.read_text(encoding="utf-8")
    except OSError:
        return []
    exports = re.findall(
        r"export\s+(?:const|function|class)\s+([A-Z][A-Za-z0-9_]*)",
        text,
    )
    if re.search(r"export\s+default\s+", text):
        exports.append("default")
    return list(dict.fromkeys(exports))


def _import_specifiers(source: Path) -> list[str]:
    try:
        text = source.read_text(encoding="utf-8")
    except OSError:
        return []
    return re.findall(
        r"""import\s+(?:type\s+)?(?:[^'"]+?\s+from\s+)?['"]([^'"]+)['"]""",
        text,
    )


def _native_dependency_files(source: Path, local_dir: Path) -> list[str]:
    found: set[Path] = set()
    visiting: set[Path] = set()

    def visit(path: Path) -> None:
        resolved = path.resolve()
        if resolved in visiting or not resolved.is_relative_to(local_dir):
            return
        visiting.add(resolved)
        found.add(resolved)
        for specifier in _import_specifiers(path):
            if not specifier.startswith("."):
                continue
            dependency = _resolve_local_import(path, specifier)
            if dependency:
                visit(dependency)

    visit(source)
    return sorted(str(path.relative_to(local_dir)) for path in found)


def inspect_native_component(
    item: dict[str, Any],
    adoption: dict[str, Any],
) -> dict[str, Any] | None:
    builtin_export = builtin_native_motion_export(item.get("id"))
    if builtin_export:
        return {
            "mode": "native",
            "entry": f"builtin:{item['id']}",
            "exportName": builtin_export,
            "localDir": str(item.get("localDir") or ""),
            "files": [],
            "builtin": True,
        }
    local_dir_value = item.get("localDir")
    if not local_dir_value:
        return None
    local_dir = Path(str(local_dir_value)).resolve()
    if not local_dir.is_dir():
        return None
    files = adoption.get("files") if isinstance(adoption.get("files"), list) else []
    tsx_files = [
        (local_dir / relative).resolve()
        for relative in files
        if str(relative).endswith((".tsx", ".jsx"))
        and (local_dir / relative).is_file()
    ]
    title_key = re.sub(
        r"[^a-z0-9]+",
        "",
        f"{item.get('title', '')} {item.get('upstreamId', '')}".lower(),
    )
    matches: list[tuple[int, Path, str]] = []
    for source in tsx_files:
        if not source.is_relative_to(local_dir):
            continue
        imports = _import_specifiers(source)
        native_compatible = True
        for specifier in imports:
            if specifier.startswith("."):
                if _resolve_local_import(source, specifier) is None:
                    native_compatible = False
                    break
            elif not _package_available(specifier):
                native_compatible = False
                break
        if not native_compatible:
            continue
        for export_name in _export_entries(source):
            export_key = export_name.lower()
            score = (
                100
                if export_key != "default" and export_key in title_key
                else 60
                if export_key == "default"
                else sum(
                    1
                    for token in re.findall(r"[a-z0-9]+", export_name.lower())
                    if token in title_key
                )
            )
            matches.append((score, source, export_name))
    if not matches:
        return None
    matches.sort(key=lambda entry: (-entry[0], str(entry[1]), entry[2]))
    _, source, export_name = matches[0]
    return {
        "mode": "native",
        "entry": str(source.relative_to(local_dir)),
        "exportName": export_name,
        "localDir": str(local_dir),
        "files": _native_dependency_files(source, local_dir),
        "builtin": False,
    }


def assess_motion_runtime(
    item: dict[str, Any],
    adoption: dict[str, Any] | None = None,
) -> dict[str, str]:
    if item.get("runtimeMode") == "hyperframes" or (adoption or {}).get("submission"):
        local_dir = item.get("localDir")
        ready = bool(local_dir and (Path(local_dir) / "index.html").is_file())
        return {
            "mode": "hyperframes",
            "status": "runnable" if ready and item.get("status") == "adopted" else "incompatible",
            "entry": "index.html" if ready else "",
            "exportName": "",
            "note": "工作台验收转正的 HyperFrames 动效" if ready else "缺少 HyperFrames 入口文件",
        }
    native = inspect_native_component(item, adoption or {})
    native_verified = (
        bool(native)
        and (
            bool(native.get("builtin"))
            or (
                item.get("runtimeMode") == "native"
                and bool(item.get("smokeRenderedAt"))
            )
        )
    )
    native_metadata = {
        "mode": "native" if native_verified else "native_pending" if native else "recipe",
        "entry": native.get("entry", "") if native else "",
        "exportName": native.get("exportName", "") if native else "",
    }
    if item.get("status") != "adopted":
        category = runtime_category(item.get("category"))
        if (
            item.get("smokeRenderedAt")
            and category in RUNTIME_CATEGORIES
            and native_verified
        ):
            return {
                "status": "runnable",
                **native_metadata,
                "note": "候选素材的原生 Remotion 组件冒烟渲染已通过，等待用户最终确认后转正",
            }
        if native:
            return {
                "status": "reference_only",
                **native_metadata,
                "note": "候选素材有可用的原生 Remotion 入口，等待冒烟渲染和最终确认",
            }
        return {
            "status": "reference_only",
            **native_metadata,
            "note": "候选素材只用于理解动作与节奏，未经过正式适配和冒烟渲染",
        }
    category = runtime_category(item.get("category"))
    if category not in RUNTIME_CATEGORIES:
        return {
            "status": "incompatible",
            **native_metadata,
            "note": f"当前 SceneGraph 渲染器尚不支持分类 {category or 'unknown'}",
        }
    if not _has_runtime_source(item, adoption or {}):
        return {
            "status": "incompatible",
            **native_metadata,
            "note": "正式素材缺少可复现的本地源码或 recipe 文件",
        }
    if native:
        return {
            "status": "runnable",
            **native_metadata,
            "note": (
                "原生 Remotion 组件冒烟渲染已通过"
                if item.get("smokeRenderedAt")
                else "内置原生 Remotion 适配器可用，建议运行冒烟渲染完成最终验证"
                if native.get("builtin")
                else "检测到原生 Remotion 入口，冒烟渲染通过后将优先使用原生组件"
            ),
        }
    return {
        "status": "runnable",
        **native_metadata,
        "note": "已适配首版 SceneGraph recipe runtime，可进入渲染计划",
    }


def audit_motion(motion_id: str) -> dict[str, Any]:
    item = get_motion(motion_id, include_adoption=True)
    if not item:
        raise KeyError(motion_id)
    result = assess_motion_runtime(item, item.get("adoption") or {})
    stamp = now_iso()
    with db() as conn:
        conn.execute(
            """
            UPDATE motions
            SET runtime_status=?, runtime_mode=?, runtime_entry=?, runtime_export=?,
                runtime_note=?, runtime_audited_at=?, updated_at=?
            WHERE id=?
            """,
            (
                result["status"],
                result["mode"],
                result["entry"],
                result["exportName"],
                result["note"],
                stamp,
                stamp,
                motion_id,
            ),
        )
    updated = get_motion(motion_id, include_adoption=True)
    assert updated is not None
    return updated


def refresh_motion_runtime_audit() -> dict[str, int]:
    stamp = now_iso()
    counts = {"runnable": 0, "reference_only": 0, "incompatible": 0}
    with db() as conn:
        adopted_rows = conn.execute(
            "SELECT * FROM motions WHERE status='adopted'"
        ).fetchall()
        conn.execute(
            """
            UPDATE motions
            SET runtime_status='reference_only',
                runtime_note='候选素材只用于理解动作与节奏，未经过正式适配和冒烟渲染',
                runtime_audited_at=?, updated_at=?
            WHERE status='candidate'
              AND smoke_rendered_at IS NULL
              AND (runtime_status<>'reference_only' OR runtime_audited_at IS NULL)
            """,
            (stamp, stamp),
        )
        reference_count = conn.execute(
            """
            SELECT COUNT(*) AS n FROM motions
            WHERE status='candidate' AND smoke_rendered_at IS NULL
            """
        ).fetchone()["n"]
        counts["reference_only"] += int(reference_count)
        smoke_candidates = conn.execute(
            """
            SELECT * FROM motions
            WHERE status='candidate' AND smoke_rendered_at IS NOT NULL
            """
        ).fetchall()
        for row in smoke_candidates:
            data = dict(row)
            result = assess_motion_runtime(
                {
                    "id": data["id"],
                    "status": "candidate",
                    "category": data.get("category") or "",
                    "smokeRenderedAt": data.get("smoke_rendered_at"),
                    "runtimeMode": data.get("runtime_mode") or "recipe",
                    "localDir": data.get("local_dir"),
                    "title": data.get("title") or "",
                    "upstreamId": data.get("upstream_id") or "",
                },
                json_loads(data.get("adopted_manifest_json"), {}) or {},
            )
            conn.execute(
                """
                UPDATE motions
                SET runtime_status=?, runtime_mode=?, runtime_entry=?, runtime_export=?,
                    runtime_note=?, runtime_audited_at=?, updated_at=?
                WHERE id=?
                """,
                (
                    result["status"],
                    result["mode"],
                    result["entry"],
                    result["exportName"],
                    result["note"],
                    stamp,
                    stamp,
                    data["id"],
                ),
            )
            counts[result["status"]] += 1
        for row in adopted_rows:
            data = dict(row)
            item = {
                "id": data["id"],
                "status": "adopted",
                "category": data.get("category") or "",
                "localDir": data.get("local_dir"),
                "title": data.get("title") or "",
                "upstreamId": data.get("upstream_id") or "",
                "runtimeMode": data.get("runtime_mode") or "recipe",
                "smokeRenderedAt": data.get("smoke_rendered_at"),
            }
            adoption = json_loads(data.get("adopted_manifest_json"), {}) or {}
            result = assess_motion_runtime(item, adoption)
            conn.execute(
                """
                UPDATE motions
                SET runtime_status=?, runtime_mode=?, runtime_entry=?, runtime_export=?,
                    runtime_note=?, runtime_audited_at=?, updated_at=?
                WHERE id=?
                """,
                (
                    result["status"],
                    result["mode"],
                    result["entry"],
                    result["exportName"],
                    result["note"],
                    stamp,
                    stamp,
                    data["id"],
                ),
            )
            counts[result["status"]] += 1
    return counts


def relevance_score(item: dict[str, Any]) -> float:
    override = item.get("relevanceOverride")
    if isinstance(override, (int, float)):
        return min(100.0, max(0.0, float(override)))
    semantic = item.get("semanticScore")
    lexical = item.get("lexicalScore")
    semantic_score = 0.0
    if isinstance(semantic, (int, float)):
        semantic_score = min(100.0, max(0.0, (float(semantic) - 0.76) / 0.18 * 100))
    lexical_score = min(100.0, max(0.0, float(lexical or 0) * 9.0))
    return max(semantic_score, lexical_score)


def score_motion(
    item: dict[str, Any],
    *,
    role: str,
    target_duration: float,
) -> dict[str, Any]:
    preferred = MOTION_ROLE_CATEGORIES.get(role, ())
    category = runtime_category(item.get("category"))
    if category in preferred:
        role_score = 100.0
    elif item.get("sceneKind") == role:
        role_score = 90.0
    else:
        role_score = 45.0
    runtime = str(item.get("runtimeStatus") or "unverified")
    runtime_score = {"runnable": 100.0, "reference_only": 45.0}.get(runtime, 0.0)
    runtime_mode = str(item.get("runtimeMode") or "recipe")
    native_score = {
        "native": 100.0,
        "native_pending": 70.0,
        "recipe": 45.0,
    }.get(runtime_mode, 20.0)
    duration = item.get("durationSeconds")
    if not isinstance(duration, (int, float)) or float(duration) <= 0:
        duration_score = 55.0
    elif float(duration) <= max(1.0, target_duration):
        duration_score = 100.0
    elif float(duration) <= target_duration * 1.35:
        duration_score = 72.0
    else:
        duration_score = 35.0
    license_score = 100.0 if item.get("license") else 45.0
    status_score = 100.0 if item.get("status") == "adopted" else 65.0
    dimensions = {
        "relevance": round(relevance_score(item), 2),
        "role": round(role_score, 2),
        "runtime": round(runtime_score, 2),
        "native": round(native_score, 2),
        "duration": round(duration_score, 2),
        "license": round(license_score, 2),
        "status": round(status_score, 2),
    }
    total = (
        dimensions["relevance"] * 0.30
        + dimensions["role"] * 0.22
        + dimensions["runtime"] * 0.15
        + dimensions["native"] * 0.10
        + dimensions["duration"] * 0.09
        + dimensions["license"] * 0.08
        + dimensions["status"] * 0.06
    )
    return {"score": round(total, 2), "dimensions": dimensions}


def select_motion_for_scene(
    *,
    search_items: list[dict[str, Any]],
    role: str,
    target_duration: float,
    requested_motion_ids: list[str] | None = None,
    threshold: float = QUALITY_THRESHOLD,
) -> dict[str, Any]:
    scored: list[dict[str, Any]] = []
    for item in search_items:
        result = score_motion(item, role=role, target_duration=target_duration)
        scored.append({**item, **result, "sceneRole": role})
    requested = set(requested_motion_ids or [])
    explicit_formal = next(
        (
            item
            for item in scored
            if item["id"] in requested
            and item.get("status") == "adopted"
            and item.get("runtimeStatus") == "runnable"
            and item.get("score", 0) >= threshold
        ),
        None,
    )
    if explicit_formal:
        explicit_formal["selectionReason"] = "用户指定正式动效"
        return {
            "formal": explicit_formal,
            "candidate": None,
            "threshold": threshold,
        }
    formal = [
        item
        for item in scored
        if item.get("status") == "adopted"
        and item.get("runtimeStatus") == "runnable"
        and (
            item.get("category") in MOTION_ROLE_CATEGORIES.get(role, ())
            or item.get("score", 0) >= threshold
        )
    ]
    formal.sort(key=lambda item: (-item["score"], item.get("title") or ""))
    if formal and formal[0]["score"] >= threshold:
        formal[0]["selectionReason"] = "正式库通过质量门槛"
        return {
            "formal": formal[0],
            "candidate": None,
            "threshold": threshold,
        }
    candidates = [
        item
        for item in scored
        if item.get("status") == "candidate"
        and (
            item.get("category") in MOTION_ROLE_CATEGORIES.get(role, ())
            or item.get("score", 0) >= threshold
        )
    ]
    candidates.sort(key=lambda item: (-item["score"], item.get("title") or ""))
    candidate = candidates[0] if candidates and candidates[0]["score"] >= threshold else None
    if candidate:
        candidate["selectionReason"] = "正式库未达质量门槛，候选库仅作参考"
    return {
        "formal": None,
        "candidate": candidate,
        "threshold": threshold,
    }


def recommended_motion_context(query: str, limit: int = 16) -> dict[str, Any]:
    result = search_motions(query, status="all", limit=max(40, limit * 3))
    items: list[dict[str, Any]] = []
    for item in result["items"]:
        audited = item
        role = (
            "data"
            if audited.get("category") in {"chart", "data", "counter"}
            else "outro"
            if audited.get("category") == "outro"
            else "open"
            if audited.get("category") == "intro"
            else "statement"
        )
        scored = score_motion(audited, role=role, target_duration=8)
        audited.update(scored)
        items.append(audited)
    formal = [
        item
        for item in items
        if item.get("status") == "adopted" and item["score"] >= QUALITY_THRESHOLD
    ][:limit]
    candidates = [
        item
        for item in items
        if item.get("status") == "candidate" and item["score"] >= QUALITY_THRESHOLD
    ][:limit]
    return {
        "formal": formal,
        "candidates": candidates,
        "threshold": QUALITY_THRESHOLD,
    }
