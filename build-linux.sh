
#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")"

echo "[1/3] Installing dependencies..."
npm ci

echo "[2/3] Running checks..."
npm run lint
npm test

echo "[3/3] Building Linux application..."
npm run build:linux

echo
echo "Build completed successfully."
echo "AppImage is available in the dist directory."
