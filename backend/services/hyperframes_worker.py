from __future__ import annotations

import atexit
import json
import os
import shutil
import subprocess
import tempfile
import threading
import time
from pathlib import Path
from typing import Any

import httpx

from ..config import DATA_DIR, PORT, ROOT


SIDECAR_SCRIPT = ROOT / "scripts" / "hf-sidecar.mjs"
HF_CLI = ROOT / "hf-worker" / "node_modules" / ".bin" / "hyperframes"
SIDECAR_LOG = DATA_DIR / "hf-sidecar.log"
# A different browser origin on the same loopback listener.
PREVIEW_ORIGIN = f"http://localhost:{PORT}"
_sidecar_lock = threading.RLock()
_sidecar_process: subprocess.Popen[str] | None = None
_socket_dir: tempfile.TemporaryDirectory | None = None


def _socket_path() -> str:
    if _socket_dir is None:
        raise RuntimeError("HyperFrames 尚未启动")
    return str(Path(_socket_dir.name) / "hf.sock")


def _request(method: str, path: str, timeout: float, **options: Any) -> httpx.Response:
    transport = httpx.HTTPTransport(uds=_socket_path())
    with httpx.Client(transport=transport, base_url="http://pmh", trust_env=False,
                      timeout=httpx.Timeout(timeout, connect=min(5, timeout))) as client:
        return client.request(method, path, **options)


def _health_payload(timeout: float = 0.8) -> dict[str, Any] | None:
    if _sidecar_process is None or _sidecar_process.poll() is not None:
        return None
    try:
        response = _request("GET", "/health", timeout)
        response.raise_for_status()
        payload = response.json()
        if payload.get("ok") and payload.get("service") == "pmh-hf-sidecar":
            return payload
    except (httpx.HTTPError, ValueError, RuntimeError):
        pass
    return None


def _desired_projects_root() -> str:
    try:
        from . import workspace as workspace_service

        return str(workspace_service.projects_root().resolve())
    except Exception:
        return ""


def _sidecar_matches(health: dict[str, Any], desired_root: str) -> bool:
    if health.get("service") == "pmh-hf-sidecar" and health.get("protocol") != 6:
        return False
    if not desired_root:
        return True
    current = str(health.get("projectsRoot") or "")
    if not current:
        return True
    try:
        return str(Path(current).resolve()) == desired_root
    except OSError:
        return current == desired_root


def shutdown_sidecar() -> None:
    global _sidecar_process, _socket_dir
    with _sidecar_lock:
        process = _sidecar_process
        if process is not None and process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
        _sidecar_process = None
        if _socket_dir is not None:
            _socket_dir.cleanup()
            _socket_dir = None


atexit.register(shutdown_sidecar)


def ensure_sidecar_running() -> bool:
    """Keep one child per backend, reachable only through its private Unix socket."""
    global _sidecar_process, _socket_dir
    with _sidecar_lock:
        desired_root = _desired_projects_root()
        health = _health_payload()
        if health and _sidecar_matches(health, desired_root):
            return True
        shutdown_sidecar()
        node = shutil.which("node") or "/opt/homebrew/bin/node"
        if not all(path.is_file() for path in (Path(node), SIDECAR_SCRIPT, HF_CLI)):
            return False
        from ..db import db, get_setting
        with db() as conn:
            locations = get_setting(conn, "workspace_locations", {})
        try:
            # Keep the pathname below the macOS sockaddr_un length limit.
            _socket_dir = tempfile.TemporaryDirectory(prefix="pmh-hf-", dir="/tmp")
            env = {
                **os.environ,
                "PMH_HF_SOCKET": _socket_path(),
                "PMH_PROJECTS_ROOT": desired_root,
                "PMH_WORKSPACE_LOCATIONS": json.dumps(locations),
            }
            with SIDECAR_LOG.open("a", encoding="utf-8") as log:
                _sidecar_process = subprocess.Popen(
                    [node, str(SIDECAR_SCRIPT)], cwd=str(ROOT), env=env, stdout=log,
                    stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, start_new_session=True,
                )
            deadline = time.monotonic() + 8
            while time.monotonic() < deadline and _sidecar_process.poll() is None:
                health = _health_payload(0.4)
                if health and _sidecar_matches(health, desired_root):
                    return True
                time.sleep(0.1)
        except OSError:
            pass
        shutdown_sidecar()
        return False


def sidecar_status() -> dict[str, Any]:
    health = _health_payload()
    return {
        "available": bool(health), "transport": "unix", "url": PREVIEW_ORIGIN,
        "port": PORT, "cliInstalled": HF_CLI.is_file(), "script": str(SIDECAR_SCRIPT),
        "health": health or {},
    }


def preview_transport() -> httpx.AsyncHTTPTransport:
    if not _sidecar_process or _sidecar_process.poll() is not None:
        if not ensure_sidecar_running():
            raise RuntimeError("HyperFrames 预览服务不可用")
    return httpx.AsyncHTTPTransport(uds=_socket_path())


def _post(path: str, payload: dict[str, Any], timeout: float = 300.0) -> dict[str, Any]:
    if not ensure_sidecar_running():
        raise RuntimeError("HyperFrames 侧车未运行，请先执行 hf-worker 依赖安装并重启服务")
    response = _request("POST", path, timeout, json=payload)
    response.raise_for_status()
    return response.json()


def _get(path: str, timeout: float = 30.0) -> dict[str, Any]:
    if not ensure_sidecar_running():
        raise RuntimeError("HyperFrames 侧车未运行")
    response = _request("GET", path, timeout)
    response.raise_for_status()
    return response.json()


def lint(project_dir: str | Path) -> dict[str, Any]:
    return _post("/lint", {"dir": str(Path(project_dir).resolve())}, timeout=180)


def check(project_dir: str | Path, *, at: list[float] | None = None, end: float | None = None) -> dict[str, Any]:
    return _post("/check", {"dir": str(Path(project_dir).resolve()), "at": at, "end": end}, timeout=360)


def snapshot(project_dir: str | Path, out_dir: str | Path, *, at: list[float] | None = None, frames: int | None = None) -> dict[str, Any]:
    payload: dict[str, Any] = {"dir": str(Path(project_dir).resolve()), "out": str(Path(out_dir).resolve())}
    if at:
        payload["at"] = at
    if frames:
        payload["frames"] = frames
    return _post("/snapshot", payload, timeout=300)


def start_render(
    project_dir: str | Path,
    output_path: str | Path,
    *,
    quality: str = "looks",
    format: str = "mp4",
    variables: dict[str, Any] | None = None,
    fps: int | None = None,
    resolution: str | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "dir": str(Path(project_dir).resolve()),
        "out": str(Path(output_path).resolve()),
        "quality": quality,
        "format": format,
    }
    if variables:
        payload["variables"] = variables
    if fps:
        payload["fps"] = fps
    if resolution:
        payload["resolution"] = resolution
    return _post("/render", payload, timeout=60)


def render_job(job_id: str) -> dict[str, Any]:
    return _get(f"/render/{job_id}")


def cancel_render(job_id: str) -> dict[str, Any]:
    return _post(f"/render/{job_id}/cancel", {}, timeout=30)


def preview_url(project_id: str, revision: str) -> str:
    return f"{PREVIEW_ORIGIN}/preview/{project_id}/{revision}/__preview"
