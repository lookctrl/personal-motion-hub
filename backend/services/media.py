from __future__ import annotations

import json
import math
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any, Iterable


class MediaError(RuntimeError):
    pass


def _tool(name: str) -> str:
    path = shutil.which(name)
    if not path:
        raise MediaError(f"未找到 {name}，请先安装 FFmpeg。")
    return path


def run_command(args: list[str], *, timeout: int = 1800) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        check=False,
    )


def _fraction(value: str | None) -> float | None:
    if not value or value in ("0/0", "N/A"):
        return None
    if "/" in value:
        a, b = value.split("/", 1)
        try:
            denom = float(b)
            return float(a) / denom if denom else None
        except ValueError:
            return None
    try:
        return float(value)
    except ValueError:
        return None


def probe_video(path: str | Path) -> dict[str, Any]:
    path = Path(path)
    if not path.is_file():
        raise MediaError(f"视频文件不存在：{path}")
    result = run_command(
        [
            _tool("ffprobe"),
            "-v",
            "error",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            str(path),
        ],
        timeout=120,
    )
    if result.returncode != 0:
        raise MediaError(f"无法读取视频信息：{result.stderr[-400:]}")
    data = json.loads(result.stdout or "{}")
    streams = data.get("streams") or []
    fmt = data.get("format") or {}
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    duration = None
    for candidate in (fmt.get("duration"), video.get("duration") if video else None):
        try:
            if candidate is not None:
                duration = float(candidate)
                break
        except (TypeError, ValueError):
            continue
    fps = _fraction(video.get("avg_frame_rate")) if video else None
    if not fps:
        fps = _fraction(video.get("r_frame_rate")) if video else None
    width = int(video.get("width") or 0) if video else 0
    height = int(video.get("height") or 0) if video else 0
    gcd = math.gcd(width, height) if width and height else 0
    aspect = f"{width // gcd}:{height // gcd}" if gcd else ""
    try:
        video_duration = float(video["duration"]) if video else None
    except (KeyError, ValueError, TypeError):
        video_duration = None
    return {
        "duration": round(duration, 3) if duration is not None else None,
        "video_duration": round(video_duration, 3) if video_duration is not None and math.isfinite(video_duration) else None,
        "width": width or None,
        "height": height or None,
        "fps": round(fps, 3) if fps else None,
        "aspect_ratio": aspect,
        "filesize": path.stat().st_size,
        "video_codec": video.get("codec_name") if video else None,
        "audio_codec": audio.get("codec_name") if audio else None,
        "has_audio": bool(audio),
    }


def inspect_vibe_video(path: Path, probe: dict[str, Any]) -> dict[str, Any]:
    """Flag intervals for review, including a still image that lasts until EOF."""
    audio = bool(probe.get("has_audio"))
    command = [
        _tool("ffmpeg"), "-nostdin", "-hide_banner", "-nostats", "-loglevel", "info",
        "-threads", "2", "-filter_threads", "2", "-i", str(path),
        "-map", "0:v:0", "-vf", "scale=480:480:force_original_aspect_ratio=decrease:flags=fast_bilinear,"
        "blackdetect=d=0.5:pix_th=0.10,freezedetect=n=-60dB:d=5",
    ]
    if audio:
        command += ["-map", "0:a:0", "-af", "silencedetect=n=-50dB:d=1.5,volumedetect"]
    result = run_command([*command, "-f", "null", "-"], timeout=300)
    if result.returncode:
        raise MediaError("无法完成视听检查")
    intervals = []
    starts: dict[str, float] = {}
    for kind, edge, raw in re.findall(r"\b(black|freeze|silence)_(start|end):\s*([\d.]+)", result.stderr):
        if edge == "start":
            starts[kind] = float(raw)
        elif kind in starts:
            intervals.append({"kind": kind, "start": starts.pop(kind), "end": float(raw)})
    for kind, start in starts.items():
        end = probe.get("video_duration") if kind != "silence" else None
        intervals.append({"kind": kind, "start": start, "end": end or probe["duration"]})
    peak = re.search(r"\bmax_volume:\s*(-?\d+(?:\.\d+)?) dB", result.stderr)
    return {
        "hasAudio": audio, "peakDb": float(peak[1]) if peak else None,
        "intervals": sorted(intervals, key=lambda item: item["start"]),
    }


def make_cover(
    src: str | Path,
    dst: str | Path,
    *,
    at_seconds: float | None = None,
    width: int = 960,
) -> Path:
    src, dst = Path(src), Path(dst)
    dst.parent.mkdir(parents=True, exist_ok=True)
    ts = at_seconds
    if ts is None:
        try:
            duration = probe_video(src).get("duration") or 0
        except MediaError:
            duration = 0
        ts = min(max(duration * 0.18, 0.2), 2.5) if duration else 0
    for attempt in (ts, 0.0):
        result = run_command(
            [
                _tool("ffmpeg"),
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-ss",
                f"{max(attempt, 0):.3f}",
                "-i",
                str(src),
                "-vf",
                f"scale='min({width},iw)':-2",
                "-frames:v",
                "1",
                "-q:v",
                "3",
                str(dst),
            ],
            timeout=120,
        )
        if result.returncode == 0 and dst.is_file() and dst.stat().st_size > 0:
            return dst
    raise MediaError(f"无法生成封面：{result.stderr[-400:]}")


def make_proxy(
    src: str | Path,
    dst: str | Path,
    *,
    max_width: int = 1280,
    crf: int = 23,
    preset: str = "veryfast",
) -> Path:
    src, dst = Path(src), Path(dst)
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_suffix(".partial.mp4")
    args = [
        _tool("ffmpeg"),
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        str(src),
        "-vf",
        f"scale='min({max_width},iw)':-2:flags=lanczos",
        "-c:v",
        "libx264",
        "-preset",
        preset,
        "-crf",
        str(crf),
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        str(tmp),
    ]
    result = run_command(args, timeout=3600)
    if result.returncode != 0 or not tmp.is_file():
        tmp.unlink(missing_ok=True)
        raise MediaError(f"代理预览转码失败：{result.stderr[-500:]}")
    tmp.replace(dst)
    return dst


def _even_timestamps(duration: float, count: int) -> list[float]:
    count = max(1, min(count, 12))
    if duration <= 0:
        return [0.0]
    start = min(duration * 0.06, 1.0)
    end = max(start, duration * 0.94)
    if count == 1:
        return [round(duration * 0.5, 3)]
    step = (end - start) / (count - 1)
    return [round(start + i * step, 3) for i in range(count)]


def extract_reference_frames(
    src: str | Path,
    out_dir: str | Path,
    *,
    timestamps: Iterable[float] | None = None,
    count: int = 6,
    width: int = 960,
) -> list[dict[str, Any]]:
    src, out_dir = Path(src), Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    info = probe_video(src)
    duration = float(info.get("duration") or 0)
    if timestamps is not None:
        values = [max(0.0, min(float(t), max(duration - 0.05, 0.0))) for t in timestamps]
    else:
        values = _even_timestamps(duration, count)
    out: list[dict[str, Any]] = []
    for value in values:
        ms = int(round(value * 1000))
        dst = out_dir / f"frame_{ms:07d}.jpg"
        if not dst.is_file():
            result = run_command(
                [
                    _tool("ffmpeg"),
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-y",
                    "-ss",
                    f"{value:.3f}",
                    "-i",
                    str(src),
                    "-vf",
                    f"scale='min({width},iw)':-2",
                    "-frames:v",
                    "1",
                    "-q:v",
                    "3",
                    str(dst),
                ],
                timeout=120,
            )
            if result.returncode != 0 or not dst.is_file():
                continue
        out.append({"timestamp_ms": ms, "timestamp_seconds": round(value, 3), "path": str(dst)})
    return out
