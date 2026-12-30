from __future__ import annotations

import json
import os
import queue
import shutil
import signal
import subprocess
import threading
import time
from collections import deque
from pathlib import Path
from typing import Any, Callable

from ..config import ROOT
from ..services.agent_tools import TOOL_SPECS, execute_agent_tool
from .base import (
    CreativeAgentProvider,
    ProviderCancelled,
    ProviderCapabilities,
    ProviderDescriptor,
    ProviderEventCallback,
    ProviderModel,
    ProviderTurnResult,
)
from .schema import CREATIVE_PLAN_SCHEMA
from .tcodex import discover_models


CLIENT_NAME = "personal-motion-hub"
CLIENT_VERSION = "1.0"

# Feature names verified against `codex features list`. An unknown name makes
# app-server exit during startup, so the list stays configurable in settings.
DEFAULT_DISABLE_FEATURES: tuple[str, ...] = (
    "shell_tool",
    "unified_exec",
    "unified_exec_tty",
    "unified_exec_zsh_fork",
    "write_stdin_approval",
    "shell_snapshot",
    "view_image",
    "image_generation",
    "defer_image_generation",
    "tool_search",
    "goals",
    "defer_goal_tools",
    "multi_agent",
    "multi_agent_v2",
    "multi_agent_v2_dynamic_tools",
    "send_message_to_user_async",
    "defer_async_user_messaging",
    "default_mode_request_user_input",
    "request_permissions_tool",
    "standalone_web_search",
    "web_search_request",
    "web_search_cached",
    "web_search_indexed_default",
    "plugins",
    "apps",
    "hooks",
    "memories",
    "computer_use",
    "browser_use",
    "in_app_browser",
    "skill_search",
    "host_skills_read",
    "sleep_tool",
    "apply_patch_streaming_events",
)

DEFAULT_EXECUTABLES: tuple[str, ...] = (
    "/Applications/TCodex.app/Contents/MacOS/tcodex",
    "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex",
)

SANDBOX_MODES = {"read-only", "workspace-write", "danger-full-access"}
APPROVAL_POLICIES = {"never", "on-request", "untrusted"}


def resolve_executable(configured: str = "") -> Path | None:
    candidate = configured.strip() or os.environ.get("PMH_CODEX_APP_SERVER_BIN", "").strip()
    if candidate:
        path = Path(candidate).expanduser()
        return path if path.is_file() else None
    for name in ("tcodex", "codex"):
        discovered = shutil.which(name)
        if discovered:
            return Path(discovered)
    for path in DEFAULT_EXECUTABLES:
        if Path(path).is_file():
            return Path(path)
    return None


def default_home() -> Path:
    return ROOT / "data" / "config" / "codex-app-server-home"


def build_instructions() -> tuple[str, str]:
    base = (
        "你是 Personal Motion Hub 的动效创作 Agent。"
        "根据用户消息和上下文生成可审查的结构化创作方案。"
        "只使用提供的素材检索工具；不要执行命令，不要读写文件，不要联网。"
        "只使用工具结果里真实存在的素材 ID；project.prompt 和 assistantMessage "
        "不得编造上下文中不存在的精确色值、字体或素材 ID。"
        "如果信息不足，在 questions 中集中提问并给出 recommendedAnswer；"
        "只有信息足够时才把 readyToPlan 设为 true。"
        "最终回复必须是单个 JSON 对象，responseType 固定为 creative_plan，"
        "严格符合下面的 JSON Schema；不要输出解释文字、Markdown 或代码块。\n\n"
        f"JSON Schema：{json.dumps(CREATIVE_PLAN_SCHEMA, ensure_ascii=False)}"
    )
    developer = (
        "不要请求审批，不要调用未提供的工具。"
        "工具结果返回后继续同一轮任务，最终只输出 JSON 对象。"
    )
    return base, developer


def extract_json_object(text: str) -> str | None:
    cleaned = (text or "").strip()
    if not cleaned:
        return None
    if cleaned.startswith("```"):
        cleaned = cleaned.split("\n", 1)[-1]
        if cleaned.rstrip().endswith("```"):
            cleaned = cleaned.rstrip()[:-3]
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start < 0 or end <= start:
        return None
    candidate = cleaned[start : end + 1]
    try:
        value = json.loads(candidate)
    except json.JSONDecodeError:
        return None
    return candidate if isinstance(value, dict) else None


class _AppServerSession:
    """One app-server process driving a single ephemeral thread."""

    def __init__(
        self,
        command: list[str],
        *,
        env: dict[str, str],
        on_event: ProviderEventCallback,
        cancel_event: threading.Event | None,
        deadline: float,
    ) -> None:
        self._on_event = on_event
        self._cancel_event = cancel_event
        self._deadline = deadline
        self._queue: queue.Queue[dict[str, Any] | None] = queue.Queue()
        self._next_id = 0
        self._stderr: deque[str] = deque(maxlen=40)
        self._lock = threading.Lock()
        self.thread_id: str = ""
        self.turn_id: str = ""
        self.final_text = ""
        self.usage: dict[str, Any] = {}
        self.tool_calls: list[str] = []
        self.denied: list[str] = []
        self.turn: dict[str, Any] | None = None
        self.process = subprocess.Popen(
            command,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            bufsize=1,
            env=env,
            start_new_session=True,
        )
        threading.Thread(target=self._read_stdout, daemon=True).start()
        threading.Thread(target=self._read_stderr, daemon=True).start()

    # ---------------------------------------------------------------- process
    def _read_stdout(self) -> None:
        assert self.process.stdout is not None
        for line in self.process.stdout:
            line = line.strip()
            if not line:
                continue
            try:
                self._queue.put(json.loads(line))
            except json.JSONDecodeError:
                self._queue.put({"_unparsed": line[:500]})
        self._queue.put(None)

    def _read_stderr(self) -> None:
        assert self.process.stderr is not None
        for line in self.process.stderr:
            self._stderr.append(line.rstrip()[-500:])

    def send(self, payload: dict[str, Any]) -> None:
        if self.process.stdin is None:
            raise RuntimeError("app-server 标准输入不可用")
        with self._lock:
            self.process.stdin.write(json.dumps(payload, ensure_ascii=False) + "\n")
            self.process.stdin.flush()

    def stderr_tail(self) -> str:
        return "\n".join(list(self._stderr)[-8:])

    def close(self) -> None:
        if self.process.poll() is not None:
            return
        try:
            os.killpg(os.getpgid(self.process.pid), signal.SIGTERM)
        except (ProcessLookupError, PermissionError, OSError):
            self.process.terminate()
        try:
            self.process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(os.getpgid(self.process.pid), signal.SIGKILL)
            except (ProcessLookupError, PermissionError, OSError):
                self.process.kill()

    # ------------------------------------------------------------- messaging
    def _check_cancelled(self) -> None:
        if self._cancel_event is not None and self._cancel_event.is_set():
            self.interrupt()
            raise ProviderCancelled("回合已取消")

    def interrupt(self) -> None:
        if not self.thread_id or not self.turn_id:
            return
        try:
            self._next_id += 1
            self.send(
                {
                    "jsonrpc": "2.0",
                    "id": self._next_id,
                    "method": "turn/interrupt",
                    "params": {"threadId": self.thread_id, "turnId": self.turn_id},
                }
            )
        except (RuntimeError, OSError, ValueError):
            pass

    def _handle_server_request(self, message: dict[str, Any]) -> None:
        method = str(message.get("method") or "")
        params = message.get("params") or {}
        request_id = message.get("id")
        if method == "item/tool/call":
            tool = str(params.get("tool") or "")
            arguments = params.get("arguments")
            if not isinstance(arguments, dict):
                arguments = {}
            self.tool_calls.append(tool)
            self._on_event(
                {
                    "type": "agent.tool_requests",
                    "payload": {
                        "message": f"调用工具 {tool}",
                        "tools": [{"name": tool, "arguments": arguments}],
                    },
                }
            )
            try:
                result = execute_agent_tool(tool, arguments)
                payload = {
                    "success": True,
                    "contentItems": [
                        {
                            "type": "inputText",
                            "text": json.dumps(result, ensure_ascii=False),
                        }
                    ],
                }
                ok = True
                message_text = f"工具完成：{tool}"
            except Exception as exc:  # tool failures go back to the agent
                payload = {
                    "success": False,
                    "contentItems": [
                        {
                            "type": "inputText",
                            "text": json.dumps({"error": str(exc)[:500]}, ensure_ascii=False),
                        }
                    ],
                }
                ok = False
                message_text = f"工具失败：{tool}"
            self._on_event(
                {
                    "type": "agent.tool_result",
                    "payload": {"message": message_text, "name": tool, "ok": ok},
                }
            )
            self.send({"jsonrpc": "2.0", "id": request_id, "result": payload})
            return
        self.denied.append(method)
        self._on_event(
            {
                "type": "agent.approval_denied",
                "payload": {"message": f"已拒绝 codex 请求：{method}"},
            }
        )
        self.send(
            {
                "jsonrpc": "2.0",
                "id": request_id,
                "error": {"code": -32000, "message": "personal-motion-hub 拒绝了该请求"},
            }
        )

    def _handle_notification(self, message: dict[str, Any]) -> None:
        method = str(message.get("method") or "")
        params = message.get("params") or {}
        if method == "item/started":
            item = params.get("item") or {}
            if item.get("type") in {"reasoning", "agentMessage"}:
                return
        if method == "item/completed":
            item = params.get("item") or {}
            if item.get("type") == "agentMessage":
                text = item.get("text")
                if isinstance(text, str) and text.strip():
                    self.final_text = text
            return
        if method == "thread/tokenUsage/updated":
            usage = params.get("tokenUsage")
            if isinstance(usage, dict):
                self.usage = usage
            return
        if method == "turn/completed":
            turn = params.get("turn")
            if isinstance(turn, dict):
                self.turn = turn
            return
        if method == "error":
            self._on_event(
                {
                    "type": "provider.error",
                    "payload": {
                        "message": str(params.get("message") or params)[:500],
                    },
                }
            )

    def pump(self, until: Callable[[dict[str, Any]], bool]) -> dict[str, Any]:
        """Read messages until `until` matches a response or notification."""
        while True:
            self._check_cancelled()
            remaining = self._deadline - time.monotonic()
            if remaining <= 0:
                raise RuntimeError("codex app-server 响应超时")
            try:
                message = self._queue.get(timeout=min(1.0, remaining))
            except queue.Empty:
                continue
            if message is None:
                tail = self.stderr_tail()
                raise RuntimeError(
                    "codex app-server 意外退出" + (f"：{tail}" if tail else "")
                )
            if "_unparsed" in message:
                continue
            method = message.get("method")
            if method and "id" in message:
                self._handle_server_request(message)
                continue
            if method:
                self._handle_notification(message)
                if until(message):
                    return message
                continue
            if until(message):
                return message

    def request(self, method: str, params: dict[str, Any]) -> dict[str, Any]:
        self._next_id += 1
        request_id = self._next_id
        self.send(
            {"jsonrpc": "2.0", "id": request_id, "method": method, "params": params}
        )
        message = self.pump(
            lambda item: item.get("id") == request_id
            and ("result" in item or "error" in item)
        )
        if "error" in message:
            error = message.get("error") or {}
            raise RuntimeError(f"codex app-server {method} 失败：{error.get('message')}")
        return message.get("result") or {}

    def notify(self, method: str, params: dict[str, Any] | None = None) -> None:
        payload: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            payload["params"] = params
        self.send(payload)

    def run_turn(self, text: str, output_schema: dict[str, Any]) -> None:
        self.final_text = ""
        self.turn = None
        result = self.request(
            "turn/start",
            {
                "threadId": self.thread_id,
                "input": [{"type": "text", "text": text}],
                "outputSchema": output_schema,
                "sandboxPolicy": {"type": "readOnly", "networkAccess": False},
                "approvalPolicy": "never",
            },
        )
        turn = result.get("turn") or {}
        self.turn_id = str(turn.get("id") or "")
        self.pump(lambda item: item.get("method") == "turn/completed")
        if not self.turn:
            raise RuntimeError("codex app-server 没有返回回合结果")
        status = str(self.turn.get("status") or "")
        if status != "completed":
            error = self.turn.get("error")
            raise RuntimeError(f"codex 回合未完成（{status}）：{json.dumps(error, ensure_ascii=False)[:500]}")
        if not self.final_text.strip():
            raise RuntimeError("codex 没有返回最终消息")


class CodexAppServerProvider(CreativeAgentProvider):
    """Drives `codex app-server` over JSON-RPC on stdio.

    The agent loop, tool calling and streaming come from Codex; this provider
    only owns the thread lifecycle, the whitelisted tools and the JSON contract.
    """

    def __init__(
        self,
        *,
        provider_id: str,
        label: str,
        config: dict[str, Any],
    ) -> None:
        self.config = dict(config or {})
        self.executable = resolve_executable(str(self.config.get("command") or ""))
        self.isolated_home = bool(self.config.get("isolatedHome", True))
        self.home = Path(
            str(self.config.get("home") or default_home())
        ).expanduser()
        self.extra_args = [
            str(item) for item in (self.config.get("args") or []) if str(item).strip()
        ]
        self.disable_features = [
            str(item)
            for item in (
                self.config.get("disableFeatures")
                if self.config.get("disableFeatures") is not None
                else DEFAULT_DISABLE_FEATURES
            )
            if str(item).strip()
        ]
        sandbox = str(self.config.get("sandbox") or "read-only")
        self.sandbox = sandbox if sandbox in SANDBOX_MODES else "read-only"
        approval = str(self.config.get("approvalPolicy") or "never")
        self.approval_policy = approval if approval in APPROVAL_POLICIES else "never"
        try:
            self.timeout_seconds = min(1800, max(30, int(self.config.get("timeoutSeconds") or 600)))
        except (TypeError, ValueError):
            self.timeout_seconds = 600
        try:
            self.repair_attempts = min(2, max(0, int(self.config.get("repairAttempts", 1))))
        except (TypeError, ValueError):
            self.repair_attempts = 1
        configured_models = [
            str(item).strip()
            for item in (self.config.get("models") or [])
            if str(item).strip()
        ]
        configured_default = str(self.config.get("defaultModel") or "").strip()
        # "default" means "let Codex choose", so it must not block discovery.
        configured_models = [item for item in configured_models if item != "default"]
        if configured_default == "default" and not configured_models:
            configured_default = ""
        discovered: tuple[ProviderModel, ...] = ()
        if not configured_models and self.config.get("autoDiscoverModels", True):
            # Model catalogs and login live in the user's TCodex home, not in the
            # isolated CODEX_HOME used for the agent run.
            discovered = discover_models(
                {
                    "home": str(
                        self.config.get("modelHome")
                        or os.environ.get("PMH_TCODEX_HOME", "~/.tcodex")
                    ),
                    "autoDiscoverModels": True,
                    "defaultModel": configured_default,
                    "models": [],
                    "extraModels": [],
                }
            )
        if discovered:
            # Codex picks its own configured model unless one is requested, and not
            # every discovered id is usable through app-server, so "default" leads.
            default_model = (
                configured_default
                if configured_default
                and any(model.id == configured_default for model in discovered)
                else "default"
            )
            entries: list[ProviderModel] = []
            if default_model == "default":
                entries.append(
                    ProviderModel(
                        id="default",
                        label="默认模型（Codex 配置）",
                        is_default=True,
                        capabilities={
                            "streaming": True,
                            "nativeTools": True,
                            "structuredOutput": False,
                            "resumableSession": False,
                            "cancellable": True,
                        },
                    )
                )
            for model in discovered:
                entries.append(
                    ProviderModel(
                        id=model.id,
                        label=model.label,
                        is_default=model.id == default_model,
                        capabilities={
                            **model.capabilities,
                            "structuredOutput": False,
                            "resumableSession": False,
                        },
                        description=model.description,
                        context_window=model.context_window,
                    )
                )
            models_tuple = tuple(entries)
        else:
            models = configured_models or ["default"]
            default_model = configured_default or models[0]
            if default_model not in models:
                models.insert(0, default_model)
            models_tuple = tuple(
                ProviderModel(
                    id=model,
                    label="默认模型" if model == "default" else model,
                    is_default=model == default_model,
                    capabilities={
                        "streaming": True,
                        "nativeTools": True,
                        "structuredOutput": False,
                        "resumableSession": False,
                        "cancellable": True,
                    },
                )
                for model in models
            )
        available = self.executable is not None
        self.descriptor = ProviderDescriptor(
            id=provider_id,
            label=label,
            provider_type="app-server",
            available=available,
            authenticated=available,
            status="ready" if available else "missing",
            detail=(
                f"{self.executable} · app-server · {'隔离 CODEX_HOME' if self.isolated_home else '用户 CODEX_HOME'}"
                if available
                else "未找到 Codex CLI（tcodex 或 codex）"
            ),
            models=models_tuple,
            capabilities=ProviderCapabilities(
                streaming=True,
                native_tools=True,
                structured_output=False,
                resumable_session=False,
                cancellable=True,
            ),
        )

    # ------------------------------------------------------------------ setup
    def _command(self) -> list[str]:
        if not self.executable:
            raise RuntimeError("未找到 Codex CLI（tcodex 或 codex）")
        command = [str(self.executable), *self.extra_args, "app-server", "--stdio"]
        for feature in self.disable_features:
            command.extend(["--disable", feature])
        return command

    def _env(self) -> dict[str, str]:
        env = dict(os.environ)
        if self.isolated_home:
            self.home.mkdir(parents=True, exist_ok=True)
            env["CODEX_HOME"] = str(self.home)
        return env

    def _dynamic_tools(self) -> list[dict[str, Any]]:
        return [
            {
                "type": "function",
                "name": spec["name"],
                "description": spec["description"],
                "inputSchema": spec["inputSchema"],
            }
            for spec in TOOL_SPECS
        ]

    def _open_session(
        self,
        *,
        model_id: str,
        on_event: ProviderEventCallback,
        cancel_event: threading.Event | None,
        deadline: float,
    ) -> _AppServerSession:
        session = _AppServerSession(
            self._command(),
            env=self._env(),
            on_event=on_event,
            cancel_event=cancel_event,
            deadline=deadline,
        )
        try:
            session.request(
                "initialize",
                {
                    "clientInfo": {
                        "name": CLIENT_NAME,
                        "title": "Personal Motion Hub",
                        "version": CLIENT_VERSION,
                    },
                    "capabilities": {"experimentalApi": True},
                },
            )
            session.notify("initialized")
            base, developer = build_instructions()
            params: dict[str, Any] = {
                "ephemeral": True,
                "dynamicTools": self._dynamic_tools(),
                "baseInstructions": base,
                "developerInstructions": developer,
                "sandbox": self.sandbox,
                "approvalPolicy": self.approval_policy,
            }
            if model_id and model_id != "default":
                params["model"] = model_id
            result = session.request("thread/start", params)
            thread = result.get("thread") or {}
            session.thread_id = str(thread.get("id") or "")
            if not session.thread_id:
                raise RuntimeError("codex app-server 没有返回 thread id")
            on_event(
                {
                    "type": "provider.status",
                    "payload": {
                        "message": (
                            f"codex app-server 已连接（模型 {result.get('model') or '默认'}）"
                        ),
                    },
                }
            )
        except BaseException:
            session.close()
            raise
        return session

    # ------------------------------------------------------------------- turn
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
        # Threads are ephemeral, so every turn rebuilds context on our side.
        del provider_session_id
        deadline = time.monotonic() + self.timeout_seconds
        session = self._open_session(
            model_id=model_id,
            on_event=on_event,
            cancel_event=cancel_event,
            deadline=deadline,
        )
        try:
            prompt = (
                f"上下文：{json.dumps(context, ensure_ascii=False)}\n\n"
                f"用户本轮消息：{user_text}"
            )
            session.run_turn(prompt, CREATIVE_PLAN_SCHEMA)
            text = session.final_text
            attempts = 0
            while extract_json_object(text) is None and attempts < self.repair_attempts:
                attempts += 1
                on_event(
                    {
                        "type": "agent.repair",
                        "payload": {
                            "message": "上一条回复不是合法 JSON，要求 Agent 重新输出。",
                        },
                    }
                )
                session.run_turn(
                    "上一条回复不是合法的 JSON 对象。"
                    "请只输出符合 JSON Schema 的单个 JSON 对象，不要解释文字、Markdown 或代码块。",
                    CREATIVE_PLAN_SCHEMA,
                )
                text = session.final_text
            return ProviderTurnResult(
                text=text,
                provider_session_id=None,
                usage=session.usage,
                metadata={
                    "threadId": session.thread_id,
                    "toolCalls": list(session.tool_calls),
                    "denied": list(session.denied),
                    "repairAttempts": attempts,
                },
            )
        finally:
            session.close()

    # ------------------------------------------------------------------ probe
    def probe(self) -> dict[str, Any]:
        """Cheap connectivity check: initialize + thread/start, no model turn."""
        if not self.executable:
            return {"ok": False, "status": "missing", "message": "未找到 Codex CLI"}
        events: list[dict[str, Any]] = []
        deadline = time.monotonic() + min(60, self.timeout_seconds)
        session = _AppServerSession(
            self._command(),
            env=self._env(),
            on_event=events.append,
            cancel_event=None,
            deadline=deadline,
        )
        try:
            init = session.request(
                "initialize",
                {
                    "clientInfo": {
                        "name": CLIENT_NAME,
                        "title": "Personal Motion Hub",
                        "version": CLIENT_VERSION,
                    },
                    "capabilities": {"experimentalApi": True},
                },
            )
            session.notify("initialized")
            base, developer = build_instructions()
            result = session.request(
                "thread/start",
                {
                    "ephemeral": True,
                    "dynamicTools": self._dynamic_tools(),
                    "baseInstructions": base,
                    "developerInstructions": developer,
                    "sandbox": self.sandbox,
                    "approvalPolicy": self.approval_policy,
                },
            )
            return {
                "ok": True,
                "status": "ready",
                "message": (
                    f"app-server 可用 · 模型 {result.get('model') or '默认'} · "
                    f"CODEX_HOME {init.get('codexHome') or self.home}"
                ),
                "model": result.get("model"),
                "modelProvider": result.get("modelProvider"),
                "codexHome": init.get("codexHome"),
                "tools": [spec["name"] for spec in TOOL_SPECS],
                "disabledFeatures": list(self.disable_features),
            }
        except Exception as exc:
            tail = session.stderr_tail()
            return {
                "ok": False,
                "status": "error",
                "message": f"app-server 连接失败：{exc}" + (f"（{tail[-300:]}）" if tail else ""),
            }
        finally:
            session.close()
