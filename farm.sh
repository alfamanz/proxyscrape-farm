#!/usr/bin/env sh
# proxyscrape-farm · farm.sh · Termux + Linux (juga jalan di Git Bash)
# Wrapper tipis untuk farm.js:
#   sh farm.sh --tempmail --limit 2
#   sh farm.sh --email x@y.z --password 'Rahasia1!'
set -eu

DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

if ! command -v node >/dev/null 2>&1; then
  echo "[farm] Node.js tidak ditemukan. Jalankan: sh $DIR/install.sh"
  exit 1
fi

# cek cepat solver (opsional; farm tetap jalan kalau Turnstile lolos sendiri)
if command -v curl >/dev/null 2>&1; then
  if ! curl -s -m 2 "${SOLVER_URL:-http://127.0.0.1:8123}/health" >/dev/null 2>&1; then
    echo "[farm] catatan: solver-cf tidak merespons di ${SOLVER_URL:-http://127.0.0.1:8123}"
    echo "[farm]          jalankan dulu: sh $DIR/start-solver.sh"
  fi
fi

exec node "$DIR/farm.js" "$@"
