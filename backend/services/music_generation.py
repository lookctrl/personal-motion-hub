from __future__ import annotations

import base64
import mimetypes
import uuid
from pathlib import Path
from typing import Any

import httpx

from ..config import BGM_TMP_DIR
from ..providers.config_store import music_generation_config
from .activity import log_activity
from .background_music import create_background_music


MAX_GENERATED_AUDIO_BYTES = 80 * 1024 * 1024


def _audio_url_from_payload(payload: Any) -> str | None:
    if not isinstance(payload, dict):
        return None
    for key in ("audio_url", "url", "output_url"):
        value = payload.get(key)
        if isinstance(value, str) and value.startswith(("http://", "https://")):
            return value
    data = payload.get("data")
    if isinstance(data, list):
        for item in data:
            found = _audio_url_from_payload(item)
            if found:
                return found
    if isinstance(data, dict):
        return _audio_url_from_payload(data)
    return None


def _audio_base64_from_payload(payload: Any) -> str | None:
    if not isinstance(payload, dict):
        return None
    for key in ("audio_base64", "b64_json", "audio"):
        value = payload.get(key)
        if isinstance(value, str) and len(value) > 128:
            return value
    data = payload.get("data")
    if isinstance(data, list):
        for item in data:
            found = _audio_base64_from_payload(item)
            if found:
                return found
    if isinstance(data, dict):
        return _audio_base64_from_payload(data)
    return None


def _write_response_audio(
    response: httpx.Response,
    destination: Path,
) -> Path:
    content_type = response.headers.get("content-type", "").split(";", 1)[0].lower()
    if content_type.startswith("audio/") or content_type in {
        "application/octet-stream",
        "binary/octet-stream",
    }:
        suffix = mimetypes.guess_extension(content_type) or ".mp3"
        target = destination.with_suffix(suffix)
        total = 0
        with target.open("wb") as handle:
            for chunk in response.iter_bytes(1024 * 1024):
                total += len(chunk)
                if total > MAX_GENERATED_AUDIO_BYTES:
                    target.unlink(missing_ok=True)
                    raise ValueError("AI 音乐文件超过 80 MB")
                handle.write(chunk)
        return target
    payload = response.json()
    audio_url = _audio_url_from_payload(payload)
    if audio_url:
        with httpx.Client(
            follow_redirects=True,
            timeout=httpx.Timeout(180.0, connect=20.0),
        ) as client:
            with client.stream("GET", audio_url) as audio_response:
                audio_response.raise_for_status()
                return _write_response_audio(audio_response, destination)
    audio_base64 = _audio_base64_from_payload(payload)
    if audio_base64:
        try:
            data = base64.b64decode(audio_base64)
        except ValueError as exc:
            raise ValueError("音乐 API 返回的 Base64 音频无效") from exc
        if len(data) > MAX_GENERATED_AUDIO_BYTES:
            raise ValueError("AI 音乐文件超过 80 MB")
        target = destination.with_suffix(".mp3")
        target.write_bytes(data)
        return target
    raise ValueError("音乐 API 未返回音频、音频 URL 或 Base64 音频")


def generate_background_music(
    *,
    confirmed_by_user: bool,
    prompt: str,
    duration_seconds: int,
    title: str = "",
    tags: list[str] | None = None,
) -> dict[str, Any]:
    if not confirmed_by_user:
        raise ValueError("AI 生成背景音乐需要用户明确确认")
    clean_prompt = prompt.strip()
    if not clean_prompt:
        raise ValueError("请描述需要的背景音乐")
    duration = min(300, max(8, int(duration_seconds)))
    config = music_generation_config()
    if not config.get("endpoint") or not config.get("model"):
        raise ValueError("请先在设置中配置 AI 音乐生成 Endpoint 和模型")
    headers = {"Content-Type": "application/json"}
    if config.get("apiKey"):
        headers["Authorization"] = f"Bearer {config['apiKey']}"
    body = {
        "model": config["model"],
        "prompt": clean_prompt,
        "duration": duration,
        "duration_seconds": duration,
        "response_format": "audio",
    }
    BGM_TMP_DIR.mkdir(parents=True, exist_ok=True)
    temporary = BGM_TMP_DIR / f"generated-{uuid.uuid4().hex}.part"
    try:
        with httpx.Client(
            timeout=httpx.Timeout(
                float(config.get("timeoutSeconds") or 300),
                connect=20.0,
            )
        ) as client:
            with client.stream(
                "POST",
                str(config["endpoint"]),
                headers=headers,
                json=body,
            ) as response:
                response.raise_for_status()
                audio_path = _write_response_audio(response, temporary)
        item = create_background_music(
            audio_path,
            original_name=audio_path.name,
            title=title or clean_prompt[:80],
            artist="AI generated",
            origin="generated",
            library_status="pending",
            tags=["AI生成", *(tags or [])],
            notes=clean_prompt,
        )
        log_activity(
            "bgm",
            "generate",
            target_id=item["id"],
            message=f"AI 生成背景音乐：{item['title']}",
            meta={"duration": duration, "providerModel": config["model"]},
        )
        return item
    finally:
        for path in BGM_TMP_DIR.glob(f"{temporary.stem}*"):
            path.unlink(missing_ok=True)
