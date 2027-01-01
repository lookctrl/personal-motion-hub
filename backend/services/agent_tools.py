from __future__ import annotations

from typing import Any

from .background_music import list_background_music
from .collected import extract_collected_frames, list_collected
from .library_assets import search_fonts, search_sounds, search_styles
from .motions import get_motion, search_motions


TOOL_SPECS: tuple[dict[str, Any], ...] = (
    {
        "name": "search_motions",
        "description": "检索动效库。正式库优先；候选结果只作参考，需适配与冒烟后才能转正。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "status": {
                    "type": "string",
                    "enum": ["adopted", "candidate", "all"],
                },
                "category": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 30},
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_motion",
        "description": "查看一个动效的完整说明、许可与运行状态。",
        "inputSchema": {
            "type": "object",
            "properties": {"motionId": {"type": "string"}},
            "required": ["motionId"],
            "additionalProperties": False,
        },
    },
    {
        "name": "search_styles",
        "description": "检索视觉风格与配色。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "group": {
                    "type": "string",
                    "enum": ["all", "atlas", "palette"],
                },
                "limit": {"type": "integer", "minimum": 1, "maximum": 20},
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    },
    {
        "name": "search_fonts",
        "description": "检索本地可用字体。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 30},
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    },
    {
        "name": "search_sounds",
        "description": "检索本地音效。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "category": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 30},
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    },
    {
        "name": "search_bgm",
        "description": "检索工作台背景音乐，返回 analysisStatus 与 analysisSummary。库内曲目均可直接用于项目；已有信号分析时优先复用，使用后登记素材 ID。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 30},
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    },
    {
        "name": "search_references",
        "description": "搜索优秀视频集。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 20},
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    },
    {
        "name": "reference_frames",
        "description": "抽取参考视频关键帧并返回本机图片 URL。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "videoId": {"type": "integer", "minimum": 1},
                "count": {"type": "integer", "minimum": 1, "maximum": 12},
            },
            "required": ["videoId"],
            "additionalProperties": False,
        },
    },
)


def tool_protocol() -> dict[str, Any]:
    return {
        "responseTypes": {
            "tool_requests": {
                "responseType": "tool_requests",
                "assistantMessage": "string",
                "toolRequests": [
                    {
                        "name": "tool name",
                        "arguments": {"key": "value"},
                    }
                ],
            },
            "creative_plan": (
                "返回完整 CreativeTurn JSON，包含脚本、分镜、项目参数和素材 ID"
            ),
        },
        "tools": list(TOOL_SPECS),
        "maxToolRounds": 4,
        "rules": [
            "需要更多素材信息时先返回 tool_requests",
            "不要编造工具名称或素材 ID",
            "工具结果返回后继续同一轮创作任务",
            "工具轮次达到上限时必须直接返回 creative_plan，缺口写进 assumptions 和 warnings",
            "最终只能使用正式素材 ID 进入 motionIds",
            "候选素材只能进入 referenceMotionIds",
        ],
    }


def _compact_motion(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": item["id"],
        "title": item["title"],
        "summary": item.get("summary", ""),
        "looksLike": item.get("looksLike", ""),
        "useFor": item.get("useFor", ""),
        "avoidFor": item.get("avoidFor", ""),
        "category": item.get("category", ""),
        "durationSeconds": item.get("durationSeconds"),
        "previewUrl": item.get("previewUrl"),
        "posterUrl": item.get("posterUrl"),
        "license": item.get("license", ""),
        "status": item.get("status", ""),
        "runtimeStatus": item.get("runtimeStatus", ""),
        "runtimeMode": item.get("runtimeMode", ""),
    }


def execute_agent_tool(name: str, arguments: dict[str, Any]) -> dict[str, Any]:
    allowed = {tool["name"]: tool for tool in TOOL_SPECS}
    spec = allowed.get(name)
    if not spec:
        raise ValueError(f"工具 {name} 不在白名单中")
    required = spec["inputSchema"].get("required") or []
    missing = [key for key in required if key not in arguments]
    if missing:
        raise ValueError(f"工具 {name} 缺少参数：{', '.join(missing)}")
    if name == "search_motions":
        result = search_motions(
            str(arguments.get("query") or ""),
            status=str(arguments.get("status") or "adopted"),
            category=str(arguments.get("category") or ""),
            limit=min(30, max(1, int(arguments.get("limit") or 12))),
        )
        return {
            "items": [_compact_motion(item) for item in result["items"]],
            "total": result["total"],
            "semanticActive": result["semanticActive"],
        }
    if name == "get_motion":
        item = get_motion(
            str(arguments["motionId"]),
            include_adoption=True,
        )
        if not item:
            raise ValueError("动效不存在")
        return item
    if name == "search_styles":
        result = search_styles(
            str(arguments.get("query") or ""),
            group=str(arguments.get("group") or "all"),
            limit=min(20, max(1, int(arguments.get("limit") or 10))),
        )
        return {
            "items": [
                {
                    "id": item["id"],
                    "title": item.get("titleZh") or item["title"],
                    "summary": item.get("summary"),
                    "prompt": item.get("prompt"),
                    "palette": item.get("palette"),
                    "tokens": item.get("tokens"),
                }
                for item in result["items"]
            ],
            "total": result["total"],
        }
    if name == "search_fonts":
        result = search_fonts(
            str(arguments.get("query") or ""),
            limit=min(30, max(1, int(arguments.get("limit") or 15))),
        )
        return {
            "items": [
                {
                    "id": item["id"],
                    "title": item["title"],
                    "family": item["family"],
                    "description": item.get("descriptionZh") or item.get("description"),
                    "license": item.get("license"),
                }
                for item in result["items"]
            ],
            "total": result["total"],
        }
    if name == "search_sounds":
        result = search_sounds(
            str(arguments.get("query") or ""),
            scope="local",
            category=str(arguments.get("category") or ""),
            limit=min(30, max(1, int(arguments.get("limit") or 15))),
        )
        return {
            "items": [
                {
                    "id": item["id"],
                    "title": item.get("titleZh") or item["title"],
                    "category": item.get("category"),
                    "durationSeconds": item.get("durationSeconds"),
                    "fileUrl": item.get("fileUrl"),
                    "license": item.get("license"),
                }
                for item in result["items"]
            ],
            "total": result["total"],
        }
    if name == "search_bgm":
        result = list_background_music(
            str(arguments.get("query") or ""),
            include_pending=True,
            limit=min(30, max(1, int(arguments.get("limit") or 15))),
        )
        return {
            "items": result["items"],
            "total": result["total"],
        }
    if name == "search_references":
        return list_collected(
            str(arguments.get("query") or ""),
            limit=min(20, max(1, int(arguments.get("limit") or 10))),
        )
    if name == "reference_frames":
        return extract_collected_frames(
            int(arguments["videoId"]),
            count=min(12, max(1, int(arguments.get("count") or 6))),
        )
    raise ValueError(f"工具 {name} 尚未实现")
