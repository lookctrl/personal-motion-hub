"""Import 江小道动效素材库 into Personal Motion Hub.

Usage:
    .venv/bin/python -m backend.import_jxd --source /path/to/jxd-vibemotion-library
    .venv/bin/python -m backend.import_jxd --source /path/to/jxd-vibemotion-library --offline
"""
from __future__ import annotations

import argparse
import json
import time

from .db import init_db
from .services.jxd_library import import_jxd


def main() -> int:
    parser = argparse.ArgumentParser(description="Import jxd-vibemotion-library assets into Personal Motion Hub")
    parser.add_argument("--source", required=True, help="Path to a cloned jxd-vibemotion-library checkout")
    parser.add_argument("--offline", action="store_true", help="Do not call atlas.letz.ai; only use already cached Atlas entries")
    parser.add_argument("--refresh-atlas", action="store_true", help="Refetch Atlas entries and posters even when cached")
    parser.add_argument("--no-vectors", action="store_true", help="Skip rebuilding local semantic vectors")
    parser.add_argument("--workers", type=int, default=5, help="Concurrent requests while caching Atlas entries (default 5)")
    args = parser.parse_args()
    init_db()
    last = [0.0]

    def progress(message: str, fraction: float) -> None:
        now = time.time()
        if now - last[0] > 1.2 or fraction >= 1:
            last[0] = now
            print(f"{fraction * 100:5.1f}%  {message}", flush=True)

    result = import_jxd(
        args.source,
        progress=progress,
        fetch_remote_atlas=not args.offline,
        refresh_atlas=args.refresh_atlas,
        rebuild_vectors=not args.no_vectors,
        atlas_workers=max(1, min(8, args.workers)),
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
