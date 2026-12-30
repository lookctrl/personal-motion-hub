#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
export PMH_PORT=4780
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$HOME/.npm-global/bin:$PATH"

if [[ ! -f web/dist/index.html ]] || [[ -n "$(find web/src -type f -newer web/dist/index.html -print -quit 2>/dev/null)" ]]; then
  "$ROOT/scripts/build-web.sh" >>"$ROOT/data/web-build.log" 2>&1
fi

if [[ ! -x hf-worker/node_modules/.bin/hyperframes || ! -f hf-worker/node_modules/@hyperframes/player/dist/hyperframes-player.js ]]; then
  (cd hf-worker && npm ci --no-audit --no-fund)
fi

if [[ ! -f renderer/node_modules/@remotion/cli/remotion-cli.js ]]; then
  (cd renderer && npm install --ignore-scripts --no-audit --no-fund) >>"$ROOT/data/renderer-install.log" 2>&1
fi

exec "$ROOT/.venv/bin/uvicorn" backend.app:app --host 127.0.0.1 --port 4780
