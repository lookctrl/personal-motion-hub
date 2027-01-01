"""Vibe shot sheets and checks. Read only the files pinned in the selected snapshot."""
from __future__ import annotations

import json
import math
import re
import subprocess
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import unquote

import httpx

from ..db import db, json_dumps, json_loads, now_iso
from . import creation_categories as categories, hyperframes_worker, video_specs
from .music_analysis import analysis_status
from .media import MediaError, probe_video

SHEETS = ("notes/storyboard.json", "notes/镜头时间表.json", "notes/分镜.json")
LIMIT = 500
MAX_BYTES = 2 * 1024 * 1024
TOOL_VERSION = 3


def _text(val: Any, size: int = 350) -> str:
    return " ".join(val.split())[:size] if isinstance(val, str) else ""


def _number(val: Any) -> float | None:
    if isinstance(val, bool):
        return None
    try:
        number = float(val)
    except (TypeError, ValueError, OverflowError):
        return None
    return number if math.isfinite(number) and abs(number) < 1e100 else None


def _dict(val: Any) -> dict:
    return val if isinstance(val, dict) else {}


def _rows(val: Any, limit: int = LIMIT) -> list:
    return val[:limit] if isinstance(val, list) else []


def _json(raw: str) -> Any:
    try:
        return json.loads(raw)
    except (ValueError, RecursionError):
        return None


def _content(root: Path, manifest: dict, name: str, limit: int = MAX_BYTES) -> str:
    entry = manifest["files"].get(name)
    if not entry or entry["size"] > limit:
        return ""
    sha = entry["sha256"]
    try:
        return (root / ".store" / "objects" / sha[:2] / sha).read_text(encoding="utf-8-sig")
    except (OSError, UnicodeError):
        return ""


def _media(val: Any, manifest: dict) -> str:
    path = _text(val, 512)
    if (path in manifest["files"] and path.startswith(("notes/", "assets/"))
            and re.search(r"\.(mp4|webm|png|webp|jpe?g)$", path, re.I)
            and all(p and not p.startswith(".") and "\\" not in p for p in path.split("/"))):
        return path
    return ""


def _issue(code: str, message: str, at: float = 0, *, stop: bool = False, until: float | None = None) -> dict:
    return {"code": code, "message": message, "at": round(max(0, at), 4),
            "until": round(until, 4) if until is not None else None, "blocking": stop}


@dataclass
class Clip:
    key: str
    start: float
    end: float
    tag: str
    role: str
    src: str
    label: str
    media_start: float = 0
    speed: float = 1
    loop: bool = False
    text: list[str] = field(default_factory=list)


class _Clips(HTMLParser):
    """Timeline annotation only. Never evaluate code from a project."""
    def __init__(self):
        super().__init__()
        self.clips: list[Clip] = []
        self.stack: list[tuple[str, Clip | None]] = []
        self.dynamic = False
        self.holds: list[tuple[float, float]] = []

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        classes = (data.get("class") or "").split()
        start, span = _number(data.get("data-start")), _number(data.get("data-duration"))
        clip = None
        root = "data-composition-id" in data and "data-composition-src" not in data
        if tag == "canvas" and span is None:
            self.dynamic = True
        if "caption" in classes and not span and self.stack:
            parent = next((parent for _, parent in reversed(self.stack) if parent), None)
            if parent and parent.tag not in {"video","audio"}:
                parent.role = "caption"
        if "data-hold" in data and span and start is not None and not root:
            self.holds.append((start, start+span))
        if not root and start is not None and span and span > 0 and len(self.clips) < 4000:
            caption = ("data-caption" in data or any(c in ("caption", "subtitle", "spoken", "returnCopy")
                                                    for c in classes))
            role = "sound" if tag == "audio" else "caption" if caption else "visual"
            clip = Clip(_text(data.get("id"), 96), start, start+span, tag, role,
                        _text(data.get("src") or data.get("data-composition-src"), 512),
                        _text(data.get("aria-label")),
                        max(0, _number(data.get("data-media-start")) or 0),
                        _number(data.get("data-playback-rate")) or 1,
                        "loop" in data or data.get("data-loop") == "true")
            self.clips.append(clip)
        if tag == "source" and self.stack and self.stack[-1][1] and not self.stack[-1][1].src:
            self.stack[-1][1].src = _text(data.get("src"),512)
        if tag not in {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
                       "param", "source", "track", "wbr"}:
            self.stack.append((tag, clip))

    def handle_endtag(self, tag):
        for i in range(len(self.stack)-1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        if not self.stack or self.stack[-1][0] in {"script", "style"}:
            return
        for _, clip in reversed(self.stack):
            if clip:
                if len(clip.text) < 80:
                    clip.text.append(data[:350])
                return


def _auto_shots(manifest: dict, read, clips: list[Clip], fps: int, total: int) -> tuple[str, list]:
    captions = [c for c in clips if c.role == "caption" and c.text]
    for name in ("notes/cues.json", "notes/source/cues.json"):
        if name not in manifest["files"]:
            continue
        cues = [c for c in _rows(_json(read(name))) if isinstance(c, list) and len(c) >= 2
                and _number(c[0]) is not None and isinstance(c[1], str)]
        if cues:
            linked = {round(item.start*fps):item for item in captions}
            rows = []
            for i, cue in enumerate(cues):
                bound = linked.get(_number(cue[0]))
                end = cues[i+1][0] if i+1 < len(cues) else total
                if bound:
                    end = min(_number(end),round(bound.end*fps))
                rows.append({"id":bound.key if bound else "", "startInclusive":cue[0], "endExclusive":end,
                             "caption":cue[1].replace("|", "")})
            return name, rows
    # Prefer captions actually bound to the rendered revision over stale side files.
    if not captions:
        for name in sorted(n for n in manifest["files"] if n.lower().endswith(".srt"))[:5]:
            def seconds(t: str) -> float:
                h, m, s = t.replace(",", ".").split(":")
                return 3600*int(h) + 60*int(m) + float(s)
            pattern = r"(\d{2}:\d\d:\d\d[,.]\d{3})\s*-->\s*(\d{2}:\d\d:\d\d[,.]\d{3})[^\n]*\n(.+?)(?:\n\s*\n|\Z)"
            rows = [{"start": seconds(a), "end": seconds(b), "caption": re.sub(r"<[^>]*>", "", msg)}
                    for a,b,msg in re.findall(pattern, read(name), re.S)[:LIMIT]]
            if rows:
                return name, rows
    visuals = [c for c in clips if c.role == "visual" and c.tag not in {"svg", "path"} and
               (c.tag in {"video","canvas","section","img"} or c.label or c.text)]
    chosen = captions or visuals
    if captions:
        # Some older films have a separate, non-caption opening.
        first = min(c.start for c in captions)
        chosen = [c for c in visuals if c.text and c.start < first and c.end <= first+.01] + captions
    return "index.html", [{"id": c.key, "start": c.start, "end": c.end,
                           "caption": _text("".join(c.text)), "name": c.label or ""} for c in chosen[:LIMIT]]


def _shot(raw: dict, idx: int, fps: int, frames: int, manifest: dict, issues: list) -> dict | None:
    def frame(key: str, seconds_key: str) -> int | None:
        if key in raw:
            n = _number(raw[key])
            return int(n) if n is not None and n.is_integer() and abs(n) <= 1e7 else None
        t = _number(raw.get(seconds_key))
        return round(t * fps) if t is not None and abs(t) < 1e5 else None
    start, end = frame("startInclusive", "start"), frame("endExclusive", "end")
    if start is None or end is None or not 0 <= start < end <= frames:
        issues.append(_issue("shot_range", f"第 {idx+1} 镜的时间缺失、顺序错误或超出片长", max(0, start or 0)/fps))
        return None
    check = _dict(raw.get("check"))
    at = _number(check.get("frame"))
    if at is None and (t := _number(check.get("second"))) is not None:
        at = round(t * fps)
    if at is not None and (not start <= at < end or int(at) != at):
        issues.append(_issue("review_mark", f"第 {idx+1} 镜的复查帧超出镜头", start/fps))
        at = None
    caption = _text(raw.get("caption"))
    audio_frame = _number(raw.get("audioFrame"))
    if audio_frame is not None and not (audio_frame.is_integer() and 0 <= audio_frame < frames):
        issues.append(_issue("audio_mark", f"第 {idx+1} 镜的音效帧超出时间轴", start/fps))
        audio_frame = None
    name = _text(raw.get("name"), 84) or caption[:42] or f"镜头 {idx+1}"
    return {
        "id": _text(raw.get("id"), 96) or f"shot-{idx+1}", "name": name, "caption": caption,
        "start": start, "end": end, "frame": int(at) if at is not None else (start+end-1)//2,
        "point": _text(raw.get("point")), "action": _text(raw.get("action")),
        "audio": _text(raw.get("audio")), "audioFrame": audio_frame, "expect": _text(check.get("expect")),
        "claimId": _text(raw.get("claimId"), 80), "clipId": _text(raw.get("clipId"), 96),
        "difficult": raw.get("difficult") is True, "study": _media(raw.get("study"), manifest),
        "intentionalHold": _text(raw.get("holdReason")), "planned": raw.get("status") == "planned",
    }


def _claim(raw: dict, fps: int) -> dict:
    """Reports test only a stated numerical relation, never scientific truth."""
    claim = {"id": _text(raw.get("id"), 80), "statement": _text(raw.get("statement") or raw.get("model")),
             "scope": _text(raw.get("scope")), "source": _text(raw.get("source"), 500),
             "counterexample": _text(raw.get("counterexample")), "test": None}
    test = _dict(raw.get("test"))
    kind = test.get("op")
    if not test or kind not in ("add", "subtract", "multiply", "divide", "power", "seconds"):
        return claim
    a, b = _number(test.get("a")), _number(test.get("b"))
    expected = _number(test.get("expected"))
    if a is None or b is None or expected is None:
        return claim
    try:
        value = {"add": lambda: a+b, "subtract": lambda: a-b, "multiply": lambda: a*b,
                 "divide": lambda: a/b, "power": lambda: math.pow(a,b),
                 "seconds": lambda: (b-a)/fps}[kind]()
    except (ArithmeticError, ValueError):
        value = None
    valid = value is not None and math.isfinite(value)
    claim["test"] = {
        "expression": f"({b:g} − {a:g}) 帧 ÷ {fps} fps" if kind == "seconds" else
                      f"{a:g} " + {"add": "+", "subtract": "−", "multiply": "×", "divide": "÷", "power": "^"}[kind] + f" {b:g}",
        "expected": expected, "value": value if valid else None,
        "matches": valid and math.isclose(value, expected, rel_tol=1e-8, abs_tol=0),
    }
    return claim


def _music(raw: dict, read, duration: float) -> dict | None:
    credits = _rows(_dict(_json(read("credits.json"))).get("bgm"), 12)
    ids = [item if isinstance(item, str) else _text(_dict(item).get("id")) for item in credits]
    track = _text(raw.get("id")) or (ids[0] if len(ids) == 1 else "")
    if not track or track not in ids:
        return None
    with db() as conn:
        row = conn.execute("SELECT title,sha256,analysis_json FROM background_music WHERE id=?", (track,)).fetchone()
    if not row:
        return None
    data = _dict(_json(row["analysis_json"] or "{}"))
    offset = max(0., _number(raw.get("sourceStart")) or 0.)
    at = max(0., _number(raw.get("timelineStart")) or 0.)
    end = min(duration, _number(raw.get("timelineEnd")) or duration)
    ready = analysis_status(data, row["sha256"] or "") == "ready"
    result = {"title": row["title"], "ready": ready, "id": track, "offset": offset, "at": at, "end": end,
              "explicit": bool(raw), "beats": [], "accents": [], "downbeats": [], "sections": [], "bpm": None}
    if not ready:
        return result
    result["bpm"] = _number(data.get("bpm"))
    result["confidence"] = _text(data.get("downbeatConfidence"))
    for key in ("beats", "accents", "downbeats"):
        for val in _rows(data.get(key), 16000):
            time = _number(val.get("t") if isinstance(val, dict) else val)
            if time is not None and at <= time-offset+at < end:
                result[key].append(round(time-offset+at, 4))
    for s in _rows(data.get("sections")):
        a, b = _number(_dict(s).get("start")), _number(_dict(s).get("end"))
        if a is not None and b is not None:
            first, last = max(at, a-offset+at), min(end, b-offset+at)
            if first < last:
                result["sections"].append({"start": round(first,3), "end": round(last,3),
                                           "label": _text(s.get("label"), 30)})
    return result


def _coverage(clips: list[Clip], total: float, fps: int, dynamic: bool, holds: list, sample: bool) -> list:
    # Avoid calling a long camera move, a custom JS canvas or an intentional still a gap.
    issues = []
    visual = sorted((max(0,c.start), min(total,c.end)) for c in clips if c.role != "sound")
    audio = [c.end for c in clips if c.role == "sound"]
    cursor = 0.
    for start, end in visual:
        if start > cursor + 1.1/fps and cursor < total:
            issues.append(_issue("gap", "画面片段之间有空档", cursor, until=min(total,start)))
        cursor = max(cursor,end)
    if cursor + 1.1/fps < total:
        justified = any(a <= cursor + 1/fps and b >= total-1/fps for a,b in holds)
        missing = total-cursor
        # Only unambiguous, annotated picture cuts are stopped on static evidence.
        hard = bool(visual) and not dynamic and not justified and not sample and missing >= max(1., total*.10)
        message = "未识别到画面片段，请检查脚本绘制的内容" if not visual else "画面片段未覆盖片尾"
        issues.append(_issue("visual_tail", message, cursor, until=total, stop=hard))
    if audio and max(audio) < total-max(1., total*.035):
        issues.append(_issue("audio_tail", "标记的音轨提前结束", max(audio), until=total))
    return issues


def _check_media(clips: list[Clip], manifest: dict, path: Path, limit: float, fps: int) -> list:
    """Only probe regular, local media in this frozen revision. Keep tracks separate."""
    issues, lengths = [], {}
    for c in clips:
        if c.tag not in ("video","audio") or c.start >= limit or not c.src or c.speed <= 0:
            continue
        src = unquote(c.src.split("?")[0].split("#")[0]).removeprefix("./")
        if src not in manifest["files"] or Path(src).suffix.lower() not in {
            ".mp4",".mov",".webm",".wav",".mp3",".m4a",".aac",".flac",".ogg",".m4v"
        }:
            continue
        target = (path/src).resolve()
        if not target.is_relative_to(path.resolve()) or not target.is_file():
            continue
        if src not in lengths:
            if len(lengths) >= 80:
                issues.append(_issue("media_limit","媒体数量较多，其余文件未逐个检查"))
                break
            try:
                lengths[src] = probe_video(target)
            except (MediaError, OSError, ValueError, subprocess.SubprocessError):
                lengths[src] = {}
        info = lengths[src]
        length = (info.get("video_duration") if c.tag=="video" else None) or info.get("duration")
        if not length:
            issues.append(_issue("media_unchecked","未能读取媒体时长 · "+src,c.start))
        elif not c.loop:
            end = c.start+max(0, length-c.media_start)/c.speed
            if end+1.1/fps < min(c.end,limit):
                issues.append(_issue("media_short","源媒体短于标注时长 · "+src,end,until=min(c.end,limit)))
                c.end = end
    return issues


def analyze(root: Path, manifest: dict, spec: dict, *, music: bool = False, probe_dir: Path | None = None) -> dict:
    state = manifest.get("composition", {})
    fps = spec["fps"]
    seconds = _number(state.get("durationSeconds")) or spec["durationSeconds"] or 0
    seconds = max(0, min(seconds, video_specs.MAX_SECONDS))
    sample = manifest.get("sampleSeconds")
    limit = min(seconds, sample) if sample else seconds
    frames = round(seconds*fps)
    issues: list[dict] = []
    read = lambda name: _content(root, manifest, name)
    parser = _Clips()
    try:
        parser.feed(_content(root, manifest, "index.html", 12*1024*1024))
    except (ValueError, AssertionError, RecursionError):
        issues.append(_issue("html", "工程标记未能完整读取"))
    path = next((p for p in SHEETS if p in manifest["files"]), "")
    sheet = _dict(_json(read(path))) if path else {}
    source = path
    items = _rows(sheet.get("shots"))
    if path and not items:
        issues.append(_issue("sheet", "时间表缺少有效 shots，已尝试读取工程"))
    if not items:
        source, items = _auto_shots(manifest, read, parser.clips, fps, frames)
    settings = _dict(sheet.get("settings"))
    if settings.get("fps", fps) != fps or (seconds and settings.get("frames", frames) != frames):
        issues.append(_issue("timebase", "时间表帧率或总帧数与工程不一致"))
    if len(_rows(sheet.get("shots"), LIMIT+1)) > LIMIT:
        issues.append(_issue("limit", f"只显示前 {LIMIT} 镜"))
    if not seconds and not sample:
        # A plan can precede the first renderable frame.
        length = _number(settings.get("frames"))
        frames = min(round(length),fps*video_specs.MAX_SECONDS) if length and length > 0 else fps*video_specs.MAX_SECONDS
    shots = []
    seen = set()
    for i, raw in enumerate(items):
        shot = _shot(_dict(raw), i, fps, frames, manifest, issues)
        if not shot:
            continue
        if shot["id"] in seen:
            issues.append(_issue("id", "镜头编号重复，版本对照可能不准确", shot["start"]/fps))
            shot["id"] += f"-{i+1}"
        seen.add(shot["id"])
        shots.append(shot)
    shots.sort(key=lambda s: s["start"])
    claims = [_claim(c,fps) for c in _rows(sheet.get("claims"),100) if isinstance(c,dict)]
    ids = {c["id"] for c in claims}
    for claim in claims:
        at = next((s["frame"]/fps for s in shots if s["claimId"] == claim["id"]), 0)
        if claim["test"] and not claim["test"]["matches"]:
            issues.append(_issue("calculation", "计算与预期结果不符 · "+claim["statement"], at))
        if not claim["source"]:
            issues.append(_issue("citation", "缺少来源或假设说明 · "+claim["statement"], at))
    declared = bool(path and source == path)
    clips = {c.key: c for c in parser.clips if c.key}
    holds = [*parser.holds]
    for s in shots:
        start, end = s["start"]/fps, s["end"]/fps
        if sample and start >= limit:
            continue
        if s["intentionalHold"]:
            holds.append((start,end))
        if s["claimId"] and s["claimId"] not in ids:
            issues.append(_issue("claim", f"未找到论据 {s['claimId']}", start))
        if s["caption"] and len(s["caption"].replace(" ", "")) / (end-start) > 8:
            issues.append(_issue("reading", "文字密集，建议在小屏复看", start, until=end))
        if s["clipId"]:
            clip = clips.get(s["clipId"])
            if not clip or clip.start > start+1/fps or clip.end < end-1/fps:
                issues.append(_issue("clip", "绑定片段不存在或时间不符 · "+s["name"], start))
            elif clip.role == "caption" and clip.text and s["caption"]:
                if "".join("".join(clip.text).split()) != "".join(s["caption"].split()):
                    issues.append(_issue("caption_diff", "时间表和字幕层文字不同 · "+s["name"],start))
        if not sample and seconds and s["planned"]:
            issues.append(_issue("planned", "尚未制作 · "+s["name"], start, until=end, stop=True))
    if declared and shots:
        if not any(s["difficult"] for s in shots):
            issues.append(_issue("study_missing","尚未指定难点试做"))
        for s in shots:
            if s["difficult"] and not s["study"]:
                issues.append(_issue("study_missing","未附难点试做 · "+s["name"],s["start"]/fps))
        if not sample:
            for a, b in zip(shots,shots[1:]):
                if a["end"] > b["start"] and a["caption"] and b["caption"]:
                    issues.append(_issue("overlap", "两条字幕同时显示，请复查是否有意并列", b["start"]/fps))
        if limit and max(s["end"] for s in shots) < round(limit*fps)-1:
            issues.append(_issue("sheet_tail", "分镜表尚未标到结尾", max(s["end"] for s in shots)/fps, until=limit))
        if not claims:
            issues.append(_issue("no_claims", "尚未标注核心论据"))
    if seconds and not state.get("durationPending"):
        if probe_dir:
            issues += _check_media(parser.clips,manifest,probe_dir,limit,fps)
        issues += _coverage(parser.clips, limit, fps, parser.dynamic, holds, bool(sample))
    openings = []
    for h in _rows(sheet.get("openings"),3):
        if isinstance(h, dict):
            openings.append({"name": _text(h.get("name"), 64), "question": _text(h.get("question")),
                             "action": _text(h.get("action")), "proof": _text(h.get("proof")),
                             "media": _media(h.get("media"), manifest), "selected": h.get("selected") is True})
    design = _dict(sheet.get("design"))
    output = {
        "source": source if shots else "", "declared": declared, "shots": shots, "claims": claims,
        "width": state.get("width",spec["width"]), "height": state.get("height",spec["height"]),
        "design": {k: _text(design.get(k)) for k in ("object","palette","continuity","style")},
        "question": _text(sheet.get("question")), "misconception": _text(sheet.get("misconception")),
        "openings": openings, "checks": issues, "fps": fps, "duration": seconds, "limit": limit,
        "holds": holds, "sample": bool(sample),
    }
    if music:
        output["music"] = _music(_dict(sheet.get("music")), read, seconds)
    return output


def sample_points(board: dict, budget: int = 12) -> list[float]:
    """Group each frame at most once. Exact per-shot marks are also seekable in the player."""
    fps, limit = board["fps"], board["limit"]
    last = round(limit*fps)-1
    if last < 1:
        return []
    frames = {0, last}
    if limit >= 3:
        frames.add(3*fps-1)
    if limit >= 12:
        frames.add(12*fps-1)
    visible = [s for s in board["shots"] if s["start"] <= last]
    for s in sorted(visible, key=lambda s: (not s["difficult"], not s["expect"])):
        if len(frames) >= budget-3:
            break
        if s["difficult"] or s["expect"]:
            frames.add(min(last,s["frame"]))
    candidates = {min(last,x) for s in visible for x in (s["frame"],s["start"],s["end"]-1)}
    candidates.update(round(i*last/8) for i in range(1,8))
    while len(frames) < budget and candidates-frames:
        frames.add(max(candidates-frames, key=lambda x: (min(abs(x-y) for y in frames),-x)))
    return [round(x/fps, 5) for x in sorted(frames)]


def _runtime(data: dict, board: dict) -> tuple[list, dict]:
    """Extract individual findings even if the command returned ok=true."""
    issues, runs = [], {}
    limit = board["limit"]
    labels = {
        "dead_stretch": "画面长时间没有变化", "blank_stretch": "画面长时间为空",
        "film_silent": "未发现声音来源", "audio_none": "未发现声音来源",
        "text_box_overflow": "字幕超出容器", "canvas_overflow": "元素超出画布", "unread_line": "文字停留时间不足",
    }
    summary = _dict(data.get("result"))
    for name in ("lint", "layout", "runtime", "motion", "contrast", "craft", "audio"):
        block = _dict(summary.get(name))
        count = block.get("samples")
        count = len(count) if isinstance(count, list) else count
        runs[name] = {"checked": bool(block) and bool(block.get("enabled", True)) and count != 0, "samples": count}
        for row in _rows(block.get("findings"), 120):
            if not isinstance(row, dict):
                continue
            code = _text(row.get("code"), 80) or name
            start = max(_number(row.get("time")) or 0, 0.)
            if start > limit or (row.get("severity")=="info" and code not in labels):
                continue
            end = _number(row.get("until"))
            if not end and (span := _number(row.get("seconds"))):
                end = start + span
            if end is not None:
                end = min(end,limit)
            tail = (end or start)-start
            intentional = any(a <= start+.15 and b >= (end or start)-.15 for a,b in board["holds"])
            # Require substantial, terminal missing motion. Short, designed holds are advisory.
            severe = (not board["sample"] and code in ("dead_stretch","blank_stretch") and not intentional
                      and tail >= max(limit*.5, 6) and end >= limit-max(3.5,limit*.06))
            severe = severe or (name in {"lint","runtime"} and row.get("severity") == "error")
            msg = labels.get(code) or _text(row.get("message")) or code
            if intentional and code in ("dead_stretch","blank_stretch"):
                msg += "（已标注留白）"
            if any(prev["message"]==msg and prev["at"]==start and (prev["blocking"] or not severe) for prev in issues):
                continue
            issues.append(_issue(code, msg, start, until=end, stop=severe))
    if data.get("timedOut") or summary.get("browserSkipped"):
        runs = {}
    if not summary or data.get("timedOut"):
        issues.append(_issue("unavailable", "工程检查未完成，可重新检查"))
    elif summary.get("browserSkipped"):
        issues.append(_issue("skipped", "浏览器检查未运行，请重新检查"))
    elif not data.get("ok") or summary.get("ok") is False:
        if not any(item["blocking"] for item in issues):
            issues.append(_issue("check_error", "工程检查未通过，请复查具体问题", stop=True))
    return issues, runs


def inspect(root: Path, manifest: dict, spec: dict, *, run: Path | None = None) -> dict:
    board = analyze(root, manifest, spec, probe_dir=run)
    points = sample_points(board, 8 if board["sample"] else 12)
    report = {"checks": board["checks"], "runs": {}, "points": points, "version": TOOL_VERSION}
    if run is not None and board["limit"] and not manifest.get("sampleDraft"):
        try:
            result = hyperframes_worker.check(run, at=points, end=board["limit"] if board["sample"] else None)
        except (RuntimeError, OSError, httpx.HTTPError):
            result = {}
        issues, report["runs"] = _runtime(result, board)
        report["checks"].extend(issues)
    report["checks"] = sorted(report["checks"],key=lambda i:(not i["blocking"],i["at"]))[:160]
    return report


def inspected(report: dict) -> bool:
    runs = report.get("runs", {})
    return any(runs.get(k, {}).get("checked") for k in ("craft", "layout", "runtime"))


def reason(issues: list) -> str:
    item = next((i for i in issues if i.get("blocking")),None)
    if not item:
        return ""
    interval = f"{item['at']:g}" + (f"–{item['until']:g}" if item["until"] else "")
    return f"{interval} 秒 · {item['message']}"


def existing(project_id: str, revision_id: str) -> dict:
    with db() as conn:
        row = conn.execute(
            """SELECT meta_json FROM workspace_artifacts WHERE project_id=? AND revision_id=?
               AND kind='vibe_check' ORDER BY id DESC LIMIT 1""", (project_id,revision_id),
        ).fetchone()
    report = _dict(json_loads(row[0], {}) if row else {})
    return report if report.get("version") == TOOL_VERSION else {}


def state_of(manifest: dict, report: dict, *, incomplete: bool = False) -> dict:
    reason_text = manifest.get("assemblyIssue") or reason(report.get("checks", []))
    if manifest.get("sampleDraft") or (incomplete and not manifest.get("sampleSeconds")):
        reason_text = reason_text or "制作中断，需继续完成工程"
    if manifest.get("sampleSeconds"):
        state = "sample"
    elif reason_text:
        state = "building"
    elif (not manifest.get("composition", {}).get("durationSeconds") or
          (manifest.get("starterIndexHash") and manifest["starterIndexHash"] ==
           manifest.get("files",{}).get("index.html",{}).get("sha256"))):
        state = "planning"
    elif not inspected(report):
        state = "unchecked"
    else:
        state = "review"
    return {"state": state, "reason":reason_text, "approvedSample":manifest.get("approvedSample")}


def srt(shots: list, fps: int) -> str:
    def stamp(frame: int):
        minutes, ms = divmod(round(frame*1000/fps), 60000)
        return f"00:{minutes:02d}:{ms//1000:02d},{ms%1000:03d}"
    chunks = []
    for shot in shots:
        if shot["caption"]:
            chunks.append(f"{len(chunks)+1}\n{stamp(shot['start'])} --> {stamp(shot['end'])}\n{shot['caption']}\n")
    return "\n".join(chunks)


def _revision(project_id: str, revision_id: str | None):
    from . import workspace as ws
    with db() as conn:
        project = conn.execute("SELECT category_id,current_revision FROM workspaces WHERE id=?", (project_id,)).fetchone()
        if not project or project["category_id"] != categories.VIBE:
            raise KeyError(project_id)
        rev = revision_id or project["current_revision"]
        row = conn.execute("SELECT * FROM workspace_revisions WHERE id=? AND project_id=?", (rev,project_id)).fetchone()
        if not row:
            raise KeyError(rev)
    return row, ws._load_manifest(project_id, rev)


def _feedback(project_id: str, revision_id: str) -> list:
    with db() as conn:
        rows = conn.execute(
            """SELECT * FROM workspace_feedback WHERE project_id=? AND revision_id=?
               ORDER BY updated_at DESC, rowid DESC""", (project_id, revision_id),
        ).fetchall()
    return [{**json_loads(r["metrics_json"],{}), "platform": r["platform"], "period": r["period"], "revision":revision_id,
             "updatedAt":r["updated_at"]} for r in rows]


def lessons(exclude: str = "") -> list:
    """Only deliberate, anonymized user notes. Never pool unrelated metrics or infer causes."""
    with db() as conn:
        rows = conn.execute(
            """SELECT f.*, w.title FROM workspace_feedback f JOIN workspaces w ON f.project_id=w.id
               WHERE w.category_id=? AND w.id<>? AND json_extract(f.metrics_json,'$.lesson')<>''
               ORDER BY f.updated_at DESC, f.rowid DESC LIMIT 12""", (categories.VIBE, exclude),
        ).fetchall()
    return [{"title":r["title"],"projectId":r["project_id"],"revision":r["revision_id"],
             "platform":r["platform"],"lesson":json_loads(r["metrics_json"],{})["lesson"]} for r in rows]


def save_feedback(project_id: str, payload: dict) -> list:
    row, manifest = _revision(project_id, payload["revision"])
    duration = manifest.get("composition",{}).get("durationSeconds")
    platform, period = payload["platform"].strip(), payload["period"].strip()
    state = state_of(manifest,existing(project_id,row["id"]),incomplete=bool(row["incomplete"]))
    if (not platform or not period or not duration or manifest.get("sampleSeconds") or
            state["state"] == "planning" or state["reason"]):
        raise ValueError("请选择完整版本，填写平台和统计窗口")
    signals = payload.get("drops", [])
    for d in signals:
        if not 0 <= d["second"] < duration:
            raise ValueError(f"流失时间应在 0 至 {duration:g} 秒内，不含片尾")
    fields = {k:v for k,v in payload.items() if k not in {"platform","period","revision"}}
    fields["drops"] = sorted(signals,key=lambda d:d["second"])
    with db() as conn:
        conn.execute(
            """INSERT INTO workspace_feedback(project_id,revision_id,platform,period,metrics_json,updated_at)
               VALUES(?,?,?,?,?,?) ON CONFLICT(project_id,revision_id,platform,period)
               DO UPDATE SET metrics_json=excluded.metrics_json,updated_at=excluded.updated_at""",
            (project_id,row["id"],platform,period,json_dumps(fields),now_iso()),
        )
    return _feedback(project_id,row["id"])


def detail(project_id: str, revision_id: str | None = None) -> dict:
    from . import workspace as ws
    row, manifest = _revision(project_id,revision_id)
    rev = row["id"]
    root = ws.project_dir(project_id)
    board = analyze(root,manifest,ws._saved_spec(root,manifest),music=True)
    report = existing(project_id,rev)
    if report:
        board["checks"] = report["checks"]
    url = hyperframes_worker.preview_url(project_id,rev)
    if board["sample"]:
        url += "?sample=" + str(board["limit"])
    changed = []
    approved = manifest.get("approvedSample")
    if approved:
        try:
            old = ws._load_manifest(project_id,approved)
            before, after = ws._production_files(old), ws._production_files(manifest)
            changed = sorted(k for k in before if before[k] != after.get(k))
        except KeyError:
            pass
    return {
        **board, "revision":rev, "url":url, "changed":changed,
        "status":state_of(manifest, report or board, incomplete=bool(row["incomplete"])),
        "runs":report.get("runs",{}), "checking":(project_id,rev) in ws._checking,
        "feedback":_feedback(project_id,rev), "lessons":lessons(project_id),
    }
