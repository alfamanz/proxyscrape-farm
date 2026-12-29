#!/usr/bin/env sh
# proxyscrape-farm · install.sh · Termux + Linux (juga jalan di Git Bash)
# Download/install semua dependency yang dibutuhkan:
#   - sistem : python3, node, chromium (kalau belum ada)
#   - solver : venv python + requirements.txt, playwright-core
#   - farm   : tidak ada dependency npm (cukup Node.js)
set -eu

DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$DIR"

say() { printf '[install] %s\n' "$*"; }
have() { command -v "$1" >/dev/null 2>&1; }

is_termux() {
  [ -n "${TERMUX_VERSION:-}" ] || [ -d /data/data/com.termux ]
}

is_windows() {
  case "$(uname -s 2>/dev/null || echo unknown)" in
    MINGW*|MSYS*|CYGWIN*) return 0 ;;
    *) return 1 ;;
  esac
}

# ---------- 1. package sistem ----------
if is_termux; then
  if ! have python3 || ! have node || ! have chromium; then
    say "Termux: install python, nodejs, chromium..."
    pkg update -y >/dev/null 2>&1 || true
    pkg install -y python nodejs chromium \
      || pkg install -y python nodejs-lts chromium \
      || { say "gagal install paket Termux; jalankan manual: pkg install python nodejs chromium"; exit 1; }
  fi
elif is_windows; then
  if ! have python && ! have python3; then
    say "Python tidak ditemukan. Install dari https://www.python.org/downloads/ (centang Add to PATH)"; exit 1
  fi
  if ! have node; then
    say "Node.js tidak ditemukan. Install dari https://nodejs.org/ (>= 20)"; exit 1
  fi
else
  if ! have python3 || ! have node; then
    say "Linux: install python3, nodejs, npm..."
    if have apt-get; then
      sudo apt-get update -y && sudo apt-get install -y python3 python3-venv python3-pip nodejs npm
    elif have dnf; then
      sudo dnf install -y python3 nodejs npm
    elif have pacman; then
      sudo pacman -S --noconfirm python nodejs npm
    elif have apk; then
      sudo apk add --no-cache python3 py3-pip nodejs npm
    else
      say "Package manager tidak dikenal. Install manual: python3, nodejs, npm, chromium"; exit 1
    fi
  fi
fi

# ---------- 2. python venv + requirements ----------
PY=""
if [ -x "$DIR/solver-cf/.venv/bin/python" ]; then
  PY="$DIR/solver-cf/.venv/bin/python"
elif [ -x "$DIR/solver-cf/.venv/Scripts/python.exe" ]; then
  PY="$DIR/solver-cf/.venv/Scripts/python.exe"
fi

if [ -z "$PY" ]; then
  say "membuat virtualenv solver-cf/.venv..."
  if have python3; then python3 -m venv "$DIR/solver-cf/.venv"
  else python -m venv "$DIR/solver-cf/.venv"; fi
  if [ -x "$DIR/solver-cf/.venv/bin/python" ]; then
    PY="$DIR/solver-cf/.venv/bin/python"
  else
    PY="$DIR/solver-cf/.venv/Scripts/python.exe"
  fi
fi

if ! "$PY" -c "import fastapi, uvicorn, curl_cffi" >/dev/null 2>&1; then
  say "install python requirements..."
  "$PY" -m pip install --disable-pip-version-check -q --upgrade pip || true
  "$PY" -m pip install --disable-pip-version-check -q -r "$DIR/solver-cf/requirements.txt"
fi

# ---------- 3. playwright-core ----------
if [ ! -d "$DIR/solver-cf/node_modules/playwright-core" ]; then
  say "install playwright-core..."
  (cd "$DIR/solver-cf" && npm install --no-audit --no-fund)
fi

# ---------- 4. cari chrome/chromium ----------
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
if [ -n "$CHROME" ]; then
  say "chrome: $CHROME"
else
  say "chrome/chromium tidak ditemukan. Set CHROME_PATH=... sebelum menjalankan solver."
fi

say "selesai. Jalankan solver: sh start-solver.sh"
say "lalu farm: sh farm.sh --tempmail"
