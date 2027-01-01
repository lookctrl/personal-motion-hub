from __future__ import annotations

import json
import os
import sys
from typing import Any
from urllib.parse import quote, urlencode

import httpx


BASE_URL = os.environ.get("PMH_BASE_URL", "http://127.0.0.1:4780").rstrip("/")
PROTOCOL_VERSION = "2024-11-05"


def _tool(
    name: str,
    description: str,
    properties: dict[str, Any],
    required: list[str] | None = None,
) -> dict[str, Any]:
    return {
        "name": name,
        "description": description,
        "inputSchema": {
            "type": "object",
            "properties": properties,
            "required": required or [],
            "additionalProperties": False,
        },
    }


TOOLS = [
    _tool(
        "pmh_health",
        "检查 Personal Motion Hub 本地服务状态与素材数量。",
        {},
    ),
    _tool(
        "pmh_search_motions",
        "检索本地动效库。默认先查正式库；候选池结果只能作为参考。",
        {
            "query": {"type": "string"},
            "status": {
                "type": "string",
                "enum": ["adopted", "candidate", "all"],
                "default": "adopted",
            },
            "category": {"type": "string"},
            "limit": {"type": "integer", "minimum": 1, "maximum": 80},
        },
        ["query"],
    ),
    _tool(
        "pmh_get_motion",
        "查看单个动效素材、运行状态、许可与详情。",
        {"motionId": {"type": "string"}},
        ["motionId"],
    ),
    _tool(
        "pmh_audit_motion",
        "重新审计动效与首版 SceneGraph 渲染器的兼容状态。",
        {"motionId": {"type": "string"}},
        ["motionId"],
    ),
    _tool(
        "pmh_smoke_motion",
        "对候选动效运行 2 秒 Remotion 冒烟渲染；成功仍不代表用户已同意转正。",
        {"motionId": {"type": "string"}},
        ["motionId"],
    ),
    _tool(
        "pmh_search_styles",
        "检索视觉风格与配色。",
        {
            "query": {"type": "string"},
            "group": {
                "type": "string",
                "enum": ["all", "atlas", "palette"],
                "default": "all",
            },
            "limit": {"type": "integer", "minimum": 1, "maximum": 40},
        },
        ["query"],
    ),
    _tool(
        "pmh_search_fonts",
        "检索本地字体。",
        {
            "query": {"type": "string"},
            "kind": {
                "type": "string",
                "enum": ["all", "bundled", "system"],
                "default": "all",
            },
            "limit": {"type": "integer", "minimum": 1, "maximum": 80},
        },
        ["query"],
    ),
    _tool(
        "pmh_search_sounds",
        "检索本地音效或外站音效索引。",
        {
            "query": {"type": "string"},
            "scope": {
                "type": "string",
                "enum": ["local", "online", "all"],
                "default": "local",
            },
            "limit": {"type": "integer", "minimum": 1, "maximum": 50},
        },
        ["query"],
    ),
    _tool(
        "pmh_search_bgm",
        "检索本地背景音乐库，返回 analysisStatus 与 analysisSummary。已有信号分析时优先复用；库内曲目均可直接用于项目，使用后登记素材 ID。",
        {
            "query": {"type": "string"},
            "limit": {"type": "integer", "minimum": 1, "maximum": 100},
        },
        ["query"],
    ),
    _tool(
        "pmh_download_reference",
        "下载抖音等视频链接到优秀视频集，作为抽象风格参考，不得复用原片。",
        {"text": {"type": "string"}},
        ["text"],
    ),
    _tool(
        "pmh_analyze_reference",
        "抽取参考视频关键帧并生成抽象风格分析。",
        {"videoId": {"type": "integer", "minimum": 1}},
        ["videoId"],
    ),
    _tool(
        "pmh_list_references",
        "搜索优秀视频集。",
        {
            "query": {"type": "string"},
            "limit": {"type": "integer", "minimum": 1, "maximum": 100},
        },
    ),
    _tool(
        "pmh_create_studio_project",
        "创建 HyperFrames 起始项目。不会自动调用模型或发布作品。",
        {
            "title": {"type": "string"},
            "prompt": {"type": "string"},
            "width": {"type": "integer", "minimum": 64, "maximum": 4096},
            "height": {"type": "integer", "minimum": 64, "maximum": 4096},
            "fps": {"type": "integer", "enum": [24, 25, 30, 50, 60]},
            "durationMode": {"type": "string", "enum": ["fixed", "auto"],
                             "description": "auto 由 Agent 根据创作目标自行决定时长，fixed 使用指定秒数。"},
            "durationSeconds": {"type":"number", "minimum":2, "maximum":300},
            "reference": {"type": "object", "properties": {
                "videoId": {"type":"integer", "minimum":1},
                "url": {"type":"string"},
            }},
        },
        ["prompt"],
    ),
    _tool(
        "pmh_list_projects",
        "查看最近的动效项目。",
        {"limit": {"type": "integer", "minimum": 1, "maximum": 100}},
    ),
    _tool(
        "pmh_get_project",
        "查看项目、版本、渲染状态和最终验收信息。",
        {"projectId": {"type": "string"}},
        ["projectId"],
    ),
    _tool(
        "pmh_render_project",
        "从 HyperFrames 当前快照渲染 MP4。",
        {"projectId": {"type": "string"}},
        ["projectId"],
    ),
    _tool(
        "pmh_render_status",
        "读取动效项目最新渲染任务状态。",
        {"projectId": {"type": "string"}},
        ["projectId"],
    ),
    _tool(
        "pmh_list_works",
        "搜索已上作品集。",
        {"query": {"type": "string"}},
    ),
]


def _request(
    method: str,
    path: str,
    *,
    params: dict[str, Any] | None = None,
    payload: dict[str, Any] | None = None,
) -> Any:
    url = f"{BASE_URL}{path}"
    if params:
        clean = {
            key: value
            for key, value in params.items()
            if value is not None and value != ""
        }
        if clean:
            url += f"?{urlencode(clean)}"
    headers = {"X-PMH-Actor": "agent", "Content-Type": "application/json"}
    with httpx.Client(timeout=httpx.Timeout(360.0, connect=10.0)) as client:
        response = client.request(method, url, headers=headers, json=payload)
    if not response.is_success:
        try:
            detail = response.json().get("detail")
        except ValueError:
            detail = response.text
        raise RuntimeError(f"{response.status_code}: {detail}")
    return response.json()


def _call_tool(name: str, arguments: dict[str, Any]) -> Any:
    if name == "pmh_health":
        return _request("GET", "/api/health")
    if name == "pmh_search_motions":
        return _request(
            "GET",
            "/api/motions",
            params={
                "q": arguments.get("query", ""),
                "status": arguments.get("status", "adopted"),
                "category": arguments.get("category", ""),
                "limit": arguments.get("limit", 12),
            },
        )
    if name == "pmh_get_motion":
        motion_id = quote(str(arguments["motionId"]), safe="")
        return _request("GET", f"/api/motions/{motion_id}", params={"include_adoption": "true"})
    if name == "pmh_audit_motion":
        motion_id = quote(str(arguments["motionId"]), safe="")
        return _request("POST", f"/api/motions/{motion_id}/runtime-audit", payload={})
    if name == "pmh_smoke_motion":
        motion_id = quote(str(arguments["motionId"]), safe="")
        return _request("POST", f"/api/motions/{motion_id}/smoke-render", payload={})
    if name == "pmh_search_styles":
        return _request(
            "GET",
            "/api/styles",
            params={
                "q": arguments.get("query", ""),
                "group": arguments.get("group", "all"),
                "limit": arguments.get("limit", 12),
            },
        )
    if name == "pmh_search_fonts":
        return _request(
            "GET",
            "/api/fonts",
            params={
                "q": arguments.get("query", ""),
                "kind": arguments.get("kind", "all"),
                "limit": arguments.get("limit", 20),
            },
        )
    if name == "pmh_search_sounds":
        return _request(
            "GET",
            "/api/sounds",
            params={
                "q": arguments.get("query", ""),
                "scope": arguments.get("scope", "local"),
                "limit": arguments.get("limit", 20),
            },
        )
    if name == "pmh_search_bgm":
        return _request(
            "GET",
            "/api/bgm",
            params={
                "q": arguments.get("query", ""),
                "include_pending": "true",
                "limit": arguments.get("limit", 30),
            },
        )
    if name == "pmh_download_reference":
        return _request(
            "POST",
            "/api/collected/download",
            payload={"text": arguments.get("text", "")},
        )
    if name == "pmh_analyze_reference":
        video_id = int(arguments["videoId"])
        return _request("POST", f"/api/collected/{video_id}/analyze", payload={})
    if name == "pmh_list_references":
        return _request(
            "GET",
            "/api/collected",
            params={
                "q": arguments.get("query", ""),
                "limit": arguments.get("limit", 30),
            },
        )
    if name == "pmh_create_studio_project":
        return _request(
            "POST",
            "/api/workspaces",
            payload={k: arguments[k] for k in ("title","prompt","width","height","fps","durationMode","durationSeconds","reference") if k in arguments},
        )
    if name == "pmh_list_projects":
        return _request(
            "GET",
            "/api/workspaces",
            params={"limit": arguments.get("limit", 30)},
        )
    if name == "pmh_get_project":
        project_id = quote(str(arguments["projectId"]), safe="")
        return _request("GET", f"/api/workspaces/{project_id}")
    if name == "pmh_render_project":
        project_id = quote(str(arguments["projectId"]), safe="")
        return _request("POST", f"/api/workspaces/{project_id}/render", payload={})
    if name == "pmh_render_status":
        project_id = quote(str(arguments["projectId"]), safe="")
        return _request("GET", f"/api/workspaces/{project_id}/render")
    if name == "pmh_list_works":
        return _request(
            "GET",
            "/api/works",
            params={"q": arguments.get("query", "")},
        )
    raise KeyError(f"未知工具：{name}")


def _response(message_id: Any, result: Any) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": message_id, "result": result}


def _error(message_id: Any, code: int, message: str) -> dict[str, Any]:
    return {
        "jsonrpc": "2.0",
        "id": message_id,
        "error": {"code": code, "message": message},
    }


def _handle(message: dict[str, Any]) -> dict[str, Any] | None:
    method = message.get("method")
    message_id = message.get("id")
    if method == "initialize":
        requested = str((message.get("params") or {}).get("protocolVersion") or "")
        return _response(
            message_id,
            {
                "protocolVersion": requested or PROTOCOL_VERSION,
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": {
                    "name": "personal-motion-hub",
                    "version": "0.14.0",
                },
            },
        )
    if method == "notifications/initialized":
        return None
    if method == "ping":
        return _response(message_id, {})
    if method == "tools/list":
        return _response(message_id, {"tools": TOOLS})
    if method == "tools/call":
        params = message.get("params") or {}
        name = str(params.get("name") or "")
        arguments = params.get("arguments")
        if not isinstance(arguments, dict):
            arguments = {}
        try:
            data = _call_tool(name, arguments)
            text = json.dumps(data, ensure_ascii=False)
            return _response(
                message_id,
                {
                    "content": [{"type": "text", "text": text}],
                    "structuredContent": data,
                    "isError": False,
                },
            )
        except Exception as exc:
            return _response(
                message_id,
                {
                    "content": [{"type": "text", "text": str(exc)}],
                    "isError": True,
                },
            )
    return _error(message_id, -32601, f"不支持的 MCP 方法：{method}")


def main() -> None:
    for line in sys.stdin:
        text = line.strip()
        if not text:
            continue
        try:
            message = json.loads(text)
            if not isinstance(message, dict):
                raise ValueError("消息必须是对象")
            output = _handle(message)
        except Exception as exc:
            output = _error(None, -32700, str(exc))
        if output is not None:
            sys.stdout.write(json.dumps(output, ensure_ascii=False) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
