#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ ! -x .venv/bin/python ]]; then
  command -v uv >/dev/null 2>&1 || { echo "缺少 uv，请先安装 uv。"; exit 1; }
  uv venv .venv --python python3.12
  uv pip install --python .venv/bin/python -r requirements.txt
fi

./scripts/build-web.sh

if [[ ! -x hf-worker/node_modules/.bin/hyperframes || ! -f hf-worker/node_modules/@hyperframes/player/dist/hyperframes-player.js ]]; then
  (cd hf-worker && npm ci --no-audit --no-fund)
fi

if [[ ! -f renderer/node_modules/@remotion/cli/remotion-cli.js ]]; then
  command -v npm >/dev/null 2>&1 || { echo "缺少 npm，请先安装 Node.js。"; exit 1; }
  (cd renderer && npm install --ignore-scripts --no-audit --no-fund)
fi

exec ./scripts/preview.sh
