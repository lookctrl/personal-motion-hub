#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.vibemotion.personal-motion-hub"
LOG="$ROOT/data/uvicorn.log"
UID_VALUE="$(id -u)"

start() {
  mkdir -p "$ROOT/data"
  launchctl remove "$LABEL" >/dev/null 2>&1 || true
  sleep 1
  local attempt
  for attempt in 1 2 3; do
    if launchctl submit \
      -l "$LABEL" \
      -o "$LOG" \
      -e "$LOG" \
      -- /bin/zsh "$ROOT/scripts/serve.sh"; then
      break
    fi
    sleep 1
  done
  launchctl print "gui/$UID_VALUE/$LABEL" >/dev/null
  for attempt in 1 2 3 4 5; do
    if curl -fsS --max-time 2 http://127.0.0.1:4780/api/health >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  print -u2 "Service started but health check failed"
  return 1
}

stop() {
  launchctl remove "$LABEL" >/dev/null 2>&1 || true
}

status() {
  launchctl print "gui/$UID_VALUE/$LABEL" 2>/dev/null || true
  curl -fsS --max-time 2 http://127.0.0.1:4780/api/health 2>/dev/null || true
}

case "${1:-start}" in
  start) start ;;
  stop) stop ;;
  restart) stop; start ;;
  status) status ;;
  *)
    print -u2 "Usage: $0 {start|stop|restart|status}"
    exit 2
    ;;
esac
