import os
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app import app
from backend.config import DATA_DIR


def test_health_and_catalog_contract():
    if not Path(DATA_DIR / "motion_hub.sqlite3").is_file():
        return
    with TestClient(app) as client:
        health = client.get("/api/health")
        assert health.status_code == 200
        body = health.json()
        assert body["ok"] is True
        assert body["counts"]["motions"] >= 1075
        motions = client.get("/api/motions", params={"q": "文字从模糊变清晰并向上飘入", "limit": 8})
        assert motions.status_code == 200
        payload = motions.json()
        assert payload["semanticActive"] is True
        ids = [item["id"] for item in payload["items"]]
        assert "remocn:soft-blur-in" in ids or "remocn:blur-out-up" in ids or "remocn:per-character-rise" in ids


def test_publish_requires_explicit_user_confirmation():
    with TestClient(app) as client:
        response = client.post(
            "/api/works/publish",
            headers={"X-PMH-Actor": "agent"},
            json={"path": "/tmp/nonexistent.mp4", "title": "test", "confirmedByUser": False},
        )
        assert response.status_code == 403
        assert "用户明确确认" in response.json()["detail"]
