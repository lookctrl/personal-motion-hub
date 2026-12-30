from __future__ import annotations

import json
import re
import threading
from typing import Any

from .base import (
    CreativeAgentProvider,
    ProviderCapabilities,
    ProviderCancelled,
    ProviderDescriptor,
    ProviderEventCallback,
    ProviderModel,
    ProviderTurnResult,
)


def _duration(text: str) -> int:
    minute = re.search(r"(\d+)\s*分钟", text)
    if minute:
        return min(300, max(8, int(minute.group(1)) * 60))
    second = re.search(r"(\d+)\s*秒", text)
    if second:
        return min(300, max(8, int(second.group(1))))
    return 15


class MockCreativeProvider(CreativeAgentProvider):
    def __init__(self) -> None:
        self.descriptor = ProviderDescriptor(
            id="mock",
            label="本地规则模拟",
            provider_type="mock",
            available=True,
            authenticated=True,
            status="ready",
            detail="用于联调 Provider 和会话界面，不调用外部模型",
            models=(
                ProviderModel(
                    id="deterministic-planner",
                    label="Deterministic Planner",
                    is_default=True,
                    capabilities={
                        "structuredOutput": True,
                        "vision": False,
                        "resumableSession": True,
                    },
                ),
            ),
            capabilities=ProviderCapabilities(
                structured_output=True,
                resumable_session=True,
                cancellable=True,
            ),
        )

    def run_turn(
        self,
        *,
        user_text: str,
        context: dict[str, Any],
        model_id: str,
        provider_session_id: str | None,
        on_event: ProviderEventCallback,
        cancel_event: threading.Event | None = None,
    ) -> ProviderTurnResult:
        del model_id, provider_session_id
        if cancel_event and cancel_event.is_set():
            raise ProviderCancelled("回合已取消")
        on_event(
            {
                "type": "provider.status",
                "seq": 1,
                "payload": {"message": "正在生成本地结构化计划"},
            }
        )
        duration = _duration(user_text)
        vertical = "竖屏" in user_text or "抖音" in user_text
        recipe = (
            "data"
            if any(word in user_text for word in ("数据", "指标", "增长"))
            else "explainer"
            if any(word in user_text for word in ("知识", "讲解", "原理", "步骤"))
            else "launch"
        )
        aspect_ratio = "9:16" if vertical else "16:9"
        width, height = (1080, 1920) if vertical else (1920, 1080)
        title = re.split(r"[，,。\n]", user_text)[0][:28] or "新建动效"
        bgms = (
            context.get("assets", {}).get("bgms", [])
            if isinstance(context.get("assets"), dict)
            else []
        )
        bgm_id = ""
        if bgms and any(word in user_text.lower() for word in ("背景音乐", "配乐", "bgm", "music")):
            bgm_id = str(bgms[0].get("id") or "")
        candidate_motions = (
            context.get("assets", {}).get("candidateMotions", [])
            if isinstance(context.get("assets"), dict)
            else []
        )
        reference_motion_ids = [
            str(item.get("id"))
            for item in candidate_motions[:1]
            if item.get("id") and float(item.get("qualityScore") or 0) >= 80
        ]
        reference_videos = (
            context.get("referenceVideo", {}).get("videos", [])
            if isinstance(context.get("referenceVideo"), dict)
            else []
        )
        reference_video_ids = [
            int(item["id"])
            for item in reference_videos
            if item.get("id")
        ]
        reference_style_summary = (
            str(reference_videos[0].get("analysis", {}).get("visualStyle") or "")
            if reference_videos
            else ""
        )
        payload = {
            "responseType": "creative_plan",
            "assistantMessage": (
                "我已根据需求整理出创作方向。请先检查脚本和分镜，"
                "确认后再进入预览渲染。"
            ),
            "readyToPlan": True,
            "questions": [],
            "project": {
                "title": title,
                "prompt": user_text,
                "keyMessage": title,
                "cta": "开始创作",
                "recipeKey": recipe,
                "aspectRatio": aspect_ratio,
                "width": width,
                "height": height,
                "fps": 30,
                "durationSeconds": duration,
                "styleId": "",
                "fontId": "",
                "motionIds": [],
                "referenceMotionIds": reference_motion_ids,
                "soundId": "",
                "soundEnabled": False,
                "bgmId": bgm_id,
                "bgmEnabled": bool(bgm_id),
                "bgmVolume": 0.18,
                "referenceVideoIds": reference_video_ids,
                "referenceStyleSummary": reference_style_summary,
            },
            "script": {
                "sections": [
                    {
                        "title": "开场",
                        "narration": "",
                        "onScreenText": title,
                    },
                    {
                        "title": "核心信息",
                        "narration": "",
                        "onScreenText": "把复杂信息变成清楚的视觉节奏",
                    },
                ]
            },
            "storyboard": {
                "scenes": [
                    {
                        "sceneKind": "open",
                        "headline": title,
                        "body": "先建立清楚的视觉记忆点",
                        "durationSeconds": max(3, round(duration * 0.24, 1)),
                        "motionId": "",
                    },
                    {
                        "sceneKind": "process" if recipe == "explainer" else "feature",
                        "headline": "先规划，再渲染",
                        "body": "素材、结构和节奏都来自可检查的本地计划",
                        "durationSeconds": max(
                            3, round(duration * 0.56, 1)
                        ),
                        "motionId": "",
                    },
                    {
                        "sceneKind": "outro",
                        "headline": "开始创作",
                        "body": title,
                        "durationSeconds": max(
                            1.5, round(duration * 0.2, 1)
                        ),
                        "motionId": "",
                    },
                ]
            },
            "assumptions": context.get("assumptions", []),
            "warnings": [],
        }
        on_event(
            {
                "type": "artifact",
                "seq": 2,
                "payload": {"kind": "creative-turn", "payload": payload},
            }
        )
        return ProviderTurnResult(
            text=json.dumps(payload, ensure_ascii=False),
            provider_session_id=f"mock-{context.get('conversationId', 'local')}",
        )
