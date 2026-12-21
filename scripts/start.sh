#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ ! -x .venv/bin/python ]]; then
  command -v uv >/dev/null 2>&1 || { echo "缺少 uv，请先安装 uv。"; exit 1; }
  uv venv .venv --python python3.12
  uv pip install --python .venv/bin/python -r requirements.txt
fi

if [[ ! -f web/dist/index.html ]]; then
  command -v pnpm >/dev/null 2>&1 || { echo "缺少 pnpm，请先安装 Node.js 与 pnpm。"; exit 1; }
  (cd web && pnpm install && pnpm build)
fi

exec .venv/bin/uvicorn backend.app:app --host "${PMH_HOST:-127.0.0.1}" --port "${PMH_PORT:-4780}"
