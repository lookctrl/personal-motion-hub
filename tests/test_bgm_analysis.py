import copy
import json

import pytest
from fastapi import HTTPException

from backend import db as database
from backend.db import db, init_db
from backend.services import background_music, materials, music_analysis


RAW_ANALYSIS = {
    "duration": 12.0,
    "sampleRate": 48000,
    "channels": 2,
    "bpm": {"value": 120.0, "curve": [{"t": 0.0, "bpm": 120.0}, {"t": 6.0, "bpm": 120.0}]},
    "beats": {"times": [0.1, 0.6, 1.1, 1.6, 2.1, 2.6, 3.1, 3.6], "confidence": 0.9},
    "downbeats": {"times": [0.1, 2.1], "meter": 4, "confidence": "low"},
    "sections": {
        "spans": [
            {"start": 0.0, "end": 4.0, "label": "A"},
            {"start": 4.0, "end": 8.0, "label": "B"},
            {"start": 8.0, "end": 12.0, "label": "C"},
        ],
        "snap": {"snapped": 1},
    },
    "onsets": {
        "method": "spectral-flux",
        "events": [
            {"t": 0.1, "strength": 0.9},
            {"t": 0.6, "strength": 0.5},
            {"t": 2.1, "strength": 0.8},
        ],
    },
    "envelope": {
        "startsAt": 0,
        "hopMs": 250,
        "scale": "db",
        "values": [-8.0] * 12 + [-25.0] * 4 + [-8.0] * 24 + [-50.0] * 8,
    },
    "loudness": {
        "lufsIntegrated": -14.2,
        "lufsShortTermMax": -10.0,
        "samplePeakDb": -0.2,
        "truePeakDb": 0.1,
        "clipping": {"count": 3, "firstAt": 1.2},
    },
    "warnings": ["signal only", "signal only"],
    "provenance": {"bpm": "signal"},
}


@pytest.fixture
def bgm_env(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "bgm-analysis.sqlite3")
    monkeypatch.setattr(background_music, "BGM_AUDIO_DIR", tmp_path / "bgm-audio")
    monkeypatch.setattr(background_music, "_probe_audio", lambda path: 12.0)
    init_db()
    return tmp_path


def _create(bgm_env, monkeypatch, raw=None):
    raw = copy.deepcopy(raw or RAW_ANALYSIS)
    monkeypatch.setattr(music_analysis, "_run_hyperframes_audio", lambda path: raw)
    audio = bgm_env / "source.mp3"
    audio.write_bytes(b"fixture audio")
    return background_music.create_background_music(
        audio,
        original_name="source.mp3",
        title="Test signal",
        artist="Fixture",
        tags=["vibe知识大赏"],
    )


def test_bgm_analysis_saves_summary_and_overwrites(bgm_env, monkeypatch):
    item = _create(bgm_env, monkeypatch)
    assert item["analysisStatus"] == "missing"
    assert item["analysisSummary"] is None

    analyzed = background_music.analyze_background_music(item["id"])
    assert analyzed["analysisStatus"] == "ready"
    summary = analyzed["analysisSummary"]
    assert summary["bpm"] == 120.0
    assert summary["meter"] == 4
    assert summary["beatCount"] == 8
    assert summary["downbeatCount"] == 2
    assert summary["sectionCount"] == 3
    assert summary["breakCount"] == 1
    assert summary["breaks"] == [{"start": 3.0, "end": 4.0, "minDb": -25.0}]
    assert summary["clipping"]["detected"] is True
    assert summary["clipping"]["count"] == 3
    assert analyzed["analysis"]["kind"] == "signal"
    assert analyzed["analysis"]["accents"][0]["strength"] == 0.9
    assert analyzed["analysis"]["warnings"] == ["signal only"]

    listed = background_music.list_background_music(query="Test signal")["items"][0]
    assert listed["analysisSummary"]["bpm"] == 120.0
    assert "analysis" not in listed

    changed = copy.deepcopy(RAW_ANALYSIS)
    changed["bpm"]["value"] = 124.0
    changed["beats"]["times"] = [0.1, 0.7, 1.3, 1.9]
    monkeypatch.setattr(music_analysis, "_run_hyperframes_audio", lambda path: changed)
    replaced = background_music.analyze_background_music(item["id"])
    assert replaced["analysisSummary"]["bpm"] == 124.0
    assert replaced["analysisSummary"]["beatCount"] == 4
    with db() as conn:
        row = conn.execute(
            "SELECT analysis_json, analysis_updated_at, analysis_analyzer_version FROM background_music WHERE id=?",
            (item["id"],),
        ).fetchone()
    saved = json.loads(row["analysis_json"])
    assert saved["bpm"] == 124.0
    assert row["analysis_updated_at"]
    assert row["analysis_analyzer_version"] == music_analysis.ANALYZER_VERSION


def test_bgm_analysis_api_and_missing_item(bgm_env, monkeypatch):
    from backend.app import api_background_music_analyze, api_background_music_detail

    item = _create(bgm_env, monkeypatch)
    detail = api_background_music_detail(item["id"])
    assert detail["analysisStatus"] == "missing"
    result = api_background_music_analyze(item["id"])
    assert result["analysisStatus"] == "ready"
    assert result["analysis"]["sections"][1]["label"] == "B"
    with pytest.raises(HTTPException) as exc:
        api_background_music_analyze("bgm:missing")
    assert exc.value.status_code == 404


def test_sync_bgm_materials_refreshes_existing_project(bgm_env, monkeypatch):
    item = _create(bgm_env, monkeypatch)
    project = bgm_env / "project"
    materials_dir = project / "materials"
    (materials_dir / "bgm").mkdir(parents=True)
    (materials_dir / "bgm" / "obsolete.txt").write_text("old", encoding="utf-8")
    (materials_dir / "catalog.json").write_text(
        json.dumps({"bgms": [], "counts": {"bgms": 0, "fonts": 2}}),
        encoding="utf-8",
    )

    first = materials.sync_bgm_materials(project)
    assert first["ok"] is True and first["bgms"] == 1 and first["analyzed"] == 0
    assert not (materials_dir / "bgm" / "obsolete.txt").exists()
    missing = json.loads((materials_dir / "bgm.json").read_text(encoding="utf-8"))[0]
    assert missing["analysisStatus"] == "missing"
    assert missing["analysisFile"] is None

    background_music.analyze_background_music(item["id"])
    second = materials.sync_bgm_materials(project)
    assert second["analyzed"] == 1
    bgm_json = json.loads((materials_dir / "bgm.json").read_text(encoding="utf-8"))[0]
    assert bgm_json["analysisStatus"] == "ready"
    assert bgm_json["analysisFile"].startswith("bgm/")
    analysis_file = materials_dir / bgm_json["analysisFile"]
    saved = json.loads(analysis_file.read_text(encoding="utf-8"))
    assert saved["bpm"] == 120.0
    assert saved["beats"] == RAW_ANALYSIS["beats"]["times"]
    catalog = json.loads((materials_dir / "catalog.json").read_text(encoding="utf-8"))
    assert catalog["bgms"][0]["analysisFile"] == bgm_json["analysisFile"]
    assert catalog["counts"]["bgms"] == 1
    assert catalog["counts"]["fonts"] == 2
    assert "analysisFile" in background_music.WORKSPACE_MUSIC_RULE
    assert "不要重复分析整首音乐" in background_music.WORKSPACE_MUSIC_RULE


def test_analysis_marks_stale_when_source_hash_changes(bgm_env, monkeypatch):
    item = _create(bgm_env, monkeypatch)
    background_music.analyze_background_music(item["id"])
    with db() as conn:
        conn.execute("UPDATE background_music SET sha256=? WHERE id=?", ("changed", item["id"]))
    stale = background_music.get_background_music(item["id"])
    assert stale["analysisStatus"] == "stale"
