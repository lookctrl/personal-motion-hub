import pytest

from backend.services.agent_tools import execute_agent_tool, tool_protocol


def test_agent_tool_protocol_is_whitelisted_and_compact():
    protocol = tool_protocol()
    names = {tool["name"] for tool in protocol["tools"]}
    assert "search_motions" in names
    assert "search_bgm" in names
    assert "delete_motion" not in names
    assert protocol["maxToolRounds"] == 4

    result = execute_agent_tool(
        "search_motions",
        {"query": "大字逐字入场", "status": "adopted", "limit": 3},
    )
    assert "items" in result
    assert len(result["items"]) <= 3
    if result["items"]:
        assert {
            "id",
            "title",
            "status",
            "runtimeStatus",
            "runtimeMode",
        } <= set(result["items"][0])


def test_agent_tool_rejects_unknown_or_incomplete_calls():
    with pytest.raises(ValueError, match="白名单"):
        execute_agent_tool("delete_motion", {"motionId": "x"})
    with pytest.raises(ValueError, match="缺少参数"):
        execute_agent_tool("get_motion", {})
