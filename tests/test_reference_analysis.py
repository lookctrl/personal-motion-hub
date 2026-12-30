import shutil
import subprocess
import uuid

import pytest

from backend.config import COLLECTED_FRAME_DIR
from backend.db import db, now_iso
from backend.services.reference_analysis import analyze_reference_video
from backend.services.studio import build_plan


def test_reference_video_analysis_and_abstract_style_transfer(tmp_path):
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        pytest.skip("ffmpeg unavailable")
    video_path = tmp_path / "reference.mp4"
    result = subprocess.run(
        [
            ffmpeg,
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "color=c=#d14f38:s=320x568:d=2",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            str(video_path),
        ],
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    if result.returncode != 0:
        pytest.skip(f"unable to create test video: {result.stderr[-200:]}")
    stamp = now_iso()
    with db() as conn:
        cursor = conn.execute(
            """
            INSERT INTO collected_videos(
              dedupe_key, platform, platform_label, video_id, source_url, canonical_url,
              title, author, description, duration, width, height, fps, filesize,
              local_path, proxy_path, cover_path, tags_json, notes, raw_meta_json,
              created_at, updated_at
            ) VALUES (?, 'generic', '测试', ?, ?, ?, ?, 'PMH', '', 2, 320, 568, 24,
              ?, ?, ?, NULL, '["测试","horizontal","mid-tone"]', '', '{}', ?, ?)
            """,
            (
                f"test:{uuid.uuid4().hex}",
                uuid.uuid4().hex,
                "https://example.com/reference",
                "https://example.com/reference",
                "本地参考视频",
                video_path.stat().st_size,
                str(video_path),
                str(video_path),
                stamp,
                stamp,
            ),
        )
        video_id = int(cursor.lastrowid)
    try:
        analyzed = analyze_reference_video(video_id)
        analysis = analyzed["analysis"]
        assert analysis["source"] == "deterministic"
        assert analysis["visualStyle"]
        assert analysis["palette"]
        assert analysis["safeTransferNotes"]
        assert analysis["shotCount"] >= 1
        assert isinstance(analysis["cutTimestamps"], list)
        assert analysis["pacing"]
        assert "镜头" in analysis["pacing"]
        assert "构图" in analysis["visualStyle"]
        assert "参考帧" in analysis["typography"]
        assert "horizontal" not in analyzed["tags"]
        assert "mid-tone" not in analyzed["tags"]
        assert analyzed["analyzedAt"]

        _, plan = build_plan(
            {
                "prompt": "参考这条视频的构图和色彩，做一条 8 秒产品发布动效。",
                "durationSeconds": 8,
                "referenceVideoIds": [video_id],
                "referenceStyleSummary": analysis["visualStyle"],
            }
        )
        assert plan["referenceVideos"][0]["id"] == video_id
        assert plan["referenceStyleSummary"].startswith("参考视频抽象风格：")
        assert analysis["visualStyle"] in plan["referenceStyleSummary"]
        assert analysis["pacing"] in plan["referenceStyleSummary"]
        assert any("抽象风格" in warning for warning in plan["warnings"])
    finally:
        with db() as conn:
            conn.execute("DELETE FROM collected_videos WHERE id=?", (video_id,))
        shutil.rmtree(COLLECTED_FRAME_DIR / str(video_id), ignore_errors=True)
