#!/usr/bin/env python3
"""Command line bridge between an AI agent and a running Personal Motion Hub."""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

BASE = os.environ.get("PMH_URL", "http://127.0.0.1:4780").rstrip("/")


def request(
    method: str,
    path: str,
    *,
    query: dict[str, Any] | None = None,
    body: dict[str, Any] | None = None,
) -> Any:
    url = BASE + path
    if query:
        cleaned = {key: value for key, value in query.items() if value not in (None, "", False)}
        if cleaned:
            url += "?" + urllib.parse.urlencode(cleaned)
    data = None
    headers = {"X-PMH-Actor": "agent", "Accept": "application/json"}
    if body is not None:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=1800) as response:
            payload = response.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        payload = exc.read().decode("utf-8", errors="replace")
        try:
            detail = json.loads(payload).get("detail", payload)
        except ValueError:
            detail = payload
        print(json.dumps({"error": detail, "status": exc.code}, ensure_ascii=False), file=sys.stderr)
        raise SystemExit(1) from exc
    except urllib.error.URLError as exc:
        print(
            json.dumps(
                {
                    "error": "无法连接 Personal Motion Hub，请确认本地服务已启动。",
                    "base": BASE,
                    "reason": str(exc.reason),
                },
                ensure_ascii=False,
            ),
            file=sys.stderr,
        )
        raise SystemExit(1) from exc
    return json.loads(payload) if payload else {"ok": True}


def emit(value: Any) -> None:
    print(json.dumps(value, ensure_ascii=False, indent=2))


def split_csv(value: str | None) -> list[str]:
    if not value:
        return []
    return [part.strip() for part in value.replace("，", ",").split(",") if part.strip()]


def main() -> int:
    global BASE
    parser = argparse.ArgumentParser(prog="pmh", description="Personal Motion Hub agent CLI")
    parser.add_argument("--base", default=BASE, help="Hub URL, default http://127.0.0.1:4780")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("health", help="Check server, catalog, semantic model and sync status")
    sub.add_parser("overview", help="Read dashboard counts and recent activity")
    sub.add_parser("motion-facets", help="List motion sources, categories and vibes")

    p = sub.add_parser("motion-search", help="Search motion materials with Chinese or English descriptions")
    p.add_argument("query", nargs="?", default="")
    p.add_argument("--source", default="")
    p.add_argument("--category", default="")
    p.add_argument("--status", choices=["all", "adopted", "candidate"], default="adopted")
    p.add_argument("--vibe", default="")
    p.add_argument("--limit", type=int, default=10)
    p.add_argument("--offset", type=int, default=0)
    p.add_argument("--compact", action="store_true")

    p = sub.add_parser("motion-show", help="Show one motion asset with metadata and adoption details")
    p.add_argument("motion_id")

    p = sub.add_parser("motion-adopt", help="Pin one candidate into the local formal library")
    p.add_argument("motion_id")

    sub.add_parser("style-facets", help="List visual style groups and categories")

    p = sub.add_parser("style-search", help="Search visual styles, palettes and generation prompts")
    p.add_argument("query", nargs="?", default="")
    p.add_argument("--group", choices=["all", "atlas", "palette"], default="")
    p.add_argument("--category", default="")
    p.add_argument("--limit", type=int, default=8)
    p.add_argument("--offset", type=int, default=0)
    p.add_argument("--compact", action="store_true")

    p = sub.add_parser("style-show", help="Show one visual style with body notes, prompt, tokens and credits")
    p.add_argument("style_id")

    sub.add_parser("font-facets", help="Show bundled and system font counts")

    p = sub.add_parser("font-search", help="Search typography choices by mood, use or family name")
    p.add_argument("query", nargs="?", default="")
    p.add_argument("--kind", choices=["all", "bundled", "system"], default="")
    p.add_argument("--limit", type=int, default=16)
    p.add_argument("--offset", type=int, default=0)
    p.add_argument("--compact", action="store_true")

    p = sub.add_parser("font-show", help="Show one font entry with family, module and license")
    p.add_argument("font_id")

    sub.add_parser("sound-facets", help="Show sound categories and origins")

    p = sub.add_parser("sound-search", help="Search sound effects; local items point to playable mp3/ogg files")
    p.add_argument("query", nargs="?", default="")
    p.add_argument("--scope", choices=["all", "local", "online"], default="all")
    p.add_argument("--origin", default="")
    p.add_argument("--category", default="")
    p.add_argument("--limit", type=int, default=12)
    p.add_argument("--offset", type=int, default=0)
    p.add_argument("--compact", action="store_true")

    p = sub.add_parser("sound-show", help="Show one sound effect with license, author and source")
    p.add_argument("sound_id")

    sub.add_parser("studio-catalog", help="Show the archived Studio catalog")
    sub.add_parser("studio-list", help="List HyperFrames projects")
    sub.add_parser("studio-legacy", help="List archived Studio projects")
    p = sub.add_parser("studio-convert", help="Copy an archived project into a new workspace")
    p.add_argument("project_id")
    p = sub.add_parser("studio-create", help="Create a HyperFrames workspace without starting an Agent")
    p.add_argument("--prompt", required=True)
    p.add_argument("--title", default="")
    p.add_argument("--width", type=int, default=1920)
    p.add_argument("--height", type=int, default=1080)
    p.add_argument("--duration", type=float, default=10)
    ref = p.add_mutually_exclusive_group()
    ref.add_argument("--video-id", type=int)
    ref.add_argument("--reference-url")
    for action, description in [
        ("show", "Read project details"),
        ("render", "Render the current HyperFrames revision"),
        ("render-status", "Show the latest render"),
        ("delete", "Delete a HyperFrames project and its files"),
    ]:
        p = sub.add_parser("studio-" + action, help=description)
        p.add_argument("project_id")
        if action == "render":
            p.add_argument("--wait", action="store_true", help="Poll until the render succeeds or fails")

    p = sub.add_parser("reference-search", help="Search collected reference videos by metadata, tags and notes")
    p.add_argument("query", nargs="?", default="")
    p.add_argument("--platform", default="")
    p.add_argument("--tag", default="")
    p.add_argument("--limit", type=int, default=20)

    p = sub.add_parser("reference-show", help="Show one collected reference video and existing frames")
    p.add_argument("video_id", type=int)

    p = sub.add_parser("reference-frames", help="Extract reference frames on demand and return local image paths")
    p.add_argument("video_id", type=int)
    p.add_argument("--count", type=int, default=6)
    p.add_argument("--timestamps", default="", help="Comma separated seconds; overrides --count when set")

    p = sub.add_parser("reference-download", help="Queue one or more links from share text")
    p.add_argument("--text", default="")
    p.add_argument("--text-file", default="")

    sub.add_parser("jobs", help="List download jobs")

    p = sub.add_parser("work-publish", help="Publish a satisfied final video after explicit user confirmation")
    p.add_argument("--file", required=True)
    p.add_argument("--title", required=True)
    p.add_argument("--description", default="")
    p.add_argument("--tags", default="")
    p.add_argument("--project", default="")
    p.add_argument("--tools", default="")
    p.add_argument("--models", default="")
    p.add_argument("--script", default="")
    p.add_argument("--prompt", default="")
    p.add_argument("--project-path", default="")
    p.add_argument("--motion-id", action="append", default=[])
    p.add_argument(
        "--confirmed-by-user",
        action="store_true",
        help="Required. Only pass after the user explicitly says the video is satisfactory and agrees to publish.",
    )

    p = sub.add_parser("work-list", help="List approved works")
    p.add_argument("query", nargs="?", default="")
    p.add_argument("--limit", type=int, default=30)

    args = parser.parse_args()
    BASE = args.base.rstrip("/")

    if args.command == "health":
        emit(request("GET", "/api/health"))
    elif args.command == "overview":
        emit(request("GET", "/api/overview"))
    elif args.command == "motion-facets":
        emit(request("GET", "/api/motions/facets"))
    elif args.command == "motion-search":
        data = request(
            "GET",
            "/api/motions",
            query={
                "q": args.query,
                "source": args.source,
                "category": args.category,
                "status": args.status,
                "vibe": args.vibe,
                "limit": args.limit,
                "offset": args.offset,
            },
        )
        if args.compact:
            data = {
                **{key: value for key, value in data.items() if key != "items"},
                "items": [
                    {
                        key: item.get(key)
                        for key in (
                            "id",
                            "title",
                            "source",
                            "categoryLabel",
                            "summary",
                            "useFor",
                            "avoidFor",
                            "durationSeconds",
                            "vibe",
                            "status",
                            "previewUrl",
                            "posterUrl",
                            "previewKind",
                            "score",
                            "semanticScore",
                            "lexicalScore",
                        )
                    }
                    for item in data.get("items", [])
                ],
            }
        emit(data)
    elif args.command == "motion-show":
        emit(request("GET", f"/api/motions/{urllib.parse.quote(args.motion_id, safe=':')}", query={"include_adoption": "true"}))
    elif args.command == "motion-adopt":
        emit(request("POST", f"/api/motions/{urllib.parse.quote(args.motion_id, safe=':')}/adopt", body={}))
    elif args.command == "style-facets":
        emit(request("GET", "/api/styles/facets"))
    elif args.command == "style-search":
        data = request(
            "GET",
            "/api/styles",
            query={
                "q": args.query,
                "group": args.group,
                "category": args.category,
                "limit": args.limit,
                "offset": args.offset,
            },
        )
        if args.compact:
            data = {
                **{key: value for key, value in data.items() if key != "items"},
                "items": [
                    {
                        key: item.get(key)
                        for key in (
                            "id",
                            "title",
                            "titleZh",
                            "group",
                            "category",
                            "summary",
                            "prompt",
                            "posterUrl",
                            "score",
                            "semanticScore",
                        )
                    }
                    for item in data.get("items", [])
                ],
            }
        emit(data)
    elif args.command == "style-show":
        emit(request("GET", f"/api/styles/{urllib.parse.quote(args.style_id, safe='')}"))
    elif args.command == "font-facets":
        emit(request("GET", "/api/fonts/facets"))
    elif args.command == "font-search":
        data = request(
            "GET",
            "/api/fonts",
            query={"q": args.query, "kind": args.kind, "limit": args.limit, "offset": args.offset},
        )
        if args.compact:
            data = {
                **{key: value for key, value in data.items() if key != "items"},
                "items": [
                    {
                        key: item.get(key)
                        for key in (
                            "id",
                            "family",
                            "title",
                            "kind",
                            "origin",
                            "descriptionZh",
                            "mediaUrl",
                            "call",
                            "license",
                        )
                    }
                    for item in data.get("items", [])
                ],
            }
        emit(data)
    elif args.command == "font-show":
        emit(request("GET", f"/api/fonts/{urllib.parse.quote(args.font_id, safe='')}"))
    elif args.command == "sound-facets":
        emit(request("GET", "/api/sounds/facets"))
    elif args.command == "sound-search":
        data = request(
            "GET",
            "/api/sounds",
            query={
                "q": args.query,
                "scope": args.scope,
                "origin": args.origin,
                "category": args.category,
                "limit": args.limit,
                "offset": args.offset,
            },
        )
        if args.compact:
            data = {
                **{key: value for key, value in data.items() if key != "items"},
                "items": [
                    {
                        key: item.get(key)
                        for key in (
                            "id",
                            "title",
                            "titleZh",
                            "local",
                            "origin",
                            "category",
                            "categoryLabel",
                            "durationSeconds",
                            "license",
                            "fileUrl",
                            "previewUrl",
                            "pageUrl",
                        )
                    }
                    for item in data.get("items", [])
                ],
            }
        emit(data)
    elif args.command == "sound-show":
        emit(request("GET", f"/api/sounds/{urllib.parse.quote(args.sound_id, safe=':')}"))
    elif args.command == "studio-catalog":
        emit(request("GET", "/api/studio/catalog"))
    elif args.command == "studio-legacy":
        emit(request("GET", "/api/studio/legacy/projects"))
    elif args.command == "studio-convert":
        emit(request("POST", "/api/workspaces/convert/" + urllib.parse.quote(args.project_id,safe=""), body={}))
    elif args.command == "studio-list":
        emit(request("GET", "/api/workspaces"))
    elif args.command == "studio-create":
        emit(request("POST", "/api/workspaces", body={
            "title": args.title or args.prompt[:32], "prompt": args.prompt, "width": args.width,
            "height": args.height, "durationSeconds": args.duration,
            "reference": {"videoId": args.video_id, "url": args.reference_url or ""},
        }))
    elif args.command == "studio-show":
        emit(request("GET", f"/api/workspaces/{urllib.parse.quote(args.project_id, safe='')}"))
    elif args.command == "studio-render":
        project_id = urllib.parse.quote(args.project_id, safe="")
        job = request("POST", f"/api/workspaces/{project_id}/render", body={})
        while args.wait and job.get("status") in {"queued", "running"}:
            time.sleep(1)
            job = request("GET", f"/api/workspaces/{project_id}/render")
        emit(job)
    elif args.command == "studio-render-status":
        emit(
            request(
                "GET",
                f"/api/workspaces/{urllib.parse.quote(args.project_id, safe='')}/render",
            )
        )
    elif args.command == "studio-delete":
        emit(request("DELETE", f"/api/workspaces/{urllib.parse.quote(args.project_id, safe='')}"))
    elif args.command == "reference-search":
        emit(
            request(
                "GET",
                "/api/collected",
                query={
                    "q": args.query,
                    "platform": args.platform,
                    "tag": args.tag,
                    "limit": args.limit,
                },
            )
        )
    elif args.command == "reference-show":
        emit(request("GET", f"/api/collected/{args.video_id}"))
    elif args.command == "reference-frames":
        body: dict[str, Any] = {"count": args.count}
        if args.timestamps.strip():
            body["timestamps"] = [float(part.strip()) for part in args.timestamps.split(",") if part.strip()]
        emit(request("POST", f"/api/collected/{args.video_id}/frames", body=body))
    elif args.command == "reference-download":
        text = args.text
        if args.text_file:
            text = (text + "\n" + Path(args.text_file).read_text(encoding="utf-8")).strip()
        emit(request("POST", "/api/collected/download", body={"text": text}))
    elif args.command == "jobs":
        emit(request("GET", "/api/collected/jobs"))
    elif args.command == "work-publish":
        if not args.confirmed_by_user:
            print(
                json.dumps(
                    {
                        "error": "拒绝发布：必须先获得用户对成片的明确满意确认和入库同意，再带 --confirmed-by-user 调用。"
                    },
                    ensure_ascii=False,
                ),
                file=sys.stderr,
            )
            return 2
        file_path = str(Path(args.file).expanduser().resolve())
        emit(
            request(
                "POST",
                "/api/works/publish",
                body={
                    "path": file_path,
                    "title": args.title,
                    "description": args.description,
                    "tags": split_csv(args.tags),
                    "project": args.project,
                    "tools": split_csv(args.tools),
                    "models": split_csv(args.models),
                    "script": args.script,
                    "prompt": args.prompt,
                    "projectPath": args.project_path,
                    "motionIds": list(dict.fromkeys(args.motion_id)),
                    "confirmedByUser": True,
                },
            )
        )
    elif args.command == "work-list":
        emit(request("GET", "/api/works", query={"q": args.query, "limit": args.limit}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
