from __future__ import annotations

import json
import os
import queue
import shutil
import subprocess
import tempfile
import threading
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
from .schema import CREATIVE_TURN_SCHEMA


def _resolve_command(command: str) -> str | None:
    if not command:
        return None
    path = Path(command).expanduser()
    if path.is_file():
        return str(path)
    return shutil.which(command)


def _extract_message(payload: dict[str, Any]) -> str | None:
    item = payload.get("item")
    if isinstance(item, dict) and item.get("type") in {
        "agent_message",
        "assistant_message",
        "message",
    }:
        text = item.get("text") or item.get("content")
        if isinstance(text, str) and text.strip():
            return text.strip()
    text = payload.get("text") or payload.get("content") or payload.get("message")
    if isinstance(text, str) and text.strip():
        return text.strip()
    return None


class GenericCLIProvider(CreativeAgentProvider):
    def __init__(
        self,
        *,
        provider_id: str,
        label: str,
        config: dict[str, Any],
    ) -> None:
        self.command = _resolve_command(str(config.get("command") or "").strip())
        self.args = [
            str(value)
            for value in config.get("args") or []
            if str(value).strip()
        ]
        self.prompt_mode = str(config.get("promptMode") or "stdin")
        self.output_format = str(config.get("outputFormat") or "text")
        models = [
            str(value).strip()
            for value in config.get("models") or []
            if str(value).strip()
        ] or ["default"]
        default_model = str(config.get("defaultModel") or models[0])
        if default_model not in models:
            models.insert(0, default_model)
        available = self.command is not None
        self.descriptor = ProviderDescriptor(
            id=provider_id,
            label=label,
            provider_type="cli",
            available=available,
            authenticated=available,
            status="ready" if available else "missing",
            detail=self.command or "未找到 CLI 命令",
            models=tuple(
                ProviderModel(
                    id=model,
                    label=model,
                    is_default=model == default_model,
                    capabilities={
                        "structuredOutput": True,
                        "cancellable": True,
                    },
                )
                for model in models
            ),
            capabilities=ProviderCapabilities(
                streaming=self.output_format == "jsonl",
                structured_output=True,
                cancellable=True,
            ),
        )

    def _command(self, *, prompt: str, model_id: str, schema: Path, context: Path) -> list[str]:
        command = [self.command or ""]
        for value in self.args:
            command.append(
                value.replace("{model}", model_id)
                .replace("{schema}", str(schema))
                .replace("{context}", str(context))
                .replace("{prompt}", prompt)
            )
        if self.prompt_mode == "arg" and "{prompt}" not in " ".join(self.args):
            command.append(prompt)
        return command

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
        if not self.command:
            raise RuntimeError("CLI Agent 不存在或不可执行")
        prompt = (
            "你是 Personal Motion Hub 的动效创作 Agent。"
            "输出必须符合 JSON Schema，不得执行任意命令或修改数据库。"
            "不得编造上下文中不存在的精确色值、字体或素材 ID；"
            "涉及具体视觉参数时必须以工具结果和上下文为准。"
            "信息不足时集中提问并提供 recommendedAnswer。\n\n"
            "需要更多素材信息时可先输出 tool_requests，最终输出 creative_plan。\n\n"
            f"上下文：{json.dumps(context, ensure_ascii=False)}\n\n"
            f"用户本轮消息：{user_text}"
        )
        with tempfile.TemporaryDirectory(prefix="pmh-agent-cli-") as temp_dir:
            schema = Path(temp_dir) / "schema.json"
            context_path = Path(temp_dir) / "context.json"
            schema.write_text(
                json.dumps(CREATIVE_TURN_SCHEMA, ensure_ascii=False),
                encoding="utf-8",
            )
            context_path.write_text(
                json.dumps(
                    {"context": context, "message": user_text},
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )
            process = subprocess.Popen(
                self._command(
                    prompt=prompt,
                    model_id=model_id,
                    schema=schema,
                    context=context_path,
                ),
                cwd=str(ROOT),
                env={
                    **os.environ,
                    "HOME": str(Path.home()),
                },
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
            )
            if process.stdin and self.prompt_mode == "stdin":
                process.stdin.write(prompt)
                process.stdin.close()
            elif process.stdin:
                process.stdin.close()

            output_queue: queue.Queue[str | None] = queue.Queue()

            def read_output() -> None:
                assert process.stdout is not None
                try:
                    for line in process.stdout:
                        output_queue.put(line)
                finally:
                    output_queue.put(None)

            threading.Thread(
                target=read_output,
                name=f"pmh-agent-output-{process.pid}",
                daemon=True,
            ).start()
            raw_lines: list[str] = []
            message = ""
            event_seq = 0
            while True:
                if cancel_event and cancel_event.is_set():
                    process.terminate()
                    try:
                        process.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait(timeout=5)
                    raise ProviderCancelled("Agent CLI 回合已取消")
                try:
                    line = output_queue.get(timeout=0.2)
                except queue.Empty:
                    continue
                if line is None:
                    break
                text = line.strip()
                if not text:
                    continue
                raw_lines.append(text)
                if len(raw_lines) > 200:
                    raw_lines.pop(0)
                if self.output_format == "jsonl":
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
                raise RuntimeError("\n".join(raw_lines[-20:])[-2000:] or "CLI Agent 执行失败")
            if self.output_format == "text":
                message = "\n".join(raw_lines).strip()
            if not message:
                raise RuntimeError("CLI Agent 未返回可用消息")
            return ProviderTurnResult(
                text=message,
                metadata={"command": self.command},
            )
