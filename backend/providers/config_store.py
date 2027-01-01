from __future__ import annotations

import os
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

from ..config import DB_PATH
from ..db import db, get_setting, set_setting


PROVIDERS_KEY = "agent_providers"
DEFAULTS_KEY = "agent_defaults"
MUSIC_KEY = "music_generation"


def _environment_vlm_models() -> list[str]:
    values = [
        item.strip()
        for item in os.environ.get("PMH_VLM_MODELS", "").split(",")
        if item.strip()
    ]
    configured = os.environ.get("PMH_VLM_MODEL", "").strip()
    if configured:
        values.insert(0, configured)
    return list(dict.fromkeys(values))


@lru_cache(maxsize=1)
def codex_cli_name() -> str:
    """Keep the installed CLI identifier separate from the Codex display name."""
    if DB_PATH.is_file():
        with db() as conn:
            providers = get_setting(conn, PROVIDERS_KEY, [])
        for item in providers if isinstance(providers, list) else ():
            if not isinstance(item, dict) or not item.get("builtin"):
                continue
            name = str(item.get("kind") or "")
            if name == item.get("id") and re.fullmatch(r"[a-z0-9_-]*codex", name):
                return name

    # A new Hub database can still have an existing local model catalog.
    clients = [
        folder.name[1:] for folder in Path.home().glob(".*codex")
        if re.fullmatch(r"\.[a-z0-9_-]+codex", folder.name)
        and (folder / "tcli" / "models.json").is_file()
    ]
    return clients[0] if len(clients) == 1 else "codex"


def codex_setting(key: str) -> str:
    for name in dict.fromkeys((codex_cli_name(), "codex")):
        value = os.environ.get(f"PMH_{name.upper()}_{key}", "").strip()
        if value:
            return value
    return ""


def default_codex_home(command: str = "") -> str:
    name = Path(command).name.lower().removesuffix(".exe")
    client = "codex" if name == "codex" else codex_cli_name()
    return codex_setting("HOME") or os.environ.get("CODEX_HOME", "").strip() or f"~/.{client}"


def codex_home_path(config: dict[str, Any]) -> Path:
    home = str(config.get("home") or "").strip() or default_codex_home(config.get("command") or "")
    return Path(home).expanduser()


def default_provider_configs() -> list[dict[str, Any]]:
    cli_name = codex_cli_name()
    return [
        {
            "id": cli_name,
            "kind": cli_name,
            "label": "Codex CLI",
            "enabled": True,
            "builtin": True,
            "config": {
                "command": codex_setting("BIN"),
                "home": default_codex_home(),
                "autoDiscoverModels": True,
                "models": [],
                "defaultModel": "",
                "extraModels": [
                    item.strip()
                    for item in codex_setting("MODELS").split(",")
                    if item.strip()
                ],
            },
        },
        {
            "id": "openai-compatible",
            "kind": "openai-compatible",
            "label": "VLM API",
            "enabled": bool(
                os.environ.get("PMH_VLM_BASE_URL", "").strip()
                and _environment_vlm_models()
            ),
            "builtin": True,
            "config": {
                "baseUrl": os.environ.get("PMH_VLM_BASE_URL", "").strip(),
                "apiKey": os.environ.get("PMH_VLM_API_KEY", "").strip(),
                "models": _environment_vlm_models(),
                "defaultModel": os.environ.get("PMH_VLM_MODEL", "").strip(),
                "customHeaders": {},
            },
        },
        {
            "id": "codex-app-server",
            "kind": "codex-app-server",
            "label": "Codex App Server",
            "enabled": True,
            "builtin": True,
            "config": {
                "command": os.environ.get("PMH_CODEX_APP_SERVER_BIN", "").strip(),
                "args": [],
                "home": "",
                "modelHome": "",
                "isolatedHome": True,
                "autoDiscoverModels": True,
                "disableFeatures": None,
                "sandbox": "read-only",
                "approvalPolicy": "never",
                "timeoutSeconds": 600,
                "repairAttempts": 1,
                "models": [],
                "defaultModel": "",
            },
        },
    ]


def _normalise_model_values(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    models: list[str] = []
    for item in value:
        if isinstance(item, str):
            model_id = item.strip()
        elif isinstance(item, dict):
            model_id = str(item.get("id") or item.get("name") or "").strip()
        else:
            model_id = ""
        if model_id:
            models.append(model_id)
    return list(dict.fromkeys(models))


def _normalise_config(kind: str, payload: dict[str, Any]) -> dict[str, Any]:
    models = _normalise_model_values(payload.get("models"))
    default_model = str(payload.get("defaultModel") or "").strip()
    if default_model and default_model not in models:
        models.insert(0, default_model)
    if not default_model and models:
        default_model = models[0]
    if kind in {"codex", codex_cli_name()}:
        return {
            "command": str(payload.get("command") or "").strip(),
            "home": str(payload.get("home") or "").strip() or default_codex_home(),
            "autoDiscoverModels": bool(payload.get("autoDiscoverModels", True)),
            "models": models,
            "defaultModel": default_model,
            "extraModels": _normalise_model_values(payload.get("extraModels")),
        }
    if kind == "openai-compatible":
        headers = payload.get("customHeaders")
        if not isinstance(headers, dict):
            headers = {}
        return {
            "baseUrl": str(payload.get("baseUrl") or "").strip().rstrip("/"),
            "apiKey": str(payload.get("apiKey") or "").strip(),
            "models": models,
            "defaultModel": default_model,
            "customHeaders": {
                str(key).strip(): str(value)
                for key, value in headers.items()
                if str(key).strip()
            },
        }
    if kind == "generic-cli":
        args = payload.get("args")
        if not isinstance(args, list):
            args = []
        return {
            "command": str(payload.get("command") or "").strip(),
            "args": [str(item) for item in args if str(item).strip()],
            "promptMode": (
                payload.get("promptMode")
                if payload.get("promptMode") in {"stdin", "arg"}
                else "stdin"
            ),
            "outputFormat": (
                payload.get("outputFormat")
                if payload.get("outputFormat") in {"text", "jsonl"}
                else "text"
            ),
            "models": models,
            "defaultModel": default_model or "default",
        }
    if kind == "codex-app-server":
        args = payload.get("args")
        if not isinstance(args, list):
            args = []
        disable = payload.get("disableFeatures")
        if not isinstance(disable, list):
            disable = None
        try:
            timeout = int(payload.get("timeoutSeconds") or 600)
        except (TypeError, ValueError):
            timeout = 600
        try:
            repair = int(payload.get("repairAttempts", 1))
        except (TypeError, ValueError):
            repair = 1
        return {
            "command": str(payload.get("command") or "").strip(),
            "args": [str(item) for item in args if str(item).strip()],
            "home": str(payload.get("home") or "").strip(),
            "modelHome": str(payload.get("modelHome") or "").strip(),
            "isolatedHome": bool(payload.get("isolatedHome", True)),
            "autoDiscoverModels": bool(payload.get("autoDiscoverModels", True)),
            "disableFeatures": (
                [str(item).strip() for item in disable if str(item).strip()]
                if disable is not None
                else None
            ),
            "sandbox": (
                str(payload.get("sandbox"))
                if payload.get("sandbox") in {"read-only", "workspace-write", "danger-full-access"}
                else "read-only"
            ),
            "approvalPolicy": (
                str(payload.get("approvalPolicy"))
                if payload.get("approvalPolicy") in {"never", "on-request", "untrusted"}
                else "never"
            ),
            "timeoutSeconds": min(1800, max(30, timeout)),
            "repairAttempts": min(2, max(0, repair)),
            "models": models,
            "defaultModel": default_model or "default",
        }
    raise ValueError("不支持的 Provider 类型")


def load_provider_configs() -> list[dict[str, Any]]:
    with db() as conn:
        stored = get_setting(conn, PROVIDERS_KEY, None)
    if not isinstance(stored, list) or not stored:
        return default_provider_configs()

    defaults = {item["id"]: item for item in default_provider_configs()}
    cli_name = codex_cli_name()
    items: list[dict[str, Any]] = []
    found: set[str] = set()
    for item in stored:
        if not isinstance(item, dict):
            continue
        provider_id = str(item.get("id") or "").strip()
        kind = str(item.get("kind") or "").strip()
        if not provider_id or kind not in {
            cli_name,
            "openai-compatible",
            "generic-cli",
            "codex-app-server",
        }:
            continue
        fallback = defaults.get(provider_id, {})
        config = dict(fallback.get("config") or {})
        config.update(item.get("config") if isinstance(item.get("config"), dict) else {})
        items.append(
            {
                "id": provider_id,
                "kind": kind,
                "label": str(item.get("label") or fallback.get("label") or provider_id)[:80],
                "enabled": bool(item.get("enabled", True)),
                "builtin": bool(fallback.get("builtin", False)),
                "config": _normalise_config(kind, config),
            }
        )
        found.add(provider_id)
    for provider_id, item in defaults.items():
        if provider_id not in found:
            items.append(item)
    return sorted(
        items,
        key=lambda item: (
            {cli_name: 0, "openai-compatible": 1}.get(item["id"], 2),
            item["label"],
        ),
    )


def save_provider_config(payload: dict[str, Any]) -> dict[str, Any]:
    provider_id = str(payload.get("id") or "").strip()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,63}", provider_id):
        raise ValueError("Provider ID 只能包含小写字母、数字和连字符")
    kind = str(payload.get("kind") or "").strip()
    config_payload = payload.get("config")
    if not isinstance(config_payload, dict):
        raise ValueError("Provider 配置无效")

    items = load_provider_configs()
    current = next((item for item in items if item["id"] == provider_id), None)
    merged = dict(current.get("config") or {}) if current else {}
    merged.update(config_payload)
    if (
        kind == "openai-compatible"
        and not str(config_payload.get("apiKey") or "").strip()
        and current
    ):
        merged["apiKey"] = current.get("config", {}).get("apiKey", "")

    item = {
        "id": provider_id,
        "kind": kind,
        "label": str(payload.get("label") or current.get("label") if current else payload.get("label") or provider_id)[:80],
        "enabled": bool(payload.get("enabled", True)),
        "builtin": bool(current.get("builtin", False)) if current else False,
        "config": _normalise_config(kind, merged),
    }
    next_items = [old for old in items if old["id"] != provider_id]
    next_items.append(item)
    with db() as conn:
        set_setting(conn, PROVIDERS_KEY, next_items)
    return item


def create_provider_config(payload: dict[str, Any]) -> dict[str, Any]:
    provider_id = str(payload.get("id") or "").strip().lower()
    if not provider_id:
        label = str(payload.get("label") or "agent").strip().lower()
        slug = re.sub(r"[^a-z0-9]+", "-", label).strip("-") or "agent"
        provider_id = f"{slug}-{os.urandom(2).hex()}"
    return save_provider_config({**payload, "id": provider_id})


def delete_provider_config(provider_id: str) -> bool:
    items = load_provider_configs()
    current = next((item for item in items if item["id"] == provider_id), None)
    if not current:
        return False
    if current.get("builtin"):
        raise ValueError("内置 Provider 不能删除，可将它禁用")
    with db() as conn:
        set_setting(
            conn,
            PROVIDERS_KEY,
            [item for item in items if item["id"] != provider_id],
        )
        defaults = get_setting(conn, DEFAULTS_KEY, {}) or {}
        if defaults.get("providerId") == provider_id:
            defaults["providerId"] = ""
            defaults["modelId"] = ""
            set_setting(conn, DEFAULTS_KEY, defaults)
    return True


def public_provider_configs() -> list[dict[str, Any]]:
    public: list[dict[str, Any]] = []
    for item in load_provider_configs():
        config = dict(item.get("config") or {})
        if item["kind"] == "openai-compatible":
            config["hasApiKey"] = bool(config.pop("apiKey", ""))
        public.append({**item, "config": config})
    return public


def agent_defaults() -> dict[str, Any]:
    with db() as conn:
        value = get_setting(conn, DEFAULTS_KEY, {}) or {}
    return {
        "providerId": str(value.get("providerId") or ""),
        "modelId": str(value.get("modelId") or ""),
        "aspectRatio": str(value.get("aspectRatio") or "16:9"),
        "resolution": str(value.get("resolution") or "1080p"),
        "fps": int(value.get("fps") or 30),
        "durationSeconds": int(value.get("durationSeconds") or 15),
    }


def music_generation_config(*, public: bool = False) -> dict[str, Any]:
    with db() as conn:
        stored = get_setting(conn, MUSIC_KEY, None)
    value = stored if isinstance(stored, dict) else {
        "endpoint": os.environ.get("PMH_MUSIC_ENDPOINT", "").strip(),
        "model": os.environ.get("PMH_MUSIC_MODEL", "").strip(),
        "apiKey": os.environ.get("PMH_MUSIC_API_KEY", "").strip(),
        "timeoutSeconds": 300,
    }
    config = {
        "endpoint": str(value.get("endpoint") or "").strip(),
        "model": str(value.get("model") or "").strip(),
        "apiKey": str(value.get("apiKey") or "").strip(),
        "timeoutSeconds": int(value.get("timeoutSeconds") or 300),
    }
    if public:
        return {
            "endpoint": config["endpoint"],
            "model": config["model"],
            "hasApiKey": bool(config["apiKey"]),
            "timeoutSeconds": config["timeoutSeconds"],
            "configured": bool(config["endpoint"] and config["model"]),
        }
    return config


def save_music_generation_config(payload: dict[str, Any]) -> dict[str, Any]:
    current = music_generation_config()
    api_key = str(payload.get("apiKey") or "").strip() or current["apiKey"]
    endpoint = str(payload.get("endpoint") or "").strip()
    model = str(payload.get("model") or "").strip()
    try:
        timeout = int(payload.get("timeoutSeconds") or 300)
    except (TypeError, ValueError) as exc:
        raise ValueError("音乐生成超时时间无效") from exc
    value = {
        "endpoint": endpoint,
        "model": model,
        "apiKey": api_key,
        "timeoutSeconds": min(900, max(30, timeout)),
    }
    with db() as conn:
        set_setting(conn, MUSIC_KEY, value)
    return music_generation_config(public=True)


def save_agent_defaults(payload: dict[str, Any]) -> dict[str, Any]:
    aspect_ratio = str(payload.get("aspectRatio") or "16:9")
    if aspect_ratio not in {"16:9", "9:16", "1:1"}:
        raise ValueError("无效画幅")
    resolution = str(payload.get("resolution") or "1080p")
    if resolution not in {"720p", "1080p", "1440p", "4K"}:
        raise ValueError("无效分辨率")
    try:
        fps = int(payload.get("fps") or 30)
        duration = int(payload.get("durationSeconds") or 15)
    except (TypeError, ValueError) as exc:
        raise ValueError("帧率或时长无效") from exc
    if fps not in {24, 25, 30, 50, 60}:
        raise ValueError("无效帧率")
    if not 8 <= duration <= 300:
        raise ValueError("时长需在 8–300 秒之间")
    value = {
        "providerId": str(payload.get("providerId") or "").strip(),
        "modelId": str(payload.get("modelId") or "").strip(),
        "aspectRatio": aspect_ratio,
        "resolution": resolution,
        "fps": fps,
        "durationSeconds": duration,
    }
    with db() as conn:
        set_setting(conn, DEFAULTS_KEY, value)
    return value
