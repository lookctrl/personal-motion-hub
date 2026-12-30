from __future__ import annotations

import json
import os
import queue
import shutil
import signal
import subprocess
import threading
import time
import uuid
from collections import deque
from pathlib import Path
from typing import Any

from ..config import ROOT
from ..db import db, now_iso, get_setting, set_setting
from ..providers.tcodex import discover_models, reasoning_efforts
from . import video_specs, workspace as workspace_service
from . import workspace_chat as chat


DEFAULT_EXECUTABLES = (
    "/Applications/TCodex.app/Contents/MacOS/tcodex",
    "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex",
)
IDLE_TIMEOUT_SECONDS = 15 * 60

_manager_lock = threading.RLock()
_sessions: dict[str, "_AppServerSession"] = {}
_start_locks: dict[str, threading.Lock] = {}
_pending_approvals: dict[str, tuple[threading.Event, dict[str, Any]]] = {}


def _detected_executable() -> Path | None:
    for env_name in ("PMH_CODEX_APP_SERVER_BIN", "PMH_TCODEX_BIN"):
        configured = os.environ.get(env_name, "").strip()
        if configured:
            path = Path(configured).expanduser()
            if path.is_file():
                return path
    for name in ("tcodex", "codex"):
        found = shutil.which(name)
        if found:
            return Path(found)
    for candidate in DEFAULT_EXECUTABLES:
        if Path(candidate).is_file():
            return Path(candidate)
    return None


def connections() -> dict[str, Any]:
    with db() as conn:
        return get_setting(conn, "workspace_codex_connections", None) or {
            "active": "local",
            "items": [{"id":"local","name":"本机 Codex","command":"","home":""}],
        }


def current_connection(state: dict | None = None) -> dict[str, str]:
    state = state or connections()
    return next(item for item in state["items"] if item["id"] == state["active"])


def connection_home(profile: dict | None = None) -> Path:
    profile = profile or current_connection()
    home = (profile["home"] or os.environ.get("PMH_TCODEX_HOME") or os.environ.get("CODEX_HOME")
            or ("~/.codex" if Path(profile["command"] or str(_detected_executable() or "")).name == "codex" else "~/.tcodex"))
    return Path(home).expanduser()


def _local_chat_models(profile: dict) -> list[dict[str, Any]]:
    models = discover_models({"home": str(connection_home(profile))})
    return [
        {
            "id": model.id,
            "label": model.label,
            **({"efforts": list(model.reasoning_efforts)} if model.reasoning_efforts is not None else {}),
            **({"defaultEffort": model.default_effort} if model.default_effort in (model.reasoning_efforts or ()) else {}),
        }
        for model in models if model.id != "default"
    ]


def resolve_executable(profile: dict | None = None) -> Path | None:
    profile = profile or current_connection()
    path = Path(profile["command"]) if profile["command"] else _detected_executable()
    return path if path and path.is_file() and os.access(path,os.X_OK) else None


def save_connection(name: str, command: str, home: str, connection_id: str | None = None, *,
                    activate: bool = False) -> dict:
    name,command,home = name.strip(),command.strip(),home.strip()
    if not name:
        raise ValueError("请输入连接名称")
    if command:
        path = Path(command).expanduser()
        if not path.is_absolute() or not path.is_file() or not os.access(path, os.X_OK):
            raise ValueError("请填写可执行的 Codex 或 TCodex 程序绝对路径")
        if path.name.lower() not in {"codex","tcodex","codex.exe","tcodex.exe"}:
            raise ValueError("仅支持 Codex 或 TCodex 的 App Server")
        command = str(path)
    if home:
        folder = Path(home).expanduser()
        if not folder.is_absolute() or not folder.is_dir():
            raise ValueError("请选择已存在的 Codex 配置目录")
        home = str(folder.resolve())
    with _manager_lock:
        state = connections()
        if any(p["name"] == name and p["id"] != connection_id for p in state["items"]):
            raise ValueError("连接名称已存在")
        if connection_id and not any(p["id"] == connection_id for p in state["items"]):
            raise ValueError("未找到要修改的连接")
        item = {"id":connection_id or uuid.uuid4().hex,"name":name,"command":command,"home":home}
        if connection_id:
            state["items"] = [item if p["id"] == connection_id else p for p in state["items"]]
        else:
            state["items"].append(item)
        if activate:
            if not resolve_executable(item):
                raise ValueError("没有找到可用的 Codex 或 TCodex 程序")
            state["active"] = item["id"]
        with db() as conn:
            set_setting(conn,"workspace_codex_connections",state)
    return session_status()


def activate_connection(connection_id: str) -> dict:
    with _manager_lock:
        state=connections()
        item=next((p for p in state["items"] if p["id"]==connection_id),None)
        if not item or not resolve_executable(item) or (item["home"] and not Path(item["home"]).is_dir()):
            raise ValueError("连接不可用，请检查程序路径和配置目录")
        state["active"]=connection_id
        with db() as conn:
            set_setting(conn,"workspace_codex_connections",state)
    return session_status()


def permission_profile(permission: str, workspace: Path) -> tuple[str, dict[str, Any], str]:
    """Return (sandbox mode, sandbox policy, approval policy)."""
    if permission == "full":
        return "danger-full-access", {"type": "dangerFullAccess"}, "never"
    policy = {
        "type": "workspaceWrite",
        "writableRoots": [str(workspace)],
        "networkAccess": True,
        "excludeSlashTmp": False,
        "excludeTmpdirEnvVar": False,
    }
    if permission == "approval":
        return "workspace-write", policy, "on-request"
    return "workspace-write", policy, "never"


class _AppServerSession:
    def __init__(self, project_id: str, workspace: Path) -> None:
        self.connection = current_connection()
        executable = resolve_executable(self.connection)
        if not executable:
            raise RuntimeError("未找到 Codex / TCodex app-server 可执行文件")
        self.project_id = project_id
        self.workspace = workspace
        self.executable = executable
        env = dict(os.environ, PMH_ROOT=str(ROOT))
        if self.connection["home"]:
            if not Path(self.connection["home"]).is_dir():
                raise ValueError("配置目录已不存在，请在 Agent 接入中重新选择")
            env.update(CODEX_HOME=self.connection["home"], TCODEX_HOME=self.connection["home"])
        self.process = subprocess.Popen(
            [str(executable), "app-server", "--stdio"],
            cwd=str(workspace),
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            bufsize=1,
            start_new_session=True,
        )
        self.thread_id = ""
        self.model_id = ""
        self._next_id = 0
        self._id_lock = threading.Lock()
        self._catalog: dict[str, Any] = {}
        self._catalog_started = False
        self._models_ready = threading.Event()
        self._resolved_model = ""
        self._last_mode = ""
        self._message_id = ""
        self._send_lock = threading.Lock()
        self._queue: queue.Queue[dict[str, Any] | None] = queue.Queue()
        self._stderr: deque[str] = deque(maxlen=60)
        self._response_waiters: dict[int, queue.Queue[dict[str, Any]]] = {}
        self._turn_done = threading.Event()
        self._turn_state: dict[str, Any] = {}
        self._active_turn_db_id = ""
        self._active_provider_turn_id = ""
        self._cancel_event: threading.Event | None = None
        self._assistant_buffer = ""
        self._last_used = time.monotonic()
        self._closed = False
        threading.Thread(target=self._read_stdout, daemon=True).start()
        threading.Thread(target=self._read_stderr, daemon=True).start()
        threading.Thread(target=self._dispatch, daemon=True).start()
        try:
            self._initialize()
        except Exception:
            self.close()
            raise

    # ------------------------------------------------------------------ io
    def _read_stdout(self) -> None:
        assert self.process.stdout is not None
        for line in self.process.stdout:
            line = line.strip()
            if not line:
                continue
            try:
                message = json.loads(line)
            except json.JSONDecodeError:
                continue
            self._queue.put(message)
        self._queue.put(None)

    def _read_stderr(self) -> None:
        assert self.process.stderr is not None
        for line in self.process.stderr:
            self._stderr.append(line.rstrip()[-400:])

    def _send(self, payload: dict[str, Any]) -> None:
        if self.process.stdin is None:
            raise RuntimeError("app-server 标准输入不可用")
        with self._send_lock:
            self.process.stdin.write(json.dumps(payload, ensure_ascii=False) + "\n")
            self.process.stdin.flush()

    def _request(self, method: str, params: dict[str, Any], timeout: float = 60.0) -> dict[str, Any]:
        with self._id_lock:
            self._next_id += 1
            request_id = self._next_id
        waiter: queue.Queue[dict[str, Any]] = queue.Queue()
        self._response_waiters[request_id] = waiter
        try:
            self._send({"jsonrpc": "2.0", "id": request_id, "method": method, "params": params})
            message = waiter.get(timeout=timeout)
        except queue.Empty as exc:
            raise RuntimeError(f"{method} 超时，请检查本机 Agent") from exc
        finally:
            self._response_waiters.pop(request_id, None)
        if "error" in message:
            error = message.get("error") or {}
            raise RuntimeError(f"{method} 失败：{error.get('message') or error}")
        return message.get("result") or {}

    def _notify(self, method: str, params: dict[str, Any] | None = None) -> None:
        payload: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            payload["params"] = params
        self._send(payload)

    def _initialize(self) -> None:
        self._request(
            "initialize",
            {
                "clientInfo": {
                    "name": "personal-motion-hub",
                    "title": "Personal Motion Hub Workspace",
                    "version": "1.0",
                },
                "capabilities": {"experimentalApi": True},
            },
        )
        self._notify("initialized")

    # ------------------------------------------------------------ dispatch
    def _dispatch(self) -> None:
        while not self._closed:
            try:
                message = self._queue.get(timeout=1.0)
            except queue.Empty:
                continue
            if message is None:
                reason = "app-server 意外退出 · " + "\n".join(list(self._stderr)[-6:])
                self._fail_active_turn(reason)
                for waiter in list(self._response_waiters.values()):
                    waiter.put({"error": {"message": reason}})
                break
            if "id" in message and "method" not in message:
                try:
                    reply_id = int(message["id"])
                except (TypeError, ValueError):
                    continue
                waiter = self._response_waiters.get(reply_id)
                if waiter:
                    waiter.put(message)
                continue
            method = message.get("method")
            if not method:
                continue
            if "id" in message:
                threading.Thread(
                    target=self._handle_server_request,
                    args=(message,),
                    daemon=True,
                ).start()
                continue
            try:
                self._handle_notification(method, message.get("params") or {})
            except (ValueError, TypeError, KeyError, AttributeError) as exc:
                self._emit("agent.event_error", {"message": f"{method} · {exc}"})

    def _emit(self, event_type: str, payload: dict[str, Any]) -> None:
        if self._active_turn_db_id:
            workspace_service.append_turn_event(self._active_turn_db_id, event_type, payload)

    def _handle_notification(self, method: str, params: dict[str, Any]) -> None:
        thread_id = params.get("threadId")
        turn_id = params.get("turnId") or (params.get("turn") or {}).get("id")
        if thread_id and self.thread_id and thread_id != self.thread_id:
            if method in {"turn/started","turn/completed","thread/status/changed"}:
                self._emit("agent.child", {"threadId":thread_id, "status": (params.get("turn") or {}).get("status") or params.get("status"), "message":"子任务更新"})
            return
        if not self._active_turn_db_id:
            return
        if turn_id and self._active_provider_turn_id and turn_id != self._active_provider_turn_id:
            return
        if method == "turn/started" and turn_id:
            self._active_provider_turn_id = turn_id
        if method == "serverRequest/resolved":
            with db() as conn:
                row = conn.execute("SELECT id FROM workspace_approvals WHERE turn_id=? AND request_id=? AND status='pending'",
                                   (self._active_turn_db_id,str(params.get("requestId")))).fetchone()
            if row:
                workspace_service.resolve_approval(row["id"],"cancel",self.project_id)
            return
        stream_types = {
            "item/agentMessage/delta":"agent.message_delta",
            "item/plan/delta":"agent.plan_delta",
            "item/commandExecution/outputDelta":"agent.output",
            "item/mcpToolCall/progress":"agent.tool_progress",
            "item/fileChange/patchUpdated":"agent.patch",
        }
        if method in stream_types:
            delta = params.get("delta") or params.get("text") or params.get("message") or ""
            item_id = params.get("itemId") or ""
            if method == "item/agentMessage/delta" and isinstance(delta,str):
                if item_id != self._message_id:
                    self._assistant_buffer = ""
                    self._message_id = item_id
                self._assistant_buffer += delta
            if method == "item/fileChange/patchUpdated":
                self._emit("agent.patch", {"itemId":item_id, "changes":params.get("changes",[])})
            elif isinstance(delta, str) and delta:
                for offset in range(0,len(delta),65536):
                    self._emit(stream_types[method], {"itemId":item_id,"delta":delta[offset:offset+65536]})
            return
        if method == "turn/diff/updated":
            self._emit("agent.diff", {"diff":str(params.get("diff") or "")[:180000]})
            return
        if method in {"item/started","item/completed"}:
            item = params.get("item") or {}
            kind = item.get("type")
            if kind == "collabAgentToolCall":
                self._emit("agent.child", {"itemId":item.get("id"), "message":item.get("tool") or "子任务",
                    "status":item.get("status"),"agents":item.get("agentsStates"),"threads":item.get("receiverThreadIds")})
                return
            if kind == "plan" and method == "item/completed":
                self._emit("agent.proposal", {"itemId":item.get("id"), "text":item.get("text","")})
                return
            if kind == "contextCompaction" and method == "item/completed":
                self._emit("agent.compacted", {"message":"上下文已压缩"})
                return
        if method == "item/started":
            item = params.get("item") or {}
            kind = item.get("type")
            if kind == "commandExecution":
                self._emit(
                    "agent.command_started",
                    {"message": f"执行命令：{str(item.get('command') or '')[:240]}", "command": item.get("command"), "itemId": item.get("id")},
                )
            elif kind == "fileChange":
                paths = [str(change.get("path") or "") for change in (item.get("changes") or [])][:6]
                self._emit(
                    "agent.file_change_started",
                    {"message": "准备修改文件：" + ", ".join(paths), "paths": paths, "itemId": item.get("id")},
                )
            elif kind in {"mcpToolCall", "dynamicToolCall", "webSearch"}:
                self._emit(
                    "agent.tool_started",
                    {"message": f"调用工具 · {item.get('tool') or item.get('server') or kind}", "itemId": item.get("id"),
                     "arguments": str(item.get("arguments") or item.get("query") or "")[:8000]},
                )
            return
        if method == "item/completed":
            item = params.get("item") or {}
            kind = item.get("type")
            if kind == "agentMessage":
                text = str(item.get("text") or "").strip()
                if text:
                    self._assistant_buffer = text
                    self._emit("agent.message", {"message": text[:600], "text": text, "itemId":item.get("id"),"phase":item.get("phase")})
            elif kind == "commandExecution":
                self._emit(
                    "agent.command_completed",
                    {
                        "message": f"命令结束：exit {item.get('exitCode')} · {str(item.get('command') or '')[:200]}",
                        "command": item.get("command"),
                        "itemId":item.get("id"),
                        "output":str(item.get("aggregatedOutput") or "")[-65536:],
                        "durationMs":item.get("durationMs"),
                        "exitCode": item.get("exitCode"),
                        "status": item.get("status"),
                    },
                )
            elif kind == "fileChange":
                changes = item.get("changes") or []
                self._emit(
                    "agent.file_change",
                    {"message": f"已修改 {len(changes)} 个文件", "changes": changes[:20], "status": item.get("status"), "itemId":item.get("id")},
                )
            elif kind in {"mcpToolCall", "dynamicToolCall", "webSearch"}:
                self._emit(
                    "agent.tool_completed",
                    {
                        "message": f"工具完成：{item.get('tool') or item.get('server') or kind}",
                        "status":item.get("status"),"itemId":item.get("id"),
                        "output":str(item.get("result") or item.get("error") or item.get("action") or "")[:16000],
                    },
                )
            elif kind == "reasoning":
                pass
            return
        if method == "turn/plan/updated":
            plan = params.get("plan") or params.get("steps") or []
            if isinstance(plan, list):
                summary = "；".join(str(step.get("step") or step.get("text") or "") for step in plan if isinstance(step, dict))[:400]
                self._emit("agent.plan", {"message": summary or "更新执行计划", "plan": plan,"explanation":params.get("explanation")})
            return
        if method == "thread/tokenUsage/updated":
            self._emit("agent.usage", {"message": "更新 token 用量", "usage": params.get("tokenUsage")})
            return
        if method == "error":
            message = str(params.get("message") or params.get("error") or params)[:500]
            self._emit("provider.error", {"message": message})
            return
        if method == "turn/completed":
            turn = params.get("turn") or {}
            self._turn_state = {
                "status": turn.get("status") or "completed",
                "error": turn.get("error"),
                "turnId": turn.get("id") or self._active_provider_turn_id,
            }
            self._turn_done.set()
            return

    # ------------------------------------------------------------ approvals
    def _handle_server_request(self, message: dict[str, Any]) -> None:
        method = str(message.get("method") or "")
        request_id = message.get("id")
        params = message.get("params") or {}
        try:
            if method in {
                "item/commandExecution/requestApproval",
                "item/fileChange/requestApproval",
                "item/permissions/requestApproval",
            }:
                decision = self._resolve_approval(method, request_id, params)
                self._reply_approval(method, request_id, params, decision)
                return
            if method in {"item/tool/requestUserInput", "mcpServer/elicitation/request"}:
                _, reply = self._wait_for_reply(method, request_id, params)
                if reply is None:
                    reply = {"answers":{}} if method == "item/tool/requestUserInput" else {"action":"decline","content":None}
                self._send({"jsonrpc":"2.0","id":request_id,"result":reply})
                return
            if method == "item/tool/call":
                self._send(
                    {
                        "jsonrpc": "2.0",
                        "id": request_id,
                        "result": {
                            "success": False,
                            "contentItems": [{"type": "inputText", "text": "平台未注册该动态工具"}],
                        },
                    }
                )
                return
            self._emit("agent.request_denied", {"message": f"已拒绝 app-server 请求：{method}"})
            self._send(
                {
                    "jsonrpc": "2.0",
                    "id": request_id,
                    "error": {"code": -32000, "message": "personal-motion-hub 拒绝了该请求"},
                }
            )
        except Exception as exc:
            self._emit("agent.request_error", {"message": f"处理 app-server 请求失败：{exc}"})
            try:
                self._send({"jsonrpc": "2.0", "id": request_id, "error": {"code": -32000, "message": str(exc)}})
            except Exception:
                pass

    def _resolve_approval(self, method: str, request_id: Any, params: dict[str, Any]) -> str:
        permission = ""
        if self._active_turn_db_id:
            with db() as conn:
                row = conn.execute(
                    "SELECT permission FROM workspace_turns WHERE id=?", (self._active_turn_db_id,)
                ).fetchone()
            permission = row["permission"] if row else ""
        if permission != "approval":
            self._emit(
                "agent.approval_denied",
                {"message": f"自动档位拒绝越权请求：{method}"},
            )
            return "decline"
        decision, _ = self._wait_for_reply(method, request_id, params)
        return decision

    def _wait_for_reply(self, method: str, request_id: Any, params: dict) -> tuple[str, dict | None]:
        turn_id = self._active_turn_db_id
        if not turn_id or self._turn_done.is_set() or self._closed:
            return "decline", None
        event = threading.Event()
        holder: dict[str, Any] = {"decision":"decline"}
        # Register before an immediate browser answer can arrive.
        with _manager_lock:
            approval_id = workspace_service.create_approval(turn_id, self.project_id, method, request_id, params)
            _pending_approvals[approval_id] = (event, holder)
        deadline = time.monotonic() + 600
        try:
            while not event.wait(.25):
                if self._closed or self._turn_done.is_set() or turn_id != self._active_turn_db_id:
                    break
                if time.monotonic() >= deadline:
                    workspace_service.resolve_approval(approval_id,"decline",self.project_id)
                    break
        finally:
            with _manager_lock:
                _pending_approvals.pop(approval_id,None)
        return holder["decision"], holder.get("reply")

    def _reply_approval(self, method: str, request_id: Any, params: dict[str, Any], decision: str) -> None:
        if method == "item/permissions/requestApproval":
            if decision in {"accept", "acceptForSession"}:
                self._send(
                    {
                        "jsonrpc": "2.0",
                        "id": request_id,
                        "result": {
                            "permissions": params.get("permissions") or {},
                            "scope": "session" if decision == "acceptForSession" else "turn",
                        },
                    }
                )
            else:
                self._send(
                    {
                        "jsonrpc": "2.0",
                        "id": request_id,
                        "result": {"permissions": {}, "scope":"turn"},
                    }
                )
            return
        if method == "item/fileChange/requestApproval":
            mapped = decision if decision in {"accept", "acceptForSession", "decline", "cancel"} else "decline"
            self._send({"jsonrpc": "2.0", "id": request_id, "result": {"decision": mapped}})
            return
        mapped = decision if decision in {"accept", "acceptForSession", "decline", "cancel"} else "decline"
        self._send({"jsonrpc": "2.0", "id": request_id, "result": {"decision": mapped}})

    # --------------------------------------------------------------- turns
    def ensure_thread(self, permission: str, model_id: str) -> str:
        workspace = self.workspace
        sandbox_mode, _, approval_policy = permission_profile(permission, workspace)
        existing_thread = ""
        with db() as conn:
            row = conn.execute("SELECT thread_id FROM workspaces WHERE id=?", (self.project_id,)).fetchone()
            existing_thread = (row["thread_id"] if row else "") or ""
        fork = workspace_service._read_json_file(workspace.parent / "fork.json", {})
        if fork and not existing_thread:
            result = self._request("thread/fork", {"threadId":fork["threadId"], "lastTurnId":fork["turnId"],
                "cwd":str(workspace),"sandbox":sandbox_mode,"approvalPolicy":approval_policy,
                **({"model":model_id} if model_id and model_id != "default" else {})})
            self.thread_id = result["thread"]["id"]
            self.model_id = model_id
            self._resolved_model = result.get("model") or model_id or self._resolved_model
            return self.thread_id
        if existing_thread and existing_thread == self.thread_id and model_id == self.model_id:
            return existing_thread
        if existing_thread:
            try:
                params: dict[str, Any] = {
                    "threadId": existing_thread,
                    "cwd": str(workspace),
                    "sandbox": sandbox_mode,
                    "approvalPolicy": approval_policy,
                }
                if model_id and model_id != "default":
                    params["model"] = model_id
                result = self._request("thread/resume", params, timeout=60)
                thread = result.get("thread") or {}
                self.thread_id = str(thread.get("id") or existing_thread)
                self.model_id = model_id
                self._resolved_model = result.get("model") or model_id or self._resolved_model
                return self.thread_id
            except Exception as exc:
                self._emit("agent.thread_resume_failed", {"message": f"恢复会话失败，新建线程：{exc}"})
        result = self._request(
            "thread/start",
            {
                "cwd": str(workspace),
                "ephemeral": False,
                "sandbox": sandbox_mode,
                "approvalPolicy": approval_policy,
                "developerInstructions": (
                    "你在 Personal Motion Hub 动效工作台的项目工作区中工作。"
                    "先阅读当前目录的 AGENTS.md 与 ../materials/README.md，按其中约定创作 HyperFrames 视频。"
                    "你可以使用自己已配置的 skills、MCP 和工具自由发挥；不要自行发布作品或转正动效。"
                    "每轮按最新的【工作台视频规格】和只读 ../project.json 的 videoSpec 创作，"
                    "用户在工作台更改规格后，新规格替代此前的设定。初始规格如下。\n"
                    + video_specs.instructions(workspace_service.project_spec(self.project_id))
                ),
                **({"model": model_id} if model_id and model_id != "default" else {}),
            },
            timeout=60,
        )
        thread = result.get("thread") or {}
        self.thread_id = str(thread.get("id") or "")
        if not self.thread_id:
            raise RuntimeError("app-server 没有返回 thread id")
        self.model_id = model_id
        self._resolved_model = result.get("model") or model_id or self._resolved_model
        return self.thread_id

    def _server_models(self) -> list[dict[str, Any]]:
        # The live list wins, including a model that explicitly reports zero levels.
        local = {m["id"]: m for m in _local_chat_models(self.connection)}
        models: dict[str, dict[str, Any]] = {}
        params: dict[str, str] = {}
        cursors: set[str] = set()
        while not self._closed:
            result = self._request("model/list", params, timeout=5)
            data = result.get("data")
            if not isinstance(data, list):
                break
            for item in data:
                if not isinstance(item, dict) or item.get("hidden"):
                    continue
                model_id = item.get("model") or item.get("id")
                if not isinstance(model_id, str) or not model_id:
                    continue
                cached = local.get(model_id, {})
                levels = reasoning_efforts(item.get("supportedReasoningEfforts"))
                efforts = list(levels) if levels is not None else cached.get("efforts")
                default = item.get("defaultReasoningEffort") or cached.get("defaultEffort")
                models[model_id] = {
                    "id": model_id,
                    "label": item.get("displayName") or model_id,
                    "modalities": item.get("inputModalities") or [],
                    "default": bool(item.get("isDefault")),
                    **({"efforts": efforts} if efforts is not None else {}),
                    **({"defaultEffort": default} if default in (efforts or []) else {}),
                }
            cursor = result.get("nextCursor")
            if not isinstance(cursor, str) or not cursor or cursor in cursors:
                break
            cursors.add(cursor)
            params = {"cursor": cursor}
        return list(models.values())

    def _load_catalog(self) -> None:
        try:
            models = self._server_models()
            if models:
                self._catalog["models"] = models
                chat.signal_project(self.project_id)
        except (RuntimeError, KeyError, OSError, TypeError):
            pass
        finally:
            self._models_ready.set()
        for method, params, key in (
            ("skills/list", {"cwds":[str(self.workspace)]}, "skills"),
            ("collaborationMode/list", {}, "modes"), ("mcpServerStatus/list", {}, "servers"),
        ):
            if self._closed:
                return
            try:
                result = self._request(method, params, timeout=5)
                if not isinstance(result.get("data"),list):
                    continue
                data = result["data"]
                if key == "skills":
                    values = [{"name":s["name"],"path":s["path"]} for d in data for s in d.get("skills",[]) if s.get("enabled",True)]
                elif key == "servers":
                    values = [s["name"] for s in data]
                else:
                    values = [s["mode"] for s in data if s.get("mode")]
                self._catalog[key] = values
                chat.signal_project(self.project_id)
            except (RuntimeError, KeyError, OSError, TypeError):
                continue

    def start_turn(self, db_turn_id: str, message: str, permission: str, model_id: str, context: dict) -> str:
        self._last_used = time.monotonic()
        self._active_turn_db_id = db_turn_id
        self._active_provider_turn_id = ""
        self._message_id = ""
        self._assistant_buffer = ""
        self._turn_done.clear()
        self._turn_state = {}
        self._cancel_event = threading.Event()
        with db() as conn:
            row = conn.execute("SELECT status FROM workspace_turns WHERE id=?", (db_turn_id,)).fetchone()
        if not row or row["status"] != "queued":
            raise InterruptedError("本轮已停止")
        if not self._last_mode:
            with db() as conn:
                saved = conn.execute(
                    """SELECT e.payload_json FROM workspace_turn_events e JOIN workspace_turns t ON e.turn_id=t.id
                       WHERE t.project_id=? AND t.id<>? AND e.event_type='user.context'
                       ORDER BY t.seq DESC LIMIT 1""",(self.project_id,db_turn_id)
                ).fetchone()
            if saved:
                self._last_mode = json.loads(saved["payload_json"]).get("mode", "")
        if not self._catalog_started:
            self._catalog_started = True
            threading.Thread(target=self._load_catalog, daemon=True).start()
        self.ensure_thread(permission, model_id)
        if context.get("effort") and message.strip() != "/compact":
            # Look up the live capabilities alongside thread/start. Never wait on skills or MCP.
            self._models_ready.wait(timeout=5)
        if self._cancel_event.is_set():
            raise InterruptedError("本轮已停止")
        _, sandbox_policy, approval_policy = permission_profile(permission, self.workspace)
        if message.strip() == "/compact":
            self._request("thread/compact/start", {"threadId":self.thread_id})
            return self._active_provider_turn_id
        model = model_id if model_id and model_id != "default" else self._resolved_model
        available = next((m for m in self._catalog.get("models", []) if m["id"] == model), {})
        if available.get("modalities") and "image" not in available["modalities"] and any(
            f.get("image") for f in context.get("attachments", [])
        ):
            raise ValueError("当前模型不支持图片，请切换模型")
        params = {
            "threadId":self.thread_id, "input":chat.turn_input(self.project_id,message,context),
            "cwd":str(self.workspace),"sandboxPolicy":sandbox_policy,"approvalPolicy":approval_policy,
            **({"model":model_id} if model_id and model_id != "default" else {}),
        }
        mode, effort = context.get("mode","default"), context.get("effort")
        if effort:
            if not available:
                available = next((m for m in _local_chat_models(self.connection) if m["id"] == model), {})
            if "efforts" in available and effort not in available["efforts"]:
                raise ValueError("当前模型不支持所选推理强度，请重新选择")
            params["effort"] = effort
        if mode == "plan" or self._last_mode == "plan":
            selected = params.get("model") or self._resolved_model or next(
                (m["id"] for m in self._catalog.get("models", []) if m.get("default")), None
            )
            if not selected or selected == "default":
                raise ValueError("请为计划模式选择具体模型")
            params["collaborationMode"] = {"mode":mode,"settings":{
                "model":selected,"reasoning_effort":effort or None,"developer_instructions":None}}
        try:
            result = self._request("turn/start",params,timeout=60)
        except RuntimeError as exc:
            if mode != "default" or "collaborationMode" not in params or "collaboration" not in str(exc).lower():
                raise
            params.pop("collaborationMode")
            result = self._request("turn/start",params,timeout=60)
        self._last_mode = mode
        turn = result.get("turn") or {}
        self._active_provider_turn_id = str(turn.get("id") or self._active_provider_turn_id)
        if self._cancel_event.is_set():
            self.cancel()
        return self._active_provider_turn_id

    def wait_turn(self, timeout: float = 3600.0) -> dict[str, Any]:
        deadline = time.monotonic() + timeout
        cancel_deadline: float | None = None
        while not self._turn_done.wait(timeout=0.5):
            now = time.monotonic()
            if self._cancel_event and self._cancel_event.is_set():
                cancel_deadline = cancel_deadline or now + 8.0
                if now >= cancel_deadline:
                    self.close()
                    return {"status": "interrupted"}
            if now >= deadline:
                self.close()
                return {"status": "failed", "error": "Agent 回合超时"}
        return dict(self._turn_state)

    def cancel(self) -> None:
        if self._cancel_event:
            self._cancel_event.set()
        if self.thread_id and self._active_provider_turn_id:
            with self._id_lock:
                self._next_id += 1
                interrupt_id = self._next_id
            try:
                self._send(
                    {
                        "jsonrpc": "2.0",
                        "id": interrupt_id,
                        "method": "turn/interrupt",
                        "params": {"threadId": self.thread_id, "turnId": self._active_provider_turn_id},
                    }
                )
            except Exception:
                pass

    def _fail_active_turn(self, message: str) -> None:
        if self._active_turn_db_id:
            self._turn_state = {"status": "failed", "error": message}
            self._turn_done.set()

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        self._fail_active_turn("本地会话已关闭")
        if self.process.poll() is None:
            try:
                os.killpg(os.getpgid(self.process.pid), signal.SIGTERM)
            except (ProcessLookupError, PermissionError, OSError):
                try:
                    self.process.terminate()
                except Exception:
                    pass
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                try:
                    os.killpg(os.getpgid(self.process.pid), signal.SIGKILL)
                except Exception:
                    self.process.kill()

    def idle_seconds(self) -> float:
        return time.monotonic() - self._last_used

    def busy(self) -> bool:
        return bool(self._active_turn_db_id and not self._turn_done.is_set())


def _get_session(project_id: str) -> _AppServerSession:
    # App-server initialization can take seconds. Never block other projects or
    # their pending approvals on a slow handshake.
    with _manager_lock:
        startup = _start_locks.setdefault(project_id, threading.Lock())
    with startup:
        with _manager_lock:
            session = _sessions.get(project_id)
            if session and not session._closed and session.process.poll() is None:
                if session.connection == current_connection() or session.busy():
                    return session
                _sessions.pop(project_id,None)
        if session:
            session.close()
        workspace = workspace_service.workspace_dir(project_id)
        workspace.mkdir(parents=True, exist_ok=True)
        session = _AppServerSession(project_id, workspace)
        with _manager_lock:
            _sessions[project_id] = session
        return session


def resolve_pending_approval(approval_id: str, decision: str, reply: dict | None = None) -> None:
    with _manager_lock:
        entry = _pending_approvals.get(approval_id)
    if not entry:
        return
    event, holder = entry
    holder["decision"] = decision
    holder["reply"] = reply
    event.set()


def _format_message(message: str, attachments: dict[str, Any]) -> str:
    parts = [message.strip()]
    points = attachments.get("points") if isinstance(attachments, dict) else None
    if isinstance(points, list) and points:
        lines = ["", "用户在预览上指出的修改点（x/y 为相对画面坐标，time 为秒）："]
        for point in points[:20]:
            if not isinstance(point, dict):
                continue
            lines.append(
                f"- 版本 {point.get('revision') or attachments.get('revision') or '当前'}，时间 {float(point.get('time') or 0):.2f}s，位置 x={float(point.get('x') or 0):.3f}, y={float(point.get('y') or 0):.3f}：{str(point.get('text') or '').strip()}"
            )
        parts.extend(lines)
    revision = attachments.get("revision") if isinstance(attachments, dict) else None
    if revision:
        parts += ["", f"当前版本：{revision}"]
    return "\n".join(part for part in parts if part is not None)


def run_turn(turn_id: str, project_id: str, attachments: dict[str, Any] | None = None) -> None:
    with db() as conn:
        turn_row = conn.execute("SELECT * FROM workspace_turns WHERE id=?", (turn_id,)).fetchone()
    if not turn_row:
        return
    turn = dict(turn_row)
    workspace_service.append_turn_event(
        turn_id, "agent.status", {"message": "启动本地 Codex / TCodex app-server"}
    )
    session: _AppServerSession | None = None
    try:
        session = _get_session(project_id)
        message = turn["user_text"]
        provider_turn_id = session.start_turn(
            turn_id, message, turn["permission"] or "auto", turn["model_id"] or "", attachments or {}
        )
        with db() as conn:
            conn.execute(
                "UPDATE workspace_turns SET status='running', thread_id=?, turn_id=?, updated_at=? WHERE id=?",
                (session.thread_id, provider_turn_id, now_iso(), turn_id),
            )
        workspace_service.append_turn_event(
            turn_id, "agent.status", {"message": f"Agent 运行中（{session.executable.name}）", "threadId": session.thread_id}
        )
        state = session.wait_turn(timeout=3600)
        status = str(state.get("status") or "")
        assistant_text = session._assistant_buffer.strip()
        if status == "completed" and not (session._cancel_event and session._cancel_event.is_set()):
            workspace_service.finalize_turn(
                turn_id,
                status="succeeded",
                assistant_text=assistant_text,
                thread_id=session.thread_id,
                provider_turn_id=provider_turn_id,
            )
        elif status == "interrupted" or (session._cancel_event and session._cancel_event.is_set()):
            workspace_service.finalize_turn(
                turn_id,
                status="cancelled",
                assistant_text=assistant_text,
                error="用户取消了本轮",
                thread_id=session.thread_id,
                provider_turn_id=provider_turn_id,
            )
        else:
            error = state.get("error")
            error_text = error if isinstance(error, str) else json.dumps(error, ensure_ascii=False)[:1000] if error else f"回合状态：{status or 'failed'}"
            workspace_service.finalize_turn(
                turn_id,
                status="failed",
                assistant_text=assistant_text,
                error=error_text,
                thread_id=session.thread_id,
                provider_turn_id=provider_turn_id,
            )
    except InterruptedError as exc:
        with db() as conn:
            row = conn.execute("SELECT status FROM workspace_turns WHERE id=?", (turn_id,)).fetchone()
        if row and row["status"] == "queued":
            workspace_service.finalize_turn(turn_id, status="cancelled", error=str(exc))
    except Exception as exc:
        workspace_service.append_turn_event(turn_id, "agent.error", {"message": str(exc)[:1000]})
        workspace_service.finalize_turn(
            turn_id,
            status="failed",
            error=str(exc),
            thread_id=session.thread_id if session else None,
        )
    finally:
        if session:
            # A new turn may already have started on the same session while the
            # previous run_turn thread was finishing; only clear our own state.
            if session._active_turn_db_id == turn_id:
                session._active_turn_db_id = ""
                session._active_provider_turn_id = ""
                session._cancel_event = None
            session._last_used = time.monotonic()
        if session and not session._closed:
            chat.advance_queue(project_id, turn_id)


def catalog(project_id: str) -> dict:
    with _manager_lock:
        session = _sessions.get(project_id)
    return dict(session._catalog) if session and not session._closed and (session.busy() or session.connection == current_connection()) else {}


@workspace_service._serialized
def steer_turn(project_id: str, turn_id: str, message: str, attachments: dict) -> dict:
    with _manager_lock:
        session = _sessions.get(project_id)
    if not session or not session.busy() or session._active_turn_db_id != turn_id or not session._active_provider_turn_id:
        raise ValueError("当前回合尚未就绪或已经结束，消息未发送")
    if not message.strip() or message.strip()=="/compact":
        raise ValueError("请输入补充内容，上下文压缩需等待本轮结束")
    context = chat.validate_context(project_id,attachments)
    expected = session._active_provider_turn_id
    session._request("turn/steer", {"threadId":session.thread_id,"expectedTurnId":expected,
        "input":chat.turn_input(project_id, message, context)}, timeout=20)
    workspace_service.append_turn_event(turn_id,"user.steer",{"message":message, "context":context})
    return {"ok":True}


def cancel_turn(project_id: str, turn_id: str) -> dict[str, Any]:
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM workspace_turns WHERE id=? AND project_id=?", (turn_id, project_id)
        ).fetchone()
    if not row:
        raise KeyError(turn_id)
    if row["status"] not in {"queued", "running"}:
        raise ValueError("该回合已经结束")
    with _manager_lock:
        session = _sessions.get(project_id)
    if session and session._active_turn_db_id == turn_id:
        if session._turn_done.is_set():
            raise ValueError("该回合已结束，正在保存版本")
        session.cancel()
        with db() as conn:
            pending = conn.execute("SELECT id FROM workspace_approvals WHERE turn_id=? AND status='pending'", (turn_id,)).fetchall()
        for approval in pending:
            workspace_service.resolve_approval(approval["id"], "cancel", project_id)
        workspace_service.append_turn_event(turn_id, "agent.status", {"message": "已请求停止本轮"})
        return {"ok": True, "status": "cancelling"}
    workspace_service.finalize_turn(turn_id, status="cancelled", error="用户取消了本轮")
    return {"ok": True, "status": "cancelled"}


def close_session(project_id: str) -> None:
    with _manager_lock:
        session = _sessions.pop(project_id, None)
        _start_locks.pop(project_id, None)
    if session:
        session.close()


def shutdown_all() -> None:
    with _manager_lock:
        sessions = list(_sessions.values())
        _sessions.clear()
    for session in sessions:
        session.close()


def session_status() -> dict[str, Any]:
    with _manager_lock:
        items = [
            {
                "projectId": project_id,
                "connectionName": session.connection["name"],
                "threadId": session.thread_id,
                "busy": session.busy(),
                "pid": session.process.pid,
                "idleSeconds": round(session.idle_seconds(), 1),
            }
            for project_id, session in _sessions.items()
        ]
    state = connections()
    active = current_connection(state)
    home = str(connection_home(active))
    import tomllib
    try:
        with (Path(home).expanduser()/"config.toml").open("rb") as config_file:
            config = tomllib.load(config_file)
    except (OSError, ValueError):
        config = {}
    return {"kind": "codex-app-server", "executable": str(resolve_executable(active) or ""), "sessions": items,
            "active":state["active"], "connections":[
                {**p,"executable":str(resolve_executable(p) or ""),"resolvedHome":str(connection_home(p))}
                for p in state["items"]
            ],
            "localModel": str(config.get("model") or ""), "localEffort":str(config.get("model_reasoning_effort") or ""),
            "models": _local_chat_models(active)}


def _reaper() -> None:
    while True:
        time.sleep(60)
        stale_sessions: list[_AppServerSession] = []
        with _manager_lock:
            stale = [
                project_id
                for project_id, session in _sessions.items()
                if not session.busy() and session.idle_seconds() > IDLE_TIMEOUT_SECONDS
            ]
            for project_id in stale:
                stale_sessions.append(_sessions.pop(project_id))
        for session in stale_sessions:
            session.close()


def start_reaper() -> None:
    if not any(thread.name == "pmh-appserver-reaper" for thread in threading.enumerate()):
        threading.Thread(target=_reaper, name="pmh-appserver-reaper", daemon=True).start()
