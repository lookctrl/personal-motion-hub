from backend import mcp_server


def test_mcp_initialize_and_tool_listing():
    initialized = mcp_server._handle(
        {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {"protocolVersion": "2024-11-05"},
        }
    )
    assert initialized["result"]["protocolVersion"] == "2024-11-05"
    assert "tools" in initialized["result"]["capabilities"]

    listed = mcp_server._handle(
        {"jsonrpc": "2.0", "id": 2, "method": "tools/list"}
    )
    names = {tool["name"] for tool in listed["result"]["tools"]}
    assert "pmh_search_motions" in names
    assert "pmh_smoke_motion" in names
    assert "pmh_finalize_work" not in names


def test_mcp_tool_call_stays_inside_domain_api(monkeypatch):
    calls = []

    def fake_request(method, path, *, params=None, payload=None):
        calls.append((method, path, params, payload))
        return {"items": [{"id": "test-motion"}], "total": 1}

    monkeypatch.setattr(mcp_server, "_request", fake_request)
    response = mcp_server._handle(
        {
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/call",
            "params": {
                "name": "pmh_search_motions",
                "arguments": {"query": "大字入场", "status": "adopted"},
            },
        }
    )
    assert response["result"]["isError"] is False
    assert response["result"]["structuredContent"]["total"] == 1
    assert calls[0][0] == "GET"
    assert calls[0][1] == "/api/motions"


def test_mcp_cannot_publish_works_without_user_ui_confirmation():
    response = mcp_server._handle(
        {
            "jsonrpc": "2.0",
            "id": 4,
            "method": "tools/call",
            "params": {
                "name": "pmh_finalize_work",
                "arguments": {"projectId": "project", "confirmedByUser": True},
            },
        }
    )
    assert response["result"]["isError"] is True


def test_project_tools_use_workspaces(monkeypatch):
    calls=[]
    def capture(method, path, **kw):
        calls.append((method,path,kw))
        return {}
    monkeypatch.setattr(mcp_server, "_request", capture)
    mcp_server._call_tool("pmh_create_studio_project", {"prompt":"test", "permission":"full"})
    mcp_server._call_tool("pmh_render_project", {"projectId":"example"})
    assert calls[0] == ("POST","/api/workspaces",{"payload":{"prompt":"test"}})
    assert calls[1][1] == "/api/workspaces/example/render"
    mcp_server._call_tool("pmh_create_studio_project", {"prompt": "auto", "durationMode": "auto", "fps": 60})
    assert calls[2][2]["payload"] == {"prompt": "auto", "durationMode": "auto", "fps": 60}
