from __future__ import annotations

from .base import CreativeAgentProvider
from .codex_app_server import CodexAppServerProvider
from .config_store import load_provider_configs
from .generic_cli import GenericCLIProvider
from .mock import MockCreativeProvider
from .openai_api import OpenAICompatibleProvider
from .tcodex import TCodexProvider


def _build_providers() -> list[CreativeAgentProvider]:
    providers: list[CreativeAgentProvider] = []
    for item in load_provider_configs():
        if not item.get("enabled"):
            continue
        providers.append(build_provider(item))
    if not any(provider.descriptor.id == "mock" for provider in providers):
        providers.append(MockCreativeProvider())
    return providers


def build_provider(item: dict) -> CreativeAgentProvider:
    kind = item["kind"]
    provider_id = item["id"]
    label = item["label"]
    config = item.get("config") or {}
    if kind == "tcodex":
        return TCodexProvider(config)
    if kind == "codex-app-server":
        return CodexAppServerProvider(
            provider_id=provider_id,
            label=label,
            config=config,
        )
    if kind == "openai-compatible":
        return OpenAICompatibleProvider(
            config,
            provider_id=provider_id,
            label=label,
        )
    if kind == "generic-cli":
        return GenericCLIProvider(
            provider_id=provider_id,
            label=label,
            config=config,
        )
    raise ValueError("不支持的 Provider 类型")


def list_providers() -> list[dict]:
    return [provider.descriptor.as_dict() for provider in _build_providers()]


def get_provider(provider_id: str) -> CreativeAgentProvider:
    mapping = {provider.descriptor.id: provider for provider in _build_providers()}
    provider = mapping.get(provider_id)
    if not provider:
        raise KeyError(provider_id)
    return provider
