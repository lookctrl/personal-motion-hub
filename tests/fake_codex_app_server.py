"""Minimal stand-in for `codex app-server` used by the provider tests.

It speaks newline-delimited JSON-RPC on stdio and behaves according to
PMH_FAKE_MODE. Every received request is appended to PMH_FAKE_LOG so tests can
assert on the parameters the provider sends.
"""

from __future__ import annotations

import json
import os
import sys
import time


PLAN_TEXT = json.dumps(
    {
        "responseType": "creative_plan",
        "assistantMessage": "计划已生成。",
        "readyToPlan": True,
        "questions": [],
        "project": {
            "title": "测试",
            "prompt": "测试",
            "keyMessage": "测试",
            "cta": "",
            "recipeKey": "launch",
            "aspectRatio": "16:9",
            "width": 1280,
            "height": 720,
            "fps": 30,
            "durationSeconds": 8,
            "styleId": "",
            "fontId": "",
            "motionIds": [],
            "referenceMotionIds": [],
            "soundId": "",
            "soundEnabled": False,
            "bgmId": "",
            "bgmEnabled": False,
            "bgmVolume": 0.18,
            "referenceVideoIds": [],
            "referenceStyleSummary": "",
        },
        "script": {"sections": [{"title": "开场", "narration": "", "onScreenText": "测试"}]},
        "storyboard": {
            "scenes": [
                {
                    "sceneKind": "open",
                    "headline": "测试",
                    "body": "测试",
                    "durationSeconds": 8,
                    "motionId": "",
                }
            ]
        },
        "assumptions": [],
        "warnings": [],
    },
    ensure_ascii=False,
)


def log(entry: dict) -> None:
    path = os.environ.get("PMH_FAKE_LOG")
    if not path:
        return
    with open(path, "a", encoding="utf-8") as handle:
        handle.write(json.dumps(entry, ensure_ascii=False) + "\n")


def send(payload: dict) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def main() -> int:
    mode = os.environ.get("PMH_FAKE_MODE", "plan")
    turns = 0
    while True:
        line = sys.stdin.readline()
        if not line:
            break
        line = line.strip()
        if not line:
            continue
        try:
            message = json.loads(line)
        except json.JSONDecodeError:
            continue
        method = message.get("method")
        params = message.get("params") or {}
        log({"direction": "in", "method": method, "params": params, "id": message.get("id")})
        if method == "initialize":
            send(
                {
                    "jsonrpc": "2.0",
                    "id": message["id"],
                    "result": {
                        "userAgent": "fake-codex/0.1",
                        "codexHome": "/tmp/fake-codex-home",
                        "platformFamily": "unix",
                        "platformOs": "macos",
                    },
                }
            )
            continue
        if method == "thread/start":
            send(
                {
                    "jsonrpc": "2.0",
                    "id": message["id"],
                    "result": {
                        "thread": {"id": "thread-1", "ephemeral": True, "environments": []},
                        "model": "fake-model",
                        "modelProvider": "fake",
                        "sandbox": {"type": "readOnly", "networkAccess": False},
                    },
                }
            )
            continue
        if method == "turn/start":
            turns += 1
            send(
                {
                    "jsonrpc": "2.0",
                    "id": message["id"],
                    "result": {"turn": {"id": f"turn-{turns}", "status": "inProgress"}},
                }
            )
            if mode == "tool":
                send(
                    {
                        "jsonrpc": "2.0",
                        "id": 5000 + turns,
                        "method": "item/tool/call",
                        "params": {
                            "threadId": "thread-1",
                            "turnId": f"turn-{turns}",
                            "callId": "call-1",
                            "namespace": None,
                            "tool": "search_motions",
                            "arguments": {"query": "大字入场", "status": "adopted", "limit": 3},
                        },
                    }
                )
                # Wait for the client's tool response before finishing the turn.
                deadline = time.time() + 20
                while time.time() < deadline:
                    reply = sys.stdin.readline()
                    if not reply:
                        return 0
                    try:
                        payload = json.loads(reply)
                    except json.JSONDecodeError:
                        continue
                    log({"direction": "in", "method": "tool-response", "params": payload})
                    if payload.get("id") == 5000 + turns:
                        break
            if mode == "approval":
                send(
                    {
                        "jsonrpc": "2.0",
                        "id": 6000 + turns,
                        "method": "item/commandExecution/requestApproval",
                        "params": {"threadId": "thread-1", "turnId": f"turn-{turns}"},
                    }
                )
                deadline = time.time() + 20
                while time.time() < deadline:
                    reply = sys.stdin.readline()
                    if not reply:
                        return 0
                    try:
                        payload = json.loads(reply)
                    except json.JSONDecodeError:
                        continue
                    log({"direction": "in", "method": "approval-response", "params": payload})
                    if payload.get("id") == 6000 + turns:
                        break
            if mode == "hang":
                time.sleep(60)
                return 0
            text = PLAN_TEXT
            if mode == "non_json" and turns == 1:
                text = "这是自然语言回复，不是 JSON。"
            send(
                {
                    "jsonrpc": "2.0",
                    "method": "item/completed",
                    "params": {
                        "threadId": "thread-1",
                        "turnId": f"turn-{turns}",
                        "item": {"type": "agentMessage", "id": f"msg-{turns}", "text": text},
                    },
                }
            )
            send(
                {
                    "jsonrpc": "2.0",
                    "method": "turn/completed",
                    "params": {
                        "threadId": "thread-1",
                        "turn": {"id": f"turn-{turns}", "status": "completed", "error": None},
                    },
                }
            )
            continue
        if method == "turn/interrupt":
            log({"direction": "in", "method": "interrupt", "params": params})
            continue
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
