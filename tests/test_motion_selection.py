import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import app
from backend.config import DB_PATH
from backend.db import db
from backend.services.motion_selection import (
    QUALITY_THRESHOLD,
    assess_motion_runtime,
    inspect_native_component,
    relevance_score,
    select_motion_for_scene,
)
from backend.services import motion_smoke
from backend.services.motions import adopt_motion, get_motion
from backend.services.native_motion_runtime import (
    stage_native_motion,
    write_native_entry,
)
from backend.services.studio import build_plan


def _motion(
    motion_id,
    *,
    status,
    category,
    semantic,
    runtime="runnable",
):
    return {
        "id": motion_id,
        "title": motion_id,
        "status": status,
        "category": category,
        "runtimeStatus": runtime,
        "semanticScore": semantic,
        "lexicalScore": 0,
        "durationSeconds": 2,
        "license": "MIT",
    }


def test_formal_library_wins_only_above_quality_threshold():
    formal = _motion(
        "formal",
        status="adopted",
        category="typography",
        semantic=0.94,
    )
    candidate = _motion(
        "candidate",
        status="candidate",
        category="typography",
        semantic=0.95,
        runtime="reference_only",
    )
    selected = select_motion_for_scene(
        search_items=[candidate, formal],
        role="open",
        target_duration=4,
    )
    assert selected["formal"]["id"] == "formal"
    assert selected["formal"]["score"] >= QUALITY_THRESHOLD
    assert selected["candidate"] is None

    irrelevant_formal = _motion(
        "irrelevant-formal",
        status="adopted",
        category="typography",
        semantic=0.77,
    )
    fallback = select_motion_for_scene(
        search_items=[irrelevant_formal, candidate],
        role="open",
        target_duration=4,
    )
    assert fallback["formal"] is None
    assert fallback["candidate"]["id"] == "candidate"
    assert fallback["candidate"]["runtimeStatus"] == "reference_only"


def test_requested_motion_cannot_bypass_quality_threshold():
    low_quality = _motion(
        "requested-low-quality",
        status="adopted",
        category="typography",
        semantic=0.76,
    )
    selected = select_motion_for_scene(
        search_items=[low_quality],
        role="open",
        target_duration=4,
        requested_motion_ids=["requested-low-quality"],
    )
    assert selected["formal"] is None
    assert selected["candidate"] is None


def test_runtime_audit_distinguishes_renderable_and_reference_motion():
    adopted = _motion(
        "adopted",
        status="adopted",
        category="typography",
        semantic=0.9,
    )
    assert assess_motion_runtime(
        adopted,
        {"files": ["source/title.tsx"]},
    )["status"] == "runnable"

    candidate = _motion(
        "candidate",
        status="candidate",
        category="typography",
        semantic=0.9,
        runtime="reference_only",
    )
    assert assess_motion_runtime(candidate, {})["status"] == "reference_only"

    unsupported = _motion(
        "unsupported",
        status="adopted",
        category="unknown-runtime",
        semantic=0.9,
    )
    assert assess_motion_runtime(
        unsupported,
        {"files": ["source/unknown.tsx"]},
    )["status"] == "incompatible"


def test_studio_plan_uses_only_qualified_runnable_motion():
    if not DB_PATH.is_file():
        return
    _, plan = build_plan(
        {
            "prompt": "做一条 15 秒发布会动效，开场大字冲击，镜头推近，数据增长，品牌收尾。",
            "recipeKey": "launch",
            "durationSeconds": 15,
            "soundEnabled": False,
        }
    )
    assert all(
        item["status"] == "adopted"
        and item["runtimeStatus"] == "runnable"
        and item["qualityScore"] >= QUALITY_THRESHOLD
        for item in plan["motions"]
    )
    assert all(
        item["runtimeStatus"] == "reference_only"
        for item in plan["referenceMotions"]
    )
    referenced_formal_ids = {
        scene["motionId"] for scene in plan["scenes"] if scene.get("motionId")
    }
    assert referenced_formal_ids <= {item["id"] for item in plan["motions"]}


def test_motion_facets_expose_runtime_states():
    with TestClient(app) as client:
        response = client.get("/api/motions/facets")
        assert response.status_code == 200
        runtime = response.json()["runtime"]
        assert runtime.get("runnable", 0) > 0
        assert runtime.get("reference_only", 0) > 0


def test_candidate_smoke_render_marks_recipe_runtime(monkeypatch):
    if not DB_PATH.is_file():
        return
    with db() as conn:
        row = conn.execute(
            """
            SELECT id FROM motions
            WHERE status='candidate' AND smoke_rendered_at IS NULL
              AND category IN ('typography', 'effects', 'camera', 'data')
            ORDER BY id LIMIT 1
            """
        ).fetchone()
    if not row:
        return
    motion_id = row["id"]

    def fake_run(command, **_kwargs):
        output = Path(command[5])
        output.write_bytes(b"smoke-video")
        return subprocess.CompletedProcess(command, 0, "", "")

    monkeypatch.setattr(motion_smoke.subprocess, "run", fake_run)
    monkeypatch.setattr(
        motion_smoke,
        "probe_video",
        lambda _path: {
            "duration": 2,
            "width": 640,
            "height": 360,
            "fps": 24,
            "filesize": 11,
        },
    )
    try:
        result = motion_smoke.run_motion_smoke_render(motion_id)
        assert result["motion"]["runtimeStatus"] == "runnable"
        assert result["motion"]["smokeRenderedAt"]
        assert result["smoke"]["width"] == 640
    finally:
        with db() as conn:
            conn.execute(
                """
                UPDATE motions
                SET runtime_status='reference_only',
                    runtime_mode='recipe',
                    runtime_entry='',
                    runtime_export='',
                    runtime_note='候选素材只用于理解动作与节奏，未经过正式适配和冒烟渲染',
                    smoke_rendered_at=NULL,
                    runtime_audited_at=?
                WHERE id=?
                """,
                (motion_smoke.now_iso(), motion_id),
            )


def test_unsmoked_candidate_cannot_be_adopted():
    if not DB_PATH.is_file():
        return
    with db() as conn:
        row = conn.execute(
            """
            SELECT id FROM motions
            WHERE status='candidate' AND smoke_rendered_at IS NULL
            ORDER BY id LIMIT 1
            """
        ).fetchone()
    if not row:
        return
    with pytest.raises(ValueError, match="冒烟渲染"):
        adopt_motion(row["id"])


def test_self_contained_native_remotion_component_is_staged():
    if not DB_PATH.is_file():
        return
    item = get_motion("effects:stat-slam", include_adoption=True)
    if not item or not item.get("adoption"):
        return
    native = inspect_native_component(item, item["adoption"])
    assert native is not None
    assert native["exportName"] == "StatSlam"
    staged = stage_native_motion("effects:stat-slam")
    assert staged is not None
    assert staged["entry"].endswith("StatSlam.tsx")
    assert staged["key"] == "effects_stat-slam"
    entry = write_native_entry("native-import-test", {"effects:stat-slam": staged})
    try:
        source = entry.read_text(encoding="utf-8")
        assert (
            'import { StatSlam as motionComponent0 }'
            in source
        )
        assert "motionModule0" not in source
        assert '"effects_stat-slam": {' in source
        assert '"effects:stat-slam": {' not in source
        assert "nativeRegistry={nativeRegistry}" in source
        assert "NativeMotionProvider" not in source
    finally:
        entry.unlink(missing_ok=True)

    dependent = get_motion("shotcraft:cursor-flyover", include_adoption=True)
    if dependent and dependent.get("adoption"):
        assert inspect_native_component(dependent, dependent["adoption"]) is None


def test_builtin_native_adapters_cover_high_value_motion_library_entries():
    if not DB_PATH.is_file():
        return
    expected_exports = {
        "remocn:impact-shake": "BuiltinImpactShake",
        "shotcraft:letter-drop-physics": "BuiltinLetterDropPhysics",
        "shotcraft:grain-dissolve": "BuiltinGrainDissolve",
        "shotcraft:misregistration-hit": "BuiltinMisregistrationHit",
        "shots:kinetic-statement": "BuiltinKineticStatement",
        "shots:data-counter": "BuiltinDataCounter",
        "shots:split-comparison": "BuiltinSplitComparison",
        "shots:official-caption-focus": "BuiltinOfficialCaptionFocus",
    }
    for motion_id, export_name in expected_exports.items():
        item = get_motion(motion_id, include_adoption=True)
        if not item:
            continue
        native = inspect_native_component(item, item.get("adoption") or {})
        assert native is not None
        assert native["builtin"] is True
        assert native["exportName"] == export_name
        staged = stage_native_motion(motion_id)
        assert staged is not None
        assert staged["builtin"] is True
        assert staged["entry"] == f"builtin:{motion_id}"

    _, plan = build_plan(
        {
            "prompt": "做一条 8 秒大字冲击发布动效。",
            "durationSeconds": 8,
            "motionIds": list(expected_exports),
            "soundEnabled": False,
        }
    )
    assert all(
        scene["nativeMotionId"] in expected_exports
        for scene in plan["scenes"]
        if scene.get("nativeMotionId")
    )
    assert any(scene.get("nativeMotionId") for scene in plan["scenes"])


def test_relevance_override_replaces_retrieval_scores():
    assert relevance_score({"semanticScore": 1.0, "lexicalScore": 1.0}) == 100.0
    assert relevance_score({"relevanceOverride": 55}) == 55.0
    assert relevance_score({"relevanceOverride": 140}) == 100.0
    assert relevance_score({"relevanceOverride": -10}) == 0.0


def test_explicit_motion_request_is_reported_when_dropped():
    if not DB_PATH.is_file():
        return
    _, plan = build_plan(
        {
            "prompt": "做一条 8 秒显式指定动效测试。",
            "durationSeconds": 8,
            "motionIds": ["does-not-exist"],
            "soundEnabled": False,
        }
    )
    assert any("不存在" in warning for warning in plan["warnings"])
    assert all(item["id"] != "does-not-exist" for item in plan["motions"])
