from __future__ import annotations

import re
import shutil
import subprocess
import time
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlparse

import numpy as np
from PIL import Image

from ..db import db, json_dumps, json_loads, now_iso
from .activity import log_activity
from .collected import extract_collected_frames, get_collected, update_collected
from .downloader import (
    detect_platform,
    download_manager,
    extract_urls,
    normalize_douyin_url,
)


ReferenceEventCallback = Callable[[dict[str, Any]], None]
ANALYSIS_VERSION = 1
LEGACY_DETERMINISTIC_TAGS = {
    "vertical",
    "horizontal",
    "square",
    "high-key",
    "low-key",
    "mid-tone",
    "vivid-color",
    "muted-color",
    "balanced-color",
}


def _is_reference_candidate(url: str) -> bool:
    if detect_platform(url) != "generic":
        return True
    return Path(urlparse(url).path).suffix.lower() in {
        ".mp4",
        ".mov",
        ".m4v",
        ".webm",
        ".mkv",
    }


def _emit(
    callback: ReferenceEventCallback | None,
    event_type: str,
    message: str,
    payload: dict[str, Any] | None = None,
) -> None:
    if not callback:
        return
    callback(
        {
            "type": event_type,
            "payload": {"message": message, **(payload or {})},
        }
    )


def _find_existing(url: str) -> dict[str, Any] | None:
    normalized = normalize_douyin_url(url)
    with db() as conn:
        row = conn.execute(
            """
            SELECT id FROM collected_videos
            WHERE source_url=? OR canonical_url=? OR source_url=? OR canonical_url=?
            ORDER BY id DESC LIMIT 1
            """,
            (url, url, normalized, normalized),
        ).fetchone()
    return get_collected(row["id"]) if row else None


def _wait_for_download(
    job_id: str,
    callback: ReferenceEventCallback | None,
    timeout_seconds: float = 300,
) -> dict[str, Any]:
    deadline = time.monotonic() + timeout_seconds
    last_stage = ""
    while time.monotonic() < deadline:
        with db() as conn:
            row = conn.execute(
                "SELECT * FROM download_jobs WHERE id=?",
                (job_id,),
            ).fetchone()
        if not row:
            raise RuntimeError("下载任务不存在")
        stage = row["stage"] or row["status"]
        if stage != last_stage:
            last_stage = stage
            _emit(
                callback,
                "reference.download",
                stage,
                {
                    "jobId": job_id,
                    "status": row["status"],
                    "progress": row["progress"],
                },
            )
        if row["status"] == "success" and row["video_pk"]:
            item = get_collected(row["video_pk"])
            if item:
                return item
        if row["status"] == "failed":
            raise RuntimeError(row["message"] or "参考视频下载失败")
        time.sleep(0.5)
    raise RuntimeError("参考视频下载超时")


def _ensure_auto_tags(video: dict[str, Any]) -> dict[str, Any]:
    tags = list(video.get("tags") or [])
    for tag in ("自动入库", "创作参考", "参考视频"):
        if tag not in tags:
            tags.append(tag)
    if video.get("platformLabel") and video["platformLabel"] not in tags:
        tags.append(video["platformLabel"])
    return update_collected(video["id"], tags=tags)


def _dominant_palette(images: list[Image.Image], limit: int = 6) -> list[str]:
    counts: dict[tuple[int, int, int], int] = {}
    for image in images:
        sample = image.resize((96, 96)).convert("RGB")
        quantized = sample.quantize(colors=8, method=Image.Quantize.MEDIANCUT)
        palette = quantized.getpalette() or []
        for count, index in quantized.getcolors(96 * 96) or []:
            base = index * 3
            if base + 2 >= len(palette):
                continue
            rgb = tuple(int(value) for value in palette[base : base + 3])
            counts[rgb] = counts.get(rgb, 0) + int(count)
    ordered = sorted(counts.items(), key=lambda item: -item[1])
    return [
        f"#{red:02x}{green:02x}{blue:02x}"
        for (red, green, blue), _ in ordered[:limit]
    ]


def _detect_scene_cuts(video: dict[str, Any]) -> tuple[list[float], str]:
    source_value = video.get("localPath")
    if not source_value or not Path(str(source_value)).is_file():
        return [], ""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        return [], "未找到 FFmpeg，无法检测镜头切点"
    result = subprocess.run(
        [
            ffmpeg,
            "-hide_banner",
            "-i",
            str(source_value),
            "-an",
            "-vf",
            "select='gt(scene,0.28)',showinfo",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
        timeout=180,
        check=False,
    )
    if result.returncode != 0:
        return [], "镜头切点检测失败"
    cuts = sorted(
        {
            round(float(value), 3)
            for value in re.findall(r"pts_time:([0-9.]+)", result.stderr)
        }
    )
    return cuts, ""


def _deterministic_analysis(video: dict[str, Any]) -> dict[str, Any]:
    images: list[Image.Image] = []
    for frame in video.get("frames") or []:
        path = frame.get("path")
        if path and Path(path).is_file():
            try:
                images.append(Image.open(path).convert("RGB"))
            except OSError:
                continue
    brightness = 0.5
    saturation = 0.3
    if images:
        brightness_values: list[float] = []
        saturation_values: list[float] = []
        for image in images:
            hsv = image.resize((64, 64)).convert("HSV")
            pixels = np.asarray(hsv, dtype=np.float32)
            if pixels.size == 0:
                continue
            brightness_values.append(float(pixels[:, :, 2].mean() / 255))
            saturation_values.append(float(pixels[:, :, 1].mean() / 255))
        if brightness_values:
            brightness = sum(brightness_values) / len(brightness_values)
        if saturation_values:
            saturation = sum(saturation_values) / len(saturation_values)
    palette = _dominant_palette(images)
    aspect_ratio = (
        round(video["width"] / video["height"], 3)
        if video.get("width") and video.get("height")
        else None
    )
    orientation = (
        "竖屏"
        if aspect_ratio and aspect_ratio < 0.9
        else "横屏"
        if aspect_ratio and aspect_ratio > 1.1
        else "方形"
    )
    duration = float(video.get("duration") or 0)
    tone = (
        "高亮通透"
        if brightness >= 0.68
        else "低调暗调、戏剧感强"
        if brightness <= 0.3
        else "中间调均衡"
    )
    color_character = (
        "高饱和鲜明色彩"
        if saturation >= 0.55
        else "低饱和克制色彩"
        if saturation <= 0.2
        else "中等饱和度"
    )
    duration_bucket = (
        "15 秒以内短视频"
        if duration < 15
        else "15 至 60 秒中视频"
        if duration <= 60
        else "60 秒以上长视频"
    )
    cuts, cut_error = _detect_scene_cuts(video)
    shot_count = len(cuts) + 1
    average_shot = duration / shot_count if duration > 0 else 0
    pacing = (
        f"快切，平均每镜头约 {average_shot:.1f} 秒"
        if average_shot and average_shot < 2.5
        else f"节奏适中，平均每镜头约 {average_shot:.1f} 秒"
        if average_shot and average_shot < 6
        else f"长镜头为主，平均每镜头约 {average_shot:.1f} 秒"
        if average_shot
        else "无法判断节奏"
    )
    tags = [
        orientation,
        "高亮" if brightness >= 0.68 else "暗调" if brightness <= 0.3 else "中间调",
        "高饱和" if saturation >= 0.55 else "低饱和" if saturation <= 0.2 else "均衡色彩",
    ]
    return {
        "version": ANALYSIS_VERSION,
        "source": "deterministic",
        "model": "",
        "aspectRatio": aspect_ratio,
        "orientation": orientation,
        "durationBucket": duration_bucket,
        "frameCount": len(images),
        "palette": palette,
        "brightness": round(brightness, 3),
        "saturation": round(saturation, 3),
        "tone": tone,
        "colorCharacter": color_character,
        "visualStyle": f"{tone}，{color_character}，{orientation}构图",
        "pacing": pacing,
        "shotCount": shot_count,
        "cutTimestamps": cuts,
        "averageShotDuration": round(average_shot, 3) if average_shot else None,
        "typography": "从参考帧理解标题层级与对比关系，重新设计文案和版式。",
        "transitions": "只提炼转场意图，不复用画面，也不逐镜头复刻。",
        "styleTags": tags,
        "safeTransferNotes": [
            "只迁移构图、色彩、层级、节奏和转场意图",
            "不复用参考视频画面、音轨、文案或镜头顺序",
        ],
        "warnings": [
            *(
                []
                if images
                else ["没有可用参考帧，分析结果仅基于视频元数据"]
            ),
            *([cut_error] if cut_error else []),
        ],
        "analyzedAt": now_iso(),
    }


def analyze_reference_video(video_id: int) -> dict[str, Any]:
    video = get_collected(video_id, include_frames=True)
    if not video:
        raise KeyError(video_id)
    if not video.get("frames"):
        extract_collected_frames(video_id, count=8)
        video = get_collected(video_id, include_frames=True)
        assert video is not None
    analysis = _deterministic_analysis(video)
    analysis["referenceVideoId"] = video_id
    analysis["safeTransferNotes"] = list(
        dict.fromkeys(
            [
                *(analysis.get("safeTransferNotes") or []),
                "只迁移抽象风格，不复用参考视频素材",
            ]
        )
    )
    stamp = now_iso()
    with db() as conn:
        current_row = conn.execute(
            "SELECT tags_json FROM collected_videos WHERE id=?",
            (video_id,),
        ).fetchone()
        tags = json_loads(current_row["tags_json"], []) if current_row else []
        tags = list(
            dict.fromkeys(
                [
                    *(
                        tag
                        for tag in tags
                        if tag not in LEGACY_DETERMINISTIC_TAGS
                    ),
                    *(analysis.get("styleTags") or []),
                    "自动分析",
                ]
            )
        )[:40]
        conn.execute(
            """
            UPDATE collected_videos
            SET analysis_json=?, analyzed_at=?, tags_json=?, updated_at=?
            WHERE id=?
            """,
            (json_dumps(analysis), stamp, json_dumps(tags), stamp, video_id),
        )
    log_activity(
        "collected",
        "analyze",
        target_id=str(video_id),
        message=f"分析参考视频风格：{video['title']}",
        meta={"source": analysis.get("source"), "tags": analysis.get("styleTags", [])},
    )
    result = get_collected(video_id, include_frames=True)
    assert result is not None
    return result


def _compact_reference(video: dict[str, Any]) -> dict[str, Any]:
    analysis = video.get("analysis") or {}
    return {
        "id": video["id"],
        "title": video["title"],
        "platform": video.get("platformLabel"),
        "sourceUrl": video.get("sourceUrl"),
        "duration": video.get("duration"),
        "width": video.get("width"),
        "height": video.get("height"),
        "fps": video.get("fps"),
        "tags": video.get("tags", []),
        "analysis": analysis,
    }


def prepare_reference_context(
    text: str,
    callback: ReferenceEventCallback | None = None,
) -> dict[str, Any]:
    urls = [
        url
        for url in extract_urls(text or "")
        if _is_reference_candidate(url)
    ]
    if not urls:
        return {"videos": [], "warnings": []}
    videos: list[dict[str, Any]] = []
    warnings: list[str] = []
    for url in urls[:4]:
        try:
            video = _find_existing(url)
            if not video:
                _emit(callback, "reference.enqueued", f"加入参考视频下载：{url}", {"url": url})
                jobs = download_manager.enqueue([url])
                if not jobs:
                    raise RuntimeError("未能创建下载任务")
                video = _wait_for_download(jobs[0]["id"], callback)
            video = _ensure_auto_tags(video)
            if not video.get("analysis") or video.get("analysis", {}).get("version") != ANALYSIS_VERSION:
                _emit(
                    callback,
                    "reference.analyzing",
                    f"分析参考视频：{video['title']}",
                    {"videoId": video["id"]},
                )
                video = analyze_reference_video(video["id"])
            videos.append(_compact_reference(video))
        except Exception as exc:
            warning = str(exc)[:500]
            warnings.append(warning)
            _emit(
                callback,
                "reference.failed",
                warning,
                {"url": url},
            )
    return {"videos": videos, "warnings": warnings}
