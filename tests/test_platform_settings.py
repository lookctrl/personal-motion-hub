from pathlib import Path
import math
import struct
import httpx
import time
import wave

from fastapi.testclient import TestClient

from backend.app import app
from backend.db import db
from backend.providers.config_store import (
    music_generation_config,
    save_music_generation_config,
)
from backend.services.background_music import list_background_music


def _write_test_wave(path):
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(16_000)
        frames = bytearray()
        for index in range(8_000):
            value = int(2400 * math.sin(2 * math.pi * 440 * index / 16_000))
            frames.extend(struct.pack("<h", value))
        handle.writeframes(frames)


def test_settings_only_expose_local_codex():
    with TestClient(app) as client:
        settings = client.get("/api/settings").json()
        assert settings["system"]["dataDir"]
        assert "apiKey" not in settings["musicGeneration"]
        assert "hasApiKey" in settings["musicGeneration"]
        assert "providers" not in settings and "defaults" not in settings
        assert settings["workspace"]["agent"]["kind"] == "codex-app-server"
        assert "defaultPermission" not in settings["workspace"]
        catalog = client.get("/api/studio/providers").json()
        assert [p["id"] for p in catalog["providers"]] == ["codex-app-server"]
        assert "defaults" not in catalog
        assert catalog["providers"][0]["models"] == settings["workspace"]["agent"]["models"]


def test_agent_configuration_routes_retired():
    with TestClient(app) as client:
        for method,path in [("POST","providers"),("PUT","providers/old"),("DELETE","providers/old"),
                            ("POST","providers/old/test"),("PUT","agent-defaults")]:
            assert client.request(method,"/api/settings/"+path,json={}).status_code in (404,405)
        assert client.put("/api/workspaces/settings",json={"defaultPermission":"full"}).status_code == 422


def test_background_music_upload_and_delete(tmp_path, legacy_writer):
    source = tmp_path / "tone.wav"
    _write_test_wave(source)
    with TestClient(app) as client:
        with source.open("rb") as handle:
            response = client.post(
                "/api/bgm/upload",
                data={
                    "title": "Test tone",
                    "artist": "Personal Motion Hub",
                    "tags": "test,tone",
                },
                files={"file": ("tone.wav", handle, "audio/wav")},
            )
        assert response.status_code == 200
        item = response.json()
        project_id = ""
        conversation_id = ""
        try:
            assert item["title"] == "Test tone"
            assert "rightsStatus" not in item and item["localPath"]
            assert Path(item["localPath"]).is_file()
            assert client.get("/api/overview").json()["counts"]["bgm"] >= 1
            assert item["durationSeconds"] > 0
            assert item["fileUrl"].startswith("/media/bgm/audio/")
            listed = client.get("/api/bgm", params={"q": "Test tone"})
            assert listed.status_code == 200
            assert any(entry["id"] == item["id"] for entry in listed.json()["items"])

            conversation = client.post(
                "/api/studio/conversations",
                json={"providerId": "mock", "modelId": "deterministic-planner"},
            )
            assert conversation.status_code == 200
            conversation_id = conversation.json()["id"]
            turn = client.post(
                f"/api/studio/conversations/{conversation_id}/turns",
                json={
                    "message": "做一条 8 秒测试动效，使用背景音乐。",
                    "providerId": "mock",
                    "modelId": "deterministic-planner",
                },
            )
            assert turn.status_code == 200
            detail = turn.json()["conversation"]
            for _ in range(100):
                detail = client.get(
                    f"/api/studio/conversations/{conversation_id}"
                ).json()
                if detail["turns"][-1]["status"] not in {"queued", "running"}:
                    break
                time.sleep(0.02)
            creative = next(
                artifact for artifact in detail["artifacts"]
                if artifact["kind"] == "creative-turn"
            )
            assert creative["payload"]["project"]["bgmId"] == item["id"]
            assert creative["payload"]["project"]["bgmEnabled"] is True

            created = client.post(
                "/api/studio/projects",
                json={
                    "prompt": "做一条 8 秒背景音乐测试动效。",
                    "durationSeconds": 8,
                    "bgmId": item["id"],
                    "bgmEnabled": True,
                    "bgmVolume": 0.22,
                },
            )
            assert created.status_code == 200
            project = created.json()
            project_id = project["id"]
            assert project["plan"]["bgm"]["id"] == item["id"]
            assert project["plan"]["bgm"]["volume"] == 0.22

            blocked = client.delete(f"/api/bgm/{item['id']}")
            assert blocked.status_code == 409
        finally:
            if project_id:
                client.delete(f"/api/studio/projects/{project_id}")
            if conversation_id:
                with db() as conn:
                    conn.execute(
                        "DELETE FROM studio_conversations WHERE id=?",
                        (conversation_id,),
                    )
            deleted = client.delete(f"/api/bgm/{item['id']}")
            assert deleted.status_code == 200


def test_ai_background_music_generation_stays_pending_until_approved(tmp_path, monkeypatch):
    wav_path = tmp_path / "generated.wav"
    _write_test_wave(wav_path)
    audio = wav_path.read_bytes()

    # Exercise the provider's streaming HTTP response without binding another TCP port.
    from types import SimpleNamespace
    from backend.services import music_generation

    def fake_music(request):
        assert request.method == "POST"
        assert request.url.path == "/generate"
        return httpx.Response(200, headers={"Content-Type": "audio/wav"}, content=audio)

    monkeypatch.setattr(music_generation, "httpx", SimpleNamespace(
        Client=lambda **options: httpx.Client(transport=httpx.MockTransport(fake_music), **options),
        Timeout=httpx.Timeout,
    ))
    original = music_generation_config()
    generated_id = ""
    try:
        save_music_generation_config(
            {
                "endpoint": "https://fixture.invalid/generate",
                "model": "test-music",
                "apiKey": "",
                "timeoutSeconds": 60,
            }
        )
        with TestClient(app) as client:
            generated = client.post(
                "/api/bgm/generate",
                json={
                    "confirmedByUser": True,
                    "prompt": "轻快电子节拍，无人声",
                    "durationSeconds": 15,
                    "title": "AI test track",
                },
            )
            assert generated.status_code == 200
            item = generated.json()
            generated_id = item["id"]
            assert item["libraryStatus"] == "pending"
            assert item["origin"] == "generated"
            pending_list = client.get("/api/bgm").json()["items"]
            assert any(entry["id"] == generated_id for entry in pending_list)
            active = list_background_music()["items"]
            assert all(entry["id"] != generated_id for entry in active)
            catalog = client.get("/api/studio/catalog").json()
            assert any(entry["id"] == generated_id for entry in catalog["options"]["bgms"])
    finally:
        if generated_id:
            with TestClient(app) as client:
                client.delete(f"/api/bgm/{generated_id}")
        save_music_generation_config(original)
