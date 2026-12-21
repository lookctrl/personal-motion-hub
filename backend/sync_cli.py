"""Command line upstream sync. Usage: python -m backend.sync_cli [--no-media]."""
from __future__ import annotations

import argparse
import json
import time

from .db import init_db
from .services.catalog_sync import run_sync


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync Remocn and video-shotcraft into Personal Motion Hub")
    parser.add_argument("--no-thumbs", action="store_true", help="Skip Remocn thumbnails and shotcraft posters")
    parser.add_argument("--no-media", action="store_true", help="Skip downloading shotcraft preview videos")
    parser.add_argument("--no-vectors", action="store_true", help="Skip rebuilding local semantic vectors")
    parser.add_argument("--force-vectors", action="store_true", help="Re-embed every motion entry")
    args = parser.parse_args()
    init_db()
    last = [0.0]

    def progress(message: str, fraction: float) -> None:
        now = time.time()
        if now - last[0] > 1.5 or fraction >= 1:
            last[0] = now
            print(f"{fraction * 100:5.1f}%  {message}", flush=True)

    result = run_sync(
        remocn=True,
        shotcraft=True,
        download_thumbs=not args.no_thumbs,
        download_media=not args.no_media,
        rebuild_vectors=not args.no_vectors,
        force_vectors=args.force_vectors,
        progress=progress,
        manage_state=False,
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
