"""Minimal stand-in for `codex app-server` used by workspace tests.

Speaks newline-delimited JSON-RPC on stdio. The behaviour is driven by
PMH_FAKE_MODE (ok | approval | cancel | fail) and every message is appended
to PMH_FAKE_LOG so tests can assert on the protocol.
"""

from __future__ import annotations

import json
import os
import sys
import time


def main() -> int:
    mode = os.environ.get("PMH_FAKE_MODE", "ok")
    log_path = os.environ.get("PMH_FAKE_LOG", "")
    turns = 0
    current_thread = "thread-ws-1"
    active_turn_id = ""
    pending_approval_id: int | None = None
    waiting_interrupt = False
    pending_question = False
    steered = False

    def log(entry: dict) -> None:
        if not log_path:
            return
        with open(log_path, "a", encoding="utf-8") as handle:
            handle.write(json.dumps(entry, ensure_ascii=False) + "\n")

    def send(payload: dict) -> None:
        sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
        sys.stdout.flush()

    def complete(status: str, error: object = None) -> None:
        timing = {"durationMs": 4_497_309, "completedAt": 1_798_655_859} if mode == "timed" else {}
        send(
            {
                "jsonrpc": "2.0",
                "method": "turn/completed",
                "params": {
                    "threadId": current_thread,
                    "turn": {"id": active_turn_id, "status": status, "error": error, **timing},
                },
            }
        )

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
        log(message)
        if pending_approval_id is not None and message.get("id") == pending_approval_id:
            pending_approval_id = None
            complete("completed")
            continue
        method = message.get("method")
        params = message.get("params") or {}
        if mode == "efforts" and method == "model/list":
            if not params.get("cursor"):
                result = {"data": [{"id": "fixed", "supportedReasoningEfforts": []},
                                   {"id": "hidden", "hidden": True}], "nextCursor": "page2"}
            else:
                result = {"data": [{"id": "fake-model", "defaultReasoningEffort": "high",
                                    "supportedReasoningEfforts": [{"reasoningEffort": level} for level in
                                        ("low", "medium", "high", "xhigh", "max", "max")]}]}
            send({"id": message["id"], "result": result})
            continue
        if method in ("model/list", "skills/list", "collaborationMode/list", "mcpServerStatus/list"):
            result = {
                "model/list":[{"id":"fake-model","model":"fake-model","displayName":"模拟模型","isDefault":True,
                               "supportedReasoningEfforts":[{"reasoningEffort":"medium"},{"reasoningEffort":"high"}]}],
                "skills/list":[{"skills":[{"name":"personal-motion-hub","path":"../skills/personal-motion-hub/SKILL.md","enabled":True}]}],
                "collaborationMode/list":[{"mode":"plan"},{"mode":"default"}],
                "mcpServerStatus/list":[{"name":"local-test"}],
            }
            send({"id":message["id"],"result":{"data":result[method]}})
            continue
        if method == "thread/fork":
            send({"id":message["id"],"result":{"thread":{"id":"forked-thread"},"model":"fake-model"}})
            continue
        if method == "thread/compact/start":
            send({"id":message["id"],"result":{}})
            active_turn_id = "compact-1"
            current_thread = params["threadId"]
            complete("completed")
            continue
        if method == "turn/steer":
            steered = True
            send({"id":message["id"],"result":{"turnId":active_turn_id}})
            if mode == "steer":
                complete("completed")
            continue
        if pending_question and message.get("id")==7201:
            pending_question=False
            answer=message.get("result",{}).get("answers",{}).get("color",{}).get("answers",[])
            text="**配色已确定** · "+", ".join(answer)+"。"+(" 已收到补充要求。" if steered else "")
            send({"method":"item/completed","params":{"item":{"id":"m1","type":"agentMessage","text":text}}})
            complete("completed")
            continue
        if method == "initialize":
            send({"jsonrpc": "2.0", "id": message["id"], "result": {"userAgent": "fake-workspace/0.1"}})
            continue
        if method == "thread/start":
            thread_id = f"fresh-{os.getpid()}" if mode.startswith("disconnect") else "thread-ws-1"
            send(
                {
                    "jsonrpc": "2.0",
                    "id": message["id"],
                    "result": {"thread": {"id": thread_id, "ephemeral": False},"model":"fake-model"},
                }
            )
            continue
        if method == "thread/resume":
            send(
                {
                    "jsonrpc": "2.0",
                    "id": message["id"],
                    "result": {"thread": {"id": params.get("threadId") or "thread-ws-1"}},
                }
            )
            continue
        if method == "turn/start":
            current_thread = params["threadId"]
            turns += 1
            active_turn_id = f"turn-{turns}"
            send(
                {
                    "jsonrpc": "2.0",
                    "id": message["id"],
                    "result": {"turn": {"id": active_turn_id, "status": "inProgress"}},
                }
            )
            if mode in ("questions","steer","mcp") and turns == 1:
                send({"method":"item/agentMessage/delta","params":{"itemId":"progress","delta":"正在检查 **画面**。"}})
                send({"method":"turn/plan/updated","params":{"plan":[{"step":"读取项目","status":"completed"},{"step":"确定片头配色","status":"inProgress"}]}})
                send({"method":"item/commandExecution/outputDelta","params":{"itemId":"cmd","delta":"index.html"}})
                send({"method":"turn/diff/updated","params":{"diff":"- coral\n+ blue"}})
                send({"method":"thread/tokenUsage/updated","params":{"tokenUsage":{"modelContextWindow":10000,"last":{"totalTokens":1200}}}})
                if mode=="questions":
                    pending_question=True
                    send({"id":7201,"method":"item/tool/requestUserInput","params":{"questions":[
                        {"id":"color","header":"配色","question":"片头使用哪种配色？","isOther":True,"options":[
                        {"label":"深蓝色","description":"夜间基调"},{"label":"浅橙色","description":"暖色调"}]}]}})
                elif mode=="mcp":
                    pending_approval_id=7202
                    send({"id":7202,"method":"mcpServer/elicitation/request","params":{
                        "mode":"form","serverName":"local-test","message":"选择尺寸",
                        "requestedSchema":{"properties":{"width":{"type":"integer"}},"required":["width"]}}})
                else:
                    waiting_interrupt=True
            elif mode == "approval":
                pending_approval_id = 6000 + turns
                send(
                    {
                        "jsonrpc": "2.0",
                        "id": pending_approval_id,
                        "method": "item/commandExecution/requestApproval",
                        "params": {
                            "threadId": current_thread,
                            "turnId": active_turn_id,
                            "command": "rm -rf /tmp/never",
                        },
                    }
                )
            elif mode == "cancel":
                # Simulate a partially written workspace so the cancelled turn
                # produces a new (incomplete) snapshot.
                os.makedirs("notes", exist_ok=True)
                with open(os.path.join("notes", "cancel-draft.md"), "w", encoding="utf-8") as handle:
                    handle.write("draft\n")
                waiting_interrupt = True
            elif mode.startswith("disconnect") and (
                mode == "disconnect" or not os.path.exists("notes/partial.md")
            ):
                if mode == "disconnect-once":
                    with open("notes/partial.md", "w", encoding="utf-8") as handle:
                        handle.write("已保存的分镜")
                reason = "stream disconnected before completion: stream closed before response.completed"
                for attempt in range(1, 6):
                    time.sleep(float(os.environ.get("PMH_FAKE_RETRY_DELAY", "0")))
                    send({"method": "error", "params": {"willRetry": True,
                          "threadId": current_thread, "turnId": active_turn_id, "error": {
                              "message": f"Reconnecting... {attempt}/5",
                              "codexErrorInfo": {"responseStreamDisconnected": {"httpStatusCode": None}},
                              "additionalDetails": reason}}})
                error = {"message": reason, "codexErrorInfo": "other", "additionalDetails": None}
                send({"method": "error", "params": {"willRetry": False, "error": error}})
                complete("failed", error)
            elif mode == "fail":
                complete("failed", {"message": "boom"})
            else:
                send(
                    {
                        "jsonrpc": "2.0",
                        "method": "item/agentMessage/delta",
                        "params": {
                            "threadId": current_thread,
                            "turnId": active_turn_id,
                            "itemId": "msg-1",
                            "delta": "已更新 index.html。",
                        },
                    }
                )
                send(
                    {
                        "jsonrpc": "2.0",
                        "method": "item/started",
                        "params": {
                            "threadId": current_thread,
                            "turnId": active_turn_id,
                            "item": {"type": "commandExecution", "id": "cmd-1", "command": "hyperframes lint"},
                        },
                    }
                )
                send(
                    {
                        "jsonrpc": "2.0",
                        "method": "item/completed",
                        "params": {
                            "threadId": current_thread,
                            "turnId": active_turn_id,
                            "item": {
                                "type": "commandExecution",
                                "id": "cmd-1",
                                "command": "hyperframes lint",
                                "exitCode": 0,
                                "status": "completed",
                            },
                        },
                    }
                )
                send(
                    {
                        "jsonrpc": "2.0",
                        "method": "item/completed",
                        "params": {
                            "threadId": current_thread,
                            "turnId": active_turn_id,
                            "item": {"type": "agentMessage", "id": "msg-1", "text": "已完成本轮修改：index.html。"},
                        },
                    }
                )
                complete("completed")
            continue
        if method == "turn/interrupt":
            if waiting_interrupt:
                waiting_interrupt = False
                complete("interrupted")
            continue
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
