from __future__ import annotations

import json
import os
import threading
from typing import Any

import httpx

from .base import (
    CreativeAgentProvider,
    ProviderCapabilities,
    ProviderCancelled,
    ProviderDescriptor,
    ProviderEventCallback,
    ProviderModel,
    ProviderTurnResult,
)


class OpenAICompatibleProvider(CreativeAgentProvider):
    def __init__(
        self,
        config: dict[str, Any] | None = None,
        *,
        provider_id: str = "openai-compatible",
        label: str = "VLM API",
    ) -> None:
        config = config or {
            "baseUrl": os.environ.get("PMH_VLM_BASE_URL", "").strip(),
            "apiKey": os.environ.get("PMH_VLM_API_KEY", "").strip(),
            "models": [
                item.strip()
                for item in os.environ.get("PMH_VLM_MODELS", os.environ.get("PMH_VLM_MODEL", "")).split(",")
                if item.strip()
            ],
            "defaultModel": os.environ.get("PMH_VLM_MODEL", "").strip(),
            "customHeaders": {},
        }
        self.base_url = str(config.get("baseUrl") or "").strip().rstrip("/")
        self.api_key = str(config.get("apiKey") or "").strip()
        self.custom_headers = (
            config.get("customHeaders")
            if isinstance(config.get("customHeaders"), dict)
            else {}
        )
        models = [
            str(item).strip()
            for item in config.get("models") or []
            if str(item).strip()
        ]
        default_model = str(config.get("defaultModel") or "").strip()
        if default_model and default_model not in models:
            models.insert(0, default_model)
        if not models:
            models.append("unconfigured")
        available = bool(self.base_url and models != ["unconfigured"])
        self.descriptor = ProviderDescriptor(
            id=provider_id,
            label=label,
            provider_type="api",
            available=available,
            authenticated=bool(self.api_key),
            status="ready" if available else "not_configured",
            detail=(
                self.base_url
                if available
                else "尚未配置 VLM API"
            ),
            models=tuple(
                ProviderModel(
                    id=model,
                    label=model if model != "unconfigured" else "未配置模型",
                    is_default=model == (default_model or models[0]),
                    capabilities={"vision": True, "structuredOutput": True},
                )
                for model in models
            ),
            capabilities=ProviderCapabilities(
                streaming=False,
                vision=True,
                native_tools=False,
                structured_output=True,
                resumable_session=False,
                image_inputs=True,
                long_context=True,
                local_files=False,
                cancellable=False,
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
        del provider_session_id
        if not self.descriptor.available:
            raise RuntimeError("VLM API Provider 未配置")
        on_event(
            {
                "type": "provider.status",
                "seq": 1,
                "payload": {"message": "正在请求 VLM API"},
            }
        )
        endpoint = (
            self.base_url
            if self.base_url.endswith("/chat/completions")
            else f"{self.base_url}/chat/completions"
        )
        messages = [
            {
                "role": "system",
                "content": (
                    "你是 Personal Motion Hub 的动效创作 Agent。"
                    "只返回符合指定 JSON Schema 的对象。"
                    "不得编造素材 ID；信息不足时集中提问。"
                    "不得编造上下文中不存在的精确色值、字体或素材 ID；"
                    "涉及具体视觉参数时必须以工具结果和上下文为准。"
                    "可先返回 responseType=tool_requests 请求白名单素材工具，"
                    "工具结果会继续传入；最终返回 responseType=creative_plan。"
                ),
            },
            {
                "role": "user",
                "content": json.dumps(
                    {"context": context, "message": user_text},
                    ensure_ascii=False,
                ),
            },
        ]
        body: dict[str, Any] = {
            "model": model_id or self.descriptor.models[0].id,
            "messages": messages,
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
        }
        headers = {
            str(key): str(value)
            for key, value in self.custom_headers.items()
        }
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        headers["Content-Type"] = "application/json"
        with httpx.Client(timeout=httpx.Timeout(300.0, connect=20.0)) as client:
            response = client.post(endpoint, headers=headers, json=body)
            response.raise_for_status()
            payload = response.json()
        if cancel_event and cancel_event.is_set():
            raise ProviderCancelled("VLM API 回合已取消")
        choices = payload.get("choices") or []
        content = (
            choices[0].get("message", {}).get("content")
            if choices
            else None
        )
        if not isinstance(content, str) or not content.strip():
            raise RuntimeError("VLM API 未返回有效消息")
        on_event(
            {
                "type": "agent.message",
                "seq": 2,
                "payload": {"text": content},
            }
        )
        return ProviderTurnResult(
            text=content,
            usage=payload.get("usage") if isinstance(payload.get("usage"), dict) else {},
            metadata={"endpoint": endpoint},
        )
