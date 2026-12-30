#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
URL="http://127.0.0.1:4780"
if curl -fsS --max-time 2 "$URL/api/health" >/dev/null 2>&1; then
  print "VibeMotion Hub is already running at $URL/studio"
  exit 0
fi
exec "$ROOT/scripts/serve.sh"
