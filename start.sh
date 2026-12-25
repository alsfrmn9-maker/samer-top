#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -f .env ]; then
  cp .env.example .env
  echo "[Samer Top] Created .env from .env.example — remember to update ADMIN_TOKEN!"
fi

if ! command -v ffmpeg >/dev/null 2>&1 || ! command -v ffprobe >/dev/null 2>&1; then
  echo "[Samer Top] FFmpeg/FFprobe not found. Please install ffmpeg first (e.g. sudo apt-get install -y ffmpeg)."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "[Samer Top] Installing dependencies..."
  npm install --omit=dev --no-audit --no-fund
fi

mkdir -p data tmp/uploads tmp/outputs
echo "[Samer Top] Starting Samer Top S 1.5.0..."
exec node server/server.js
