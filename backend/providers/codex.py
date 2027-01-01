from __future__ import annotations

import json
import os
import queue
import re
import shutil
import subprocess
import tempfile
import threading
import tomllib
from functools import lru_cache
from pathlib import Path
from typing import Any

from ..config import ROOT
from .base import (
    CreativeAgentProvider,
    ProviderCapabilities,
    ProviderCancelled,
    ProviderDescriptor,
    ProviderEventCallback,
    ProviderModel,
    ProviderTurnResult,
)
from .config_store import codex_cli_name, codex_home_path, codex_setting
from .schema import CREATIVE_TURN_SCHEMA


DEFAULT_CODEX_PATHS = (
    Path("/Applications/Codex.app/Contents/Resources/codex"),
    Path("/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"),
)


def find_codex_executable(configured_path: str = "", *, app_server: bool = False) -> Path | None:
    """Use the selected connection when set, otherwise look for an installed Codex CLI."""
    def executable(path: Path) -> bool:
        return path.is_file() and os.access(path, os.X_OK)

    if configured_path.strip():
        path = Path(configured_path.strip()).expanduser()
        return path if executable(path) else None
    server = os.environ.get("PMH_CODEX_APP_SERVER_BIN", "").strip() if app_server else ""
    for value in (server, codex_setting("BIN")):
        if value and executable(path := Path(value).expanduser()):
            return path
    client = codex_cli_name()
    for name in dict.fromkeys((client, "codex")):
        discovered = shutil.which(name)
        if discovered:
            return Path(discovered)
    if client != "codex":
        app = Path("/Applications") / f"{client}.app" / "Contents/MacOS" / client
        if executable(app):
            return app
    return next((path for path in DEFAULT_CODEX_PATHS if executable(path)), None)


def codex_home_env(home: Path) -> dict[str, str]:
    """The CLI and its app server must see the same home as model discovery."""
    return {"CODEX_HOME": str(home), f"{codex_cli_name().upper()}_HOME": str(home)}


def _codex_config(home: Path) -> dict[str, Any]:
    path = home / "config.toml"
    if not path.is_file():
        return {}
    try:
        with path.open("rb") as handle:
            return tomllib.load(handle)
    except (OSError, tomllib.TOMLDecodeError):
        return {}


@lru_cache(maxsize=8)
def _read_json_cached(path_text: str, mtime_ns: int, size: int) -> dict[str, Any]:
    del mtime_ns, size
    path = Path(path_text)
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    return value if isinstance(value, dict) else {}


def _read_json(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        stat = path.stat()
    except OSError:
        return {}
    return _read_json_cached(str(path), stat.st_mtime_ns, stat.st_size)


def reasoning_efforts(raw: Any) -> tuple[str, ...] | None:
    """Preserve the model's order and wire values across local and app-server catalogs."""
    if not isinstance(raw, list):
        return None
    levels: dict[str, None] = {}
    for item in raw:
        if isinstance(item, dict):
            item = item.get("reasoningEffort") or item.get("effort")
        if isinstance(item, str) and re.fullmatch(r"[\w-]{1,32}", item.strip()):
            levels[item.strip()] = None
    return tuple(levels)


def _models(config: dict[str, Any]) -> tuple[ProviderModel, ...]:
    home = codex_home_path(config)
    runtime_config = _codex_config(home)
    configured_default = str(
        config.get("defaultModel") or runtime_config.get("model") or ""
    ).strip()
    metadata: dict[str, dict[str, Any]] = {}
    ordered: list[str] = []

    def add(
        model_id: str,
        *,
        label: str = "",
        description: str = "",
        context_window: int | None = None,
        vision: bool | None = None,
        tools: bool | None = None,
        reasoning: bool | None = None,
        efforts: tuple[str, ...] | None = None,
        default_effort: str | None = None,
    ) -> None:
        clean = model_id.strip()
        if not clean:
            return
        if clean not in metadata:
            ordered.append(clean)
            metadata[clean] = {}
        entry = metadata[clean]
        if label:
            entry["label"] = label
        if description:
            entry["description"] = description
        if context_window:
            entry["contextWindow"] = context_window
        if vision is not None:
            entry["vision"] = vision
        if tools is not None:
            entry["tools"] = tools
        if reasoning is not None:
            entry["reasoning"] = reasoning
        if efforts is not None:
            entry["efforts"] = efforts
            entry["reasoning"] = bool(efforts)
        if default_effort:
            entry["defaultEffort"] = default_effort

    if configured_default:
        add(configured_default)
    for item in config.get("models") or []:
        add(str(item))
    for item in config.get("extraModels") or []:
        add(str(item))
    for item in codex_setting("MODELS").split(","):
        add(item)

    if config.get("autoDiscoverModels", True):
        runtime_models = _read_json(home / "tcli" / "models.json").get("models")
        if isinstance(runtime_models, list):
            for item in runtime_models:
                if not isinstance(item, dict):
                    continue
                spec = item.get("reasoning")
                spec = spec if isinstance(spec, dict) else {}
                add(
                    str(item.get("id") or item.get("name") or ""),
                    label=str(item.get("name") or item.get("id") or ""),
                    context_window=int(item.get("maxInputTokens") or 0) or None,
                    vision=bool(item.get("supportsImages", False)),
                    tools=bool(item.get("supportsToolCall", False)),
                    reasoning=bool(item.get("supportsReasoning", False)),
                    efforts=() if item.get("supportsReasoning") is False else reasoning_efforts(spec.get("supportedEfforts")),
                    default_effort=spec.get("defaultEffort"),
                )
        cached_models = _read_json(home / "models_cache.json").get("models")
        if isinstance(cached_models, list):
            for item in cached_models:
                if not isinstance(item, dict):
                    continue
                modalities = item.get("input_modalities")
                add(
                    str(item.get("slug") or ""),
                    label=str(item.get("display_name") or item.get("slug") or ""),
                    description=str(item.get("description") or ""),
                    context_window=int(
                        item.get("context_window")
                        or item.get("max_context_window")
                        or 0
                    ) or None,
                    vision=isinstance(modalities, list) and "image" in modalities,
                    tools=True,
                    efforts=reasoning_efforts(item.get("supported_reasoning_levels")),
                    default_effort=item.get("default_reasoning_level"),
                )

    if configured_default:
        add(configured_default)
    if not ordered:
        ordered.append("default")
    default_model = configured_default or ordered[0]
    return tuple(
        ProviderModel(
            id=value,
            label=str(metadata.get(value, {}).get("label") or ("默认模型" if value == "default" else value)),
            is_default=value == default_model,
            capabilities={
                "streaming": True,
                "vision": bool(metadata.get(value, {}).get("vision", False)),
                "nativeTools": bool(metadata.get(value, {}).get("tools", True)),
                "structuredOutput": True,
                "resumableSession": True,
                "imageInputs": bool(metadata.get(value, {}).get("vision", False)),
                "longContext": bool(metadata.get(value, {}).get("contextWindow")),
                "localFiles": True,
                "reasoning": bool(metadata.get(value, {}).get("reasoning", True)),
            },
            description=str(metadata.get(value, {}).get("description") or ""),
            context_window=metadata.get(value, {}).get("contextWindow"),
            reasoning_efforts=metadata.get(value, {}).get("efforts"),
            default_effort=metadata.get(value, {}).get("defaultEffort") or "",
        )
        for value in ordered
    )


def discover_models(config: dict[str, Any]) -> tuple[ProviderModel, ...]:
    """Public wrapper so other Codex-backed providers can reuse model discovery."""
    return _models(config)


def _find_session_id(value: Any) -> str | None:
    keys = ("thread_id", "conversation_id", "session_id")
    if isinstance(value, dict):
        for key in keys:
            item = value.get(key)
            if isinstance(item, str) and item.strip():
                return item.strip()
        for item in value.values():
            found = _find_session_id(item)
            if found:
                return found
    elif isinstance(value, list):
        for item in value:
            found = _find_session_id(item)
            if found:
                return found
    return None


def _extract_message(payload: dict[str, Any]) -> str | None:
    item = payload.get("item")
    if isinstance(item, dict) and item.get("type") in {"agent_message", "assistant_message"}:
        text = item.get("text") or item.get("content")
        if isinstance(text, str) and text.strip():
            return text.strip()
    text = payload.get("text")
    if payload.get("type") in {"message", "assistant_message"} and isinstance(text, str):
        return text.strip()
    return None


class CodexProvider(CreativeAgentProvider):
    def __init__(self, config: dict[str, Any] | None = None, *, provider_id: str = "codex") -> None:
        config = config or {}
        executable = find_codex_executable(str(config.get("command") or ""))
        models = _models(config)
        default_model = next((model.id for model in models if model.is_default), models[0].id)
        available = executable is not None
        self.executable = executable
        self.codex_home = codex_home_path(config)
        self.descriptor = ProviderDescriptor(
            id=provider_id,
            label="Codex CLI",
            provider_type="cli",
            available=available,
            authenticated=available,
            status="ready" if available else "missing",
            detail=(
                f"{executable} · 默认模型：{default_model}"
                if available
                else "未找到 Codex CLI"
            ),
            models=models,
            capabilities=ProviderCapabilities(
                streaming=True,
                vision=any(model.capabilities.get("vision") for model in models),
                native_tools=True,
                structured_output=True,
                resumable_session=True,
                image_inputs=True,
                long_context=True,
                local_files=True,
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
        if not self.executable:
            raise RuntimeError("Codex CLI 未安装或不可执行")
        prompt = (
            "你是 Personal Motion Hub 的动效创作 Agent。"
            "根据用户消息和上下文生成可审查的结构化创作方案。"
            "不要执行任意命令，不要修改数据库。只使用给定素材 ID；"
            "project.prompt 和 assistantMessage 不得编造上下文中不存在的精确色值、"
            "字体或素材 ID；涉及具体视觉参数时必须以工具结果和上下文为准。"
            "如果信息不足，在 questions 中集中提问并给出 recommendedAnswer。"
            "只有信息足够时才把 readyToPlan 设为 true。"
            "需要更多素材信息时，可以先返回 responseType=tool_requests 和 toolRequests，"
            "工具结果会作为 toolResults 继续传入；最终必须返回 responseType=creative_plan。"
            "所有输出必须严格遵守 JSON Schema。\n\n"
            f"上下文：{json.dumps(context, ensure_ascii=False)}\n\n"
            f"用户本轮消息：{user_text}"
        )
        with tempfile.TemporaryDirectory(prefix="pmh-codex-") as temp_dir:
            schema_path = Path(temp_dir) / "schema.json"
            output_path = Path(temp_dir) / "last-message.json"
            schema_path.write_text(
                json.dumps(CREATIVE_TURN_SCHEMA, ensure_ascii=False),
                encoding="utf-8",
            )
            shared_options = [
                "--json",
                "--ignore-user-config",
                "--ignore-rules",
                "--disable",
                "shell_tool",
                "--disable",
                "unified_exec",
                "--disable",
                "browser_use",
                "--disable",
                "image_generation",
                "--disable",
                "plugins",
                "--disable",
                "apps",
                "--disable",
                "hooks",
                "--disable",
                "computer_use",
                "--disable",
                "multi_agent",
                "--disable",
                "memories",
                "-c",
                'approval_policy="never"',
                "--output-schema",
                str(schema_path),
                "--output-last-message",
                str(output_path),
            ]
            if model_id and model_id != "default":
                shared_options.extend(["-m", model_id])
            if provider_session_id:
                command = [
                    str(self.executable),
                    "exec",
                    "resume",
                    *shared_options,
                    provider_session_id,
                    "-",
                ]
            else:
                command = [
                    str(self.executable),
                    "exec",
                    "--color",
                    "never",
                    *shared_options,
                    "-s",
                    "read-only",
                    "-C",
                    str(ROOT),
                    "-",
                ]
            process = subprocess.Popen(
                command,
                cwd=str(ROOT),
                env={
                    **os.environ,
                    "HOME": str(Path.home()),
                    **codex_home_env(self.codex_home),
                    "PATH": os.pathsep.join(
                        [
                            str(self.executable.parent),
                            "/opt/homebrew/bin",
                            "/usr/local/bin",
                            os.environ.get("PATH", "/usr/bin:/bin:/usr/sbin:/sbin"),
                        ]
                    ),
                },
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
            )
            if process.stdin:
                process.stdin.write(prompt)
                process.stdin.close()
            session_id = provider_session_id
            message = ""
            event_seq = 0
            raw_lines: list[str] = []
            if process.stdout is None:
                raise RuntimeError("无法读取 Codex 输出")
            output_queue: queue.Queue[str | None] = queue.Queue()

            def read_output() -> None:
                assert process.stdout is not None
                try:
                    for output_line in process.stdout:
                        output_queue.put(output_line)
                finally:
                    output_queue.put(None)

            reader = threading.Thread(
                target=read_output,
                name=f"pmh-codex-output-{process.pid}",
                daemon=True,
            )
            reader.start()
            while True:
                if cancel_event and cancel_event.is_set():
                    on_event(
                        {
                            "type": "provider.status",
                            "seq": event_seq + 1,
                            "payload": {"message": "正在停止 Codex"},
                        }
                    )
                    process.terminate()
                    try:
                        process.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait(timeout=5)
                    raise ProviderCancelled("回合已取消")
                try:
                    line = output_queue.get(timeout=0.2)
                except queue.Empty:
                    continue
                if line is None:
                    break
                raw_lines.append(line.rstrip())
                if len(raw_lines) > 160:
                    raw_lines.pop(0)
                text = line.strip()
                if not text:
                    continue
                try:
                    payload = json.loads(text)
                except json.JSONDecodeError:
                    event_seq += 1
                    on_event(
                        {
                            "type": "provider.status",
                            "seq": event_seq,
                            "payload": {"message": text[:500]},
                        }
                    )
                    continue
                session_id = _find_session_id(payload) or session_id
                extracted = _extract_message(payload)
                if extracted:
                    message = extracted
                event_seq += 1
                on_event(
                    {
                        "type": str(payload.get("type") or "provider.event"),
                        "seq": event_seq,
                        "payload": payload,
                    }
                )
            code = process.wait()
            if code != 0:
                detail = "\n".join(raw_lines[-20:]) or "Codex 执行失败"
                raise RuntimeError(detail[-2000:])
            if output_path.is_file():
                message = output_path.read_text(encoding="utf-8").strip() or message
            if not message:
                raise RuntimeError("Codex 未返回最终消息")
            return ProviderTurnResult(
                text=message,
                provider_session_id=session_id,
                metadata={"executable": str(self.executable)},
            )
