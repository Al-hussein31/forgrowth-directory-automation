#!/bin/bash
# ============================================================
# Forge Growth Directory Automation — 100% FREE Stack
# Crawlee + Playwright — No API keys needed
# ============================================================
# Usage: ./run.sh
# ============================================================
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"

echo "============================================"
echo " Forge Growth Directory Automation Engine"
echo " Stack: Crawlee + Playwright (100% FREE)"
echo "============================================"
echo ""

# Check Node
if ! command -v node &>/dev/null; then
    echo "ERROR: Node.js not found. Install from https://nodejs.org"
    exit 1
fi

# Install deps if needed
if [ ! -d "node_modules" ]; then
    echo "[Setup] Installing dependencies..."
    npm install
    npx playwright install chromium
fi

# Check files
if [ ! -f "nap-business.json" ]; then
    echo "ERROR: nap-business.json not found."
    exit 1
fi
if [ ! -f "directory-registry.json" ]; then
    echo "ERROR: directory-registry.json not found."
    exit 1
fi

echo "[Phase 1] Directory registry ready (directory-registry.json)"
echo "[Phase 2] Submitting to automatable directories..."
echo ""

node submit.mjs

echo ""
echo "============================================"
echo " DONE — check submission-log.json"
echo "============================================"
