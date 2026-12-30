#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB="$ROOT/web"
NODE="/opt/homebrew/bin/node"

if [[ ! -x "$NODE" ]]; then
  NODE="$(command -v node || true)"
fi
if [[ -z "$NODE" ]]; then
  print -u2 "Node.js is required to build the web client."
  exit 1
fi

cd "$WEB"
if [[ ! -x node_modules/.bin/esbuild || ! -f node_modules/vite/bin/vite.js ]]; then
  npm install --no-audit --no-fund
fi

export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
./node_modules/.bin/esbuild \
  vendor/liquid-glass-theme-band/lib/liquid-glass/theme-turn.ts \
  --bundle \
  --format=esm \
  --target=es2020 \
  --minify \
  --outfile=public/vendor/liquid-glass-theme-band/theme-turn.mjs
"$NODE" node_modules/typescript/bin/tsc -b
"$NODE" node_modules/vite/bin/vite.js build
