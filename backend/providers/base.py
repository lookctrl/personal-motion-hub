from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
import threading
from typing import Any, Callable


ProviderEventCallback = Callable[[dict[str, Any]], None]


class ProviderCancelled(RuntimeError):
    """Raised when a running provider turn is cancelled by the user."""


@dataclass(frozen=True)
class ProviderCapabilities:
    streaming: bool = False
    vision: bool = False
    native_tools: bool = False
    structured_output: bool = False
    resumable_session: bool = False
    image_inputs: bool = False
    long_context: bool = False
    local_files: bool = False
    cancellable: bool = False

    def as_dict(self) -> dict[str, bool]:
        return {
            "streaming": self.streaming,
            "vision": self.vision,
            "nativeTools": self.native_tools,
            "structuredOutput": self.structured_output,
            "resumableSession": self.resumable_session,
            "imageInputs": self.image_inputs,
            "longContext": self.long_context,
            "localFiles": self.local_files,
            "cancellable": self.cancellable,
        }


@dataclass(frozen=True)
class ProviderModel:
    id: str
    label: str
    is_default: bool = False
    capabilities: dict[str, bool] = field(default_factory=dict)
    description: str = ""
    context_window: int | None = None
    # None means the source had no metadata. An empty tuple explicitly disables the selector.
    reasoning_efforts: tuple[str, ...] | None = None
    default_effort: str = ""

    def as_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "label": self.label,
            "isDefault": self.is_default,
            "capabilities": self.capabilities,
            "description": self.description,
            "contextWindow": self.context_window,
        }


@dataclass(frozen=True)
class ProviderDescriptor:
    id: str
    label: str
    provider_type: str
    available: bool
    authenticated: bool
    status: str
    models: tuple[ProviderModel, ...]
    capabilities: ProviderCapabilities
    detail: str = ""

    def as_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "label": self.label,
            "type": self.provider_type,
            "available": self.available,
            "authenticated": self.authenticated,
            "status": self.status,
            "detail": self.detail,
            "models": [model.as_dict() for model in self.models],
            "capabilities": self.capabilities.as_dict(),
        }


@dataclass
class ProviderTurnResult:
    text: str
    provider_session_id: str | None = None
    usage: dict[str, Any] = field(default_factory=dict)
    metadata: dict[str, Any] = field(default_factory=dict)


class CreativeAgentProvider(ABC):
    descriptor: ProviderDescriptor

    @abstractmethod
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
        raise NotImplementedError
