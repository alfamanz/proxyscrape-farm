#!/usr/bin/env sh
# proxyscrape-farm · start-solver.sh · Termux + Linux (juga jalan di Git Bash)
# Jalankan solver-cf (API Turnstile) di http://127.0.0.1:8123.
# Kalau dependency belum ada, install.sh dipanggil otomatis.
set -eu

DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$DIR/solver-cf"

say() { printf '[solver] %s\n' "$*"; }

# --- python venv ---
if [ -x "$DIR/solver-cf/.venv/bin/python" ]; then
  PY="$DIR/solver-cf/.venv/bin/python"
elif [ -x "$DIR/solver-cf/.venv/Scripts/python.exe" ]; then
  PY="$DIR/solver-cf/.venv/Scripts/python.exe"
else
  say "dependency belum ada, menjalankan install.sh..."
  sh "$DIR/install.sh"
  if [ -x "$DIR/solver-cf/.venv/bin/python" ]; then
    PY="$DIR/solver-cf/.venv/bin/python"
  else
    PY="$DIR/solver-cf/.venv/Scripts/python.exe"
  fi
fi

if [ ! -d "$DIR/solver-cf/node_modules/playwright-core" ]; then
  say "playwright-core belum ada, menjalankan install.sh..."
  sh "$DIR/install.sh"
fi

# --- chrome/chromium ---
find_chrome() {
  for p in \
    "${CHROME_PATH:-}" \
    /data/data/com.termux/files/usr/bin/chromium-browser \
    /data/data/com.termux/files/usr/bin/chromium \
    /usr/bin/chromium /usr/bin/chromium-browser \
    /usr/bin/google-chrome /usr/bin/google-chrome-stable \
    "/c/Program Files/Google/Chrome/Application/chrome.exe" \
    "/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" \
    "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
    "/c/Program Files/Microsoft/Edge/Application/msedge.exe"
  do
    [ -n "$p" ] && [ -f "$p" ] && { printf '%s\n' "$p"; return 0; }
  done
  return 1
}
CHROME=$(find_chrome || true)
if [ -z "$CHROME" ]; then
  say "chrome/chromium tidak ditemukan. Set CHROME_PATH=/path/ke/chromium"
  exit 1
fi

export CHROME_PATH="$CHROME"
export PLAYWRIGHT_CORE_PATH="$DIR/solver-cf/node_modules/playwright-core"
export WORKER_PROFILE="${WORKER_PROFILE:-$DIR/data/chrome-profile}"
export WORKER_HEADLESS="${WORKER_HEADLESS:-1}"
export MAX_CONCURRENCY="${MAX_CONCURRENCY:-1}"
export SOLVER_ALLOW_UNAUTHENTICATED="${SOLVER_ALLOW_UNAUTHENTICATED:-1}"
export PORT="${PORT:-8123}"
export HOST="${HOST:-127.0.0.1}"
export PYTHONUNBUFFERED=1

# UA platform harus sama dengan OS asli (Chromium di Termux/Linux = Linux).
case "$(uname -s 2>/dev/null || echo linux)" in
  MINGW*|MSYS*|CYGWIN*)
    export UA_PLATFORM="${UA_PLATFORM:-Windows NT 10.0; Win64; x64}"
    ;;
  *)
    export UA_PLATFORM="${UA_PLATFORM:-X11; Linux x86_64}"
    ;;
esac

# Versi Chrome untuk UA: di Linux/Termux bisa dibaca dari --version.
if [ -z "${CHROME_VERSION:-}" ]; then
  VER=$("$CHROME" --version 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+' | head -1 || true)
  if [ -n "$VER" ]; then
    export CHROME_VERSION="$(printf '%s' "$VER" | cut -d. -f1)"
  fi
fi

say "chrome: $CHROME (versi ${CHROME_VERSION:-auto})"
say "API   : http://$HOST:$PORT  (health: /health)"
exec "$PY" -m uvicorn app.main:app --host "$HOST" --port "$PORT" --log-level info
