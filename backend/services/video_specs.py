"""Project video constraints, HyperFrames composition metadata and output checks."""
from __future__ import annotations

import math
import re
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

FPS = (24, 25, 30, 50, 60)
MIN_SECONDS, MAX_SECONDS = 2, 300
DEFAULT_SECONDS = 10.0


def normalize(data: dict[str, Any]) -> dict[str, Any]:
    """Only fixed projects have a duration target. Never persist the preview fallback for auto."""
    mode = data.get("durationMode", "fixed")
    if mode not in ("fixed", "auto"):
        raise ValueError("请选择固定时长或智能时长")
    width, height = data.get("width", 1920), data.get("height", 1080)
    if not all(type(v) is int and 64 <= v <= 4096 for v in (width, height)):
        raise ValueError("视频宽度和高度须在 64 到 4096 像素之间")
    fps = data.get("fps", 30)
    if type(fps) is not int or fps not in FPS:
        raise ValueError("请选择支持的帧率")
    duration = None
    if mode == "fixed":
        value = data.get("durationSeconds", DEFAULT_SECONDS)
        if not isinstance(value, (int, float)) or not MIN_SECONDS <= value <= MAX_SECONDS:
            raise ValueError(f"固定时长须在 {MIN_SECONDS} 到 {MAX_SECONDS} 秒之间")
        duration = float(value)
    return {"width": width, "height": height, "fps": fps, "durationMode": mode, "durationSeconds": duration}


class _Composition(HTMLParser):
    """Read only the first composition root, never a clip, comment, script, or nested scene."""

    def __init__(self) -> None:
        super().__init__()
        self.attrs: dict[str, str | None] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if self.attrs is not None:
            return
        fields = dict(attrs)
        if "data-composition-id" not in fields:
            return
        if not (fields["data-composition-id"] or "").strip():
            raise ValueError("根节点缺少 data-composition-id")
        for name in ("data-width", "data-height", "data-fps", "data-duration"):
            if sum(k == name for k, _ in attrs) > 1:
                raise ValueError(f"根节点的 {name} 重复")
        self.attrs = fields


def composition(index: Path, *, legacy: bool = False) -> dict[str, Any]:
    parser = _Composition()
    try:
        with index.open(encoding="utf-8") as source:
            for block in iter(lambda: source.read(16384), ""):
                parser.feed(block)
                if parser.attrs is not None:
                    break
    except (OSError, UnicodeError, AssertionError) as exc:
        raise ValueError("无法读取工程入口 index.html") from exc
    if parser.attrs is None:
        raise ValueError("index.html 中找不到合成根节点 data-composition-id")
    fields = parser.attrs
    values: dict[str, Any] = {}
    for key in ("width", "height", "fps", "duration"):
        name = "data-" + key
        raw = (fields.get(name) or "").strip()
        if not raw and key == "fps" and legacy and name not in fields:
            raw = "30"
        if not re.fullmatch(r"(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)", raw):
            raise ValueError(f"根节点缺少有效的 {name}")
        value = float(raw)
        if not math.isfinite(value) or value <= 0 or (key != "duration" and not value.is_integer()):
            raise ValueError(f"根节点的 {name} 数值无效")
        values[key] = value if key == "duration" else int(value)
    return values


def instructions(spec: dict[str, Any], *, auto_min: int = MIN_SECONDS) -> str:
    width, height, fps = spec["width"], spec["height"], spec["fps"]
    gcd = math.gcd(width, height)
    text = (
        f"【工作台视频规格】画幅 {width // gcd}:{height // gcd}，{width}×{height} 像素，{fps} fps。"
        f"保持合成根节点 data-width={width}、data-height={height}、data-fps={fps}。"
    )
    if spec["durationMode"] == "auto":
        text += (
            f"智能时长。请根据用户目标、信息量、旁白、素材和节奏自主决定完整成片总时长（{auto_min}–{MAX_SECONDS} 秒）。"
            "在此范围内优先满足用户指定的秒数。起始模板仅供预览。"
            "把完整成片总秒数写入根节点 data-duration，样片预览范围单独控制。"
        )
        if auto_min > MIN_SECONDS:
            text += f"成片不得少于 {auto_min} 秒。如需更短的成片，请提示用户在视频规格中选择固定时长。"
    else:
        duration = str(spec["durationSeconds"]).removesuffix(".0")
        text += f"固定时长 {duration} 秒，保持根节点 data-duration={duration}。"
    return text + "片段、动画时间线和音轨须与总时长一致。以本轮规格为准，勿擅自更改固定项。"


def validate(spec: dict[str, Any], actual: dict[str, Any], *, output: bool = False,
             auto_min: int = MIN_SECONDS) -> None:
    """Allow one encoded frame plus ffprobe's millisecond rounding only for finished media."""
    errors = []
    for key, label in (("width", "宽度"), ("height", "高度"), ("fps", "帧率")):
        got, wanted = actual.get(key), spec[key]
        tolerance = 0.001 if output and key == "fps" else 0
        if not isinstance(got, (int, float)) or not math.isfinite(got) or abs(got - wanted) > tolerance:
            errors.append(f"{label}应为 {wanted}，实际为 {got if got is not None else '未知'}")
    duration, target = actual.get("duration"), spec["durationSeconds"]
    tolerance = 1 / spec["fps"] + 0.001 if output else 0
    auto = spec["durationMode"] == "auto"
    if not isinstance(duration, (int, float)) or not math.isfinite(duration):
        errors.append("未检测到有效时长")
    elif auto and (duration < auto_min or duration > MAX_SECONDS + tolerance):
        errors.append(f"智能时长须在 {auto_min} 到 {MAX_SECONDS} 秒之间，实际为 {duration:g} 秒")
    elif target is not None and abs(duration - target) > tolerance:
        errors.append(f"时长应为 {target} 秒，实际为 {duration} 秒")
    # A long audio track can mask a truncated picture in the container duration.
    stream = actual.get("video_duration")
    if output and target is not None and stream is not None and stream != duration:
        if auto and stream < auto_min:
            errors.append(f"智能时长的视频轨不得少于 {auto_min} 秒，实际为 {stream:g} 秒")
        elif not math.isfinite(stream) or abs(stream - target) > tolerance:
            errors.append(f"视频轨应为 {target} 秒，实际为 {stream} 秒")
    if errors:
        raise ValueError("，".join(errors))
