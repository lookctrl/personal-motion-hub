import json
import os
import sys
import threading
import time
from pathlib import Path

from backend.providers import codex_app_server
from backend.providers.base import ProviderCancelled
from backend.providers.codex_app_server import (
    CodexAppServerProvider,
    extract_json_object,
)
from backend.providers.config_store import _normalise_config
from backend.providers.registry import build_provider
from backend.services.agent_tools import TOOL_SPECS


FAKE_SERVER = Path(__file__).with_name("fake_codex_app_server.py")


def _provider(tmp_path, monkeypatch, mode):
    log_path = tmp_path / "requests.jsonl"
    monkeypatch.setenv("PMH_FAKE_MODE", mode)
    monkeypatch.setenv("PMH_FAKE_LOG", str(log_path))
    provider = CodexAppServerProvider(
        provider_id="codex-app-server",
        label="Codex App Server",
        config={
            "command": sys.executable,
            "args": [str(FAKE_SERVER)],
            "isolatedHome": False,
            "disableFeatures": [],
            "timeoutSeconds": 60,
            "models": ["default"],
            "defaultModel": "default",
        },
    )
    return provider, log_path


def _log(path: Path) -> list[dict]:
    if not path.is_file():
        return []
    return [
        json.loads(line)
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]


def _run(provider, events, cancel_event=None):
    return provider.run_turn(
        user_text="做一条 8 秒动效。",
        context={"conversationId": "c1"},
        model_id="default",
        provider_session_id=None,
        on_event=events.append,
        cancel_event=cancel_event,
    )


def test_turn_runs_whitelisted_tool_and_returns_plan(tmp_path, monkeypatch):
    provider, log_path = _provider(tmp_path, monkeypatch, "tool")
    calls: list[tuple[str, dict]] = []

    def fake_tool(name, arguments):
        calls.append((name, arguments))
        return {"items": [{"id": "m1"}], "total": 1}

    monkeypatch.setattr(codex_app_server, "execute_agent_tool", fake_tool)
    events: list[dict] = []
    result = _run(provider, events)

    assert calls == [
        ("search_motions", {"query": "大字入场", "status": "adopted", "limit": 3})
    ]
    assert extract_json_object(result.text) is not None
    assert result.metadata["toolCalls"] == ["search_motions"]
    assert result.metadata["threadId"] == "thread-1"
    assert any(event["type"] == "agent.tool_requests" for event in events)
    assert any(
        event["type"] == "agent.tool_result" and event["payload"]["ok"]
        for event in events
    )

    entries = _log(log_path)
    thread_start = next(item for item in entries if item["method"] == "thread/start")
    params = thread_start["params"]
    assert params["ephemeral"] is True
    assert params["sandbox"] == "read-only"
    assert params["approvalPolicy"] == "never"
    assert {tool["name"] for tool in params["dynamicTools"]} == {
        spec["name"] for spec in TOOL_SPECS
    }
    assert "JSON Schema" in params["baseInstructions"]
    turn_start = next(item for item in entries if item["method"] == "turn/start")
    assert turn_start["params"]["sandboxPolicy"] == {
        "type": "readOnly",
        "networkAccess": False,
    }
    assert "project" in turn_start["params"]["outputSchema"]["required"]
    tool_response = next(
        item for item in entries if item["method"] == "tool-response"
    )
    assert tool_response["params"]["result"]["success"] is True
    assert "m1" in tool_response["params"]["result"]["contentItems"][0]["text"]


def test_approval_requests_are_denied(tmp_path, monkeypatch):
    provider, log_path = _provider(tmp_path, monkeypatch, "approval")
    events: list[dict] = []
    result = _run(provider, events)

    assert result.metadata["denied"] == ["item/commandExecution/requestApproval"]
    assert any(event["type"] == "agent.approval_denied" for event in events)
    assert extract_json_object(result.text) is not None
    approval = next(
        item for item in _log(log_path) if item["method"] == "approval-response"
    )
    assert "error" in approval["params"]


def test_non_json_reply_triggers_one_repair_turn(tmp_path, monkeypatch):
    provider, log_path = _provider(tmp_path, monkeypatch, "non_json")
    events: list[dict] = []
    result = _run(provider, events)

    assert extract_json_object(result.text) is not None
    assert result.metadata["repairAttempts"] == 1
    assert any(event["type"] == "agent.repair" for event in events)
    turns = [item for item in _log(log_path) if item["method"] == "turn/start"]
    assert len(turns) == 2
    assert "不是合法的 JSON" in turns[1]["params"]["input"][0]["text"]


def test_turn_can_be_cancelled(tmp_path, monkeypatch):
    provider, log_path = _provider(tmp_path, monkeypatch, "hang")
    cancel_event = threading.Event()
    outcome: dict[str, BaseException] = {}

    def worker() -> None:
        try:
            _run(provider, [], cancel_event)
        except BaseException as exc:  # captured for assertions
            outcome["error"] = exc

    thread = threading.Thread(target=worker, daemon=True)
    thread.start()
    deadline = time.time() + 10
    while time.time() < deadline:
        if any(item["method"] == "turn/start" for item in _log(log_path)):
            break
        time.sleep(0.05)
    cancel_event.set()
    thread.join(timeout=20)
    assert not thread.is_alive()
    assert isinstance(outcome.get("error"), ProviderCancelled)


def test_probe_reports_model_without_running_a_turn(tmp_path, monkeypatch):
    provider, log_path = _provider(tmp_path, monkeypatch, "plan")
    result = provider.probe()

    assert result["ok"] is True
    assert result["model"] == "fake-model"
    assert result["codexHome"] == "/tmp/fake-codex-home"
    assert not any(item["method"] == "turn/start" for item in _log(log_path))


def test_config_is_normalised_and_built():
    config = _normalise_config(
        "codex-app-server",
        {
            "sandbox": "bogus",
            "approvalPolicy": "bogus",
            "timeoutSeconds": "5",
            "repairAttempts": 9,
            "disableFeatures": ["shell_tool", ""],
            "args": ["--", ""],
        },
    )
    assert config["sandbox"] == "read-only"
    assert config["approvalPolicy"] == "never"
    assert config["timeoutSeconds"] == 30
    assert config["repairAttempts"] == 2
    assert config["disableFeatures"] == ["shell_tool"]
    assert config["args"] == ["--"]
    assert config["isolatedHome"] is True

    provider = build_provider(
        {
            "id": "codex-app-server",
            "kind": "codex-app-server",
            "label": "Codex App Server",
            "config": config,
        }
    )
    assert isinstance(provider, CodexAppServerProvider)
    assert provider.descriptor.provider_type == "app-server"
    assert provider.descriptor.capabilities.structured_output is False
    assert provider.descriptor.capabilities.resumable_session is False


def test_real_app_server_turn_when_enabled():
    if os.environ.get("PMH_RUN_APPSERVER_TESTS") != "1":
        return
    provider = CodexAppServerProvider(
        provider_id="codex-app-server",
        label="Codex App Server",
        config={"timeoutSeconds": 300, "models": ["default"], "defaultModel": "default"},
    )
    if not provider.descriptor.available:
        return
    events: list[dict] = []
    result = provider.run_turn(
        user_text="做一条 8 秒 16:9 的产品发布动效。",
        context={
            "conversationId": "integration",
            "recentMessages": [],
            "currentArtifacts": {},
        },
        model_id="default",
        provider_session_id=None,
        on_event=events.append,
    )
    assert extract_json_object(result.text) is not None
