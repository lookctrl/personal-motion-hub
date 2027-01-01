from __future__ import annotations

import json
import math
import statistics
import subprocess
from pathlib import Path
from typing import Any

from ..config import ROOT
from ..db import now_iso


ANALYSIS_SCHEMA_VERSION = 1
ANALYZER_VERSION = 1
HF_CLI = ROOT / "hf-worker" / "node_modules" / ".bin" / "hyperframes"
ANALYSIS_CAPABILITIES = "beats,downbeats,bpm,sections,onsets,loudness,envelope"


def _finite_float(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _times(value: Any, *, limit: int = 20000) -> list[float]:
    if not isinstance(value, list):
        return []
    result: list[float] = []
    for raw in value[:limit]:
        number = _finite_float(raw)
        if number is not None:
            result.append(round(number, 3))
    return sorted(result)


def _sections(value: Any, duration: float) -> list[dict[str, Any]]:
    if not isinstance(value, list):
        return []
    result: list[dict[str, Any]] = []
    for index, raw in enumerate(value[:80]):
        if not isinstance(raw, dict):
            continue
        start = _finite_float(raw.get("start"))
        end = _finite_float(raw.get("end"))
        if start is None or end is None or end <= start:
            continue
        label = str(raw.get("label") or chr(65 + index % 26))[:12]
        result.append(
            {
                "start": round(max(0.0, start), 3),
                "end": round(min(duration, end) if duration > 0 else end, 3),
                "label": label,
            }
        )
    return result


def _quiet_breaks(envelope: dict[str, Any], duration: float) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    values = [
        number
        for number in (_finite_float(item) for item in envelope.get("values") or [])
        if number is not None
    ]
    if not values:
        return {"medianDb": None, "minDb": None, "maxDb": None, "thresholdDb": None}, []
    median = statistics.median(values)
    threshold = median - 8.0
    hop_seconds = max(0.001, (_finite_float(envelope.get("hopMs")) or 70.0) / 1000.0)
    starts_at = _finite_float(envelope.get("startsAt")) or 0.0
    minimum_points = max(2, round(0.25 / hop_seconds))
    breaks: list[dict[str, Any]] = []
    run_start: int | None = None
    for index, value in enumerate([*values, math.inf]):
        quiet = value <= threshold
        if quiet and run_start is None:
            run_start = index
        if not quiet and run_start is not None:
            run_end = index
            if run_end - run_start >= minimum_points:
                start = starts_at + run_start * hop_seconds
                end = min(duration, starts_at + run_end * hop_seconds) if duration > 0 else starts_at + run_end * hop_seconds
                if end - start >= 0.25 and start > 0.35 and (duration <= 0 or end < duration - 0.35):
                    breaks.append(
                        {
                            "start": round(start, 3),
                            "end": round(end, 3),
                            "minDb": round(min(values[run_start:run_end]), 2),
                        }
                    )
            run_start = None
    energy = {
        "medianDb": round(median, 2),
        "minDb": round(min(values), 2),
        "maxDb": round(max(values), 2),
        "thresholdDb": round(threshold, 2),
    }
    return energy, breaks


def _run_hyperframes_audio(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise ValueError("音频文件不存在，无法分析")
    if not HF_CLI.is_file():
        raise RuntimeError("未找到 HyperFrames CLI，无法分析背景音乐")
    command = [
        str(HF_CLI),
        "audio",
        path.name,
        "--only",
        ANALYSIS_CAPABILITIES,
        "--json",
    ]
    try:
        result = subprocess.run(
            command,
            cwd=str(path.parent),
            capture_output=True,
            text=True,
            timeout=300,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("背景音乐分析超时，请稍后重试") from exc
    stdout = result.stdout.strip()
    if not stdout:
        raise RuntimeError(result.stderr.strip()[-400:] or "HyperFrames 未返回分析结果")
    try:
        payload = json.loads(stdout)
    except json.JSONDecodeError:
        start = stdout.find("{")
        try:
            payload = json.loads(stdout[start:]) if start >= 0 else {}
        except json.JSONDecodeError as exc:
            raise RuntimeError("无法解析 HyperFrames 分析结果") from exc
    items = payload.get("items") if isinstance(payload, dict) else None
    item = items[0] if isinstance(items, list) and items and isinstance(items[0], dict) else None
    error = (item or {}).get("error") or (payload.get("error") if isinstance(payload, dict) else None)
    if result.returncode != 0 or error or not item:
        raise RuntimeError(str(error or result.stderr.strip()[-400:] or "HyperFrames 分析失败"))
    return item


def analyze_audio_file(
    path: Path,
    *,
    track_id: str = "",
    title: str = "",
    source_sha256: str = "",
    analyzed_at: str | None = None,
) -> dict[str, Any]:
    """Run deterministic local signal analysis and return the persisted schema."""
    raw = _run_hyperframes_audio(path)
    duration = _finite_float(raw.get("duration")) or 0.0
    if duration <= 0:
        raise RuntimeError("音频时长无效，无法分析")

    beats_block = raw.get("beats") if isinstance(raw.get("beats"), dict) else {}
    downbeats_block = raw.get("downbeats") if isinstance(raw.get("downbeats"), dict) else {}
    bpm_block = raw.get("bpm") if isinstance(raw.get("bpm"), dict) else {}
    sections_block = raw.get("sections") if isinstance(raw.get("sections"), dict) else {}
    onsets_block = raw.get("onsets") if isinstance(raw.get("onsets"), dict) else {}
    envelope_block = raw.get("envelope") if isinstance(raw.get("envelope"), dict) else {}
    loudness_block = raw.get("loudness") if isinstance(raw.get("loudness"), dict) else {}
    clipping_block = loudness_block.get("clipping") if isinstance(loudness_block.get("clipping"), dict) else {}

    beats = _times(beats_block.get("times"))
    downbeats = _times(downbeats_block.get("times"))
    bpm_value = _finite_float(bpm_block.get("value"))
    bpm_curve = []
    for point in (bpm_block.get("curve") or [])[:240]:
        if not isinstance(point, dict):
            continue
        at = _finite_float(point.get("t"))
        value = _finite_float(point.get("bpm"))
        if at is not None and value is not None:
            bpm_curve.append({"t": round(at, 3), "bpm": round(value, 2)})

    sections = _sections(sections_block.get("spans"), duration)
    events: list[dict[str, Any]] = []
    for event in (onsets_block.get("events") or [])[:12000]:
        if not isinstance(event, dict):
            continue
        at = _finite_float(event.get("t"))
        strength = _finite_float(event.get("strength"))
        if at is not None and strength is not None:
            events.append({"t": round(at, 3), "strength": round(strength, 4)})
    events.sort(key=lambda item: item["t"])
    strong_accents = sorted(
        (item for item in events if item["strength"] >= 0.65),
        key=lambda item: (-item["strength"], item["t"]),
    )[:24]
    accents = sorted(strong_accents, key=lambda item: item["t"])

    envelope_values = [
        round(number, 2)
        for number in (_finite_float(item) for item in (envelope_block.get("values") or [])[:40000])
        if number is not None
    ]
    envelope = {
        "startsAt": round(_finite_float(envelope_block.get("startsAt")) or 0.0, 3),
        "hopMs": round(_finite_float(envelope_block.get("hopMs")) or 70.0, 3),
        "scale": str(envelope_block.get("scale") or "db"),
        "values": envelope_values,
    }
    energy, breaks = _quiet_breaks(envelope, duration)
    clipping_count = max(0, int(_finite_float(clipping_block.get("count")) or 0))
    clipping = {
        "detected": clipping_count > 0,
        "count": clipping_count,
        "firstAt": _finite_float(clipping_block.get("firstAt")),
    }
    loudness = {
        "lufsIntegrated": _finite_float(loudness_block.get("lufsIntegrated")),
        "lufsShortTermMax": _finite_float(loudness_block.get("lufsShortTermMax")),
        "samplePeakDb": _finite_float(loudness_block.get("samplePeakDb")),
        "truePeakDb": _finite_float(loudness_block.get("truePeakDb")),
    }
    warnings = list(
        dict.fromkeys(
            str(item).strip()
            for item in (raw.get("warnings") or [])[:20]
            if str(item).strip()
        )
    )[:20]
    provenance = raw.get("provenance") if isinstance(raw.get("provenance"), dict) else {}
    return {
        "schemaVersion": ANALYSIS_SCHEMA_VERSION,
        "analyzerVersion": ANALYZER_VERSION,
        "kind": "signal",
        "trackId": track_id,
        "title": title,
        "sourceSha256": source_sha256,
        "analyzedAt": analyzed_at or now_iso(),
        "durationSeconds": round(duration, 3),
        "sampleRate": int(_finite_float(raw.get("sampleRate")) or 0),
        "channels": int(_finite_float(raw.get("channels")) or 0),
        "bpm": round(bpm_value, 2) if bpm_value is not None else None,
        "bpmCurve": bpm_curve,
        "meter": int(_finite_float(downbeats_block.get("meter")) or 0) or None,
        "beatCount": len(beats),
        "beats": beats,
        "beatConfidence": _finite_float(beats_block.get("confidence")),
        "downbeatCount": len(downbeats),
        "downbeats": downbeats,
        "downbeatConfidence": downbeats_block.get("confidence"),
        "sections": sections,
        "sectionSnap": sections_block.get("snap") if isinstance(sections_block.get("snap"), dict) else {},
        "onsetCount": len(events),
        "onsetMethod": str(onsets_block.get("method") or "spectral-flux"),
        "onsets": events,
        "strongAccentCount": len([item for item in events if item["strength"] >= 0.65]),
        "accents": accents,
        "envelope": envelope,
        "energy": energy,
        "breaks": breaks,
        "loudness": loudness,
        "clipping": clipping,
        "provenance": {
            **provenance,
            "analysis": "hyperframes-audio",
            "method": "signal",
        },
        "warnings": warnings,
    }


def analysis_status(analysis: Any, source_sha256: str) -> str:
    if not isinstance(analysis, dict) or not analysis:
        return "missing"
    if str(analysis.get("sourceSha256") or "") != str(source_sha256 or ""):
        return "stale"
    if not analysis.get("schemaVersion"):
        return "stale"
    return "ready"


def summarize_analysis(analysis: Any) -> dict[str, Any] | None:
    if not isinstance(analysis, dict) or not analysis:
        return None
    sections = [
        {
            "start": item.get("start"),
            "end": item.get("end"),
            "label": item.get("label") or "",
        }
        for item in analysis.get("sections") or []
        if isinstance(item, dict) and item.get("start") is not None and item.get("end") is not None
    ]
    breaks = [
        {
            "start": item.get("start"),
            "end": item.get("end"),
            "minDb": item.get("minDb"),
        }
        for item in analysis.get("breaks") or []
        if isinstance(item, dict) and item.get("start") is not None and item.get("end") is not None
    ]
    return {
        "schemaVersion": analysis.get("schemaVersion"),
        "analyzerVersion": analysis.get("analyzerVersion"),
        "kind": analysis.get("kind") or "signal",
        "sourceSha256": analysis.get("sourceSha256") or "",
        "analyzedAt": analysis.get("analyzedAt"),
        "durationSeconds": analysis.get("durationSeconds"),
        "bpm": analysis.get("bpm"),
        "meter": analysis.get("meter"),
        "beatCount": analysis.get("beatCount") or len(analysis.get("beats") or []),
        "downbeatCount": analysis.get("downbeatCount") or len(analysis.get("downbeats") or []),
        "beatConfidence": analysis.get("beatConfidence"),
        "downbeatConfidence": analysis.get("downbeatConfidence"),
        "sectionCount": len(sections),
        "sections": sections,
        "loudness": analysis.get("loudness") if isinstance(analysis.get("loudness"), dict) else {},
        "clipping": analysis.get("clipping") if isinstance(analysis.get("clipping"), dict) else {},
        "breakCount": len(breaks),
        "breaks": breaks,
        "onsetCount": analysis.get("onsetCount") or len(analysis.get("onsets") or []),
        "strongAccentCount": analysis.get("strongAccentCount") or len(analysis.get("accents") or []),
        "warnings": list(analysis.get("warnings") or [])[:12],
    }
