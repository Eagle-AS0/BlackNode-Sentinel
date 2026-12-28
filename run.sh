#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────
# BlackNode Sentinel — One Command to Run Everything
# ─────────────────────────────────────────────────────────
# Usage: bash run.sh
# ─────────────────────────────────────────────────────────

set -e

echo ""
echo "========================================"
echo "  BLACKNODE SENTINEL"
echo "  Security Operations Center"
echo "========================================"
echo ""

# Check Docker
if ! command -v docker &> /dev/null; then
    echo "[ERROR] Docker not found. Install Docker first:"
    echo "  curl -fsSL https://get.docker.com | sh"
    exit 1
fi

if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo "[ERROR] Docker Compose not found."
    exit 1
fi

# Detect docker compose command
if docker compose version &> /dev/null 2>&1; then
    DC="docker compose"
else
    DC="docker-compose"
fi

# Stop any existing containers
echo "[1/4] Stopping existing containers..."
$DC down --remove-orphans 2>/dev/null || true

# Build and start
echo "[2/4] Building and starting containers..."
$DC up --build -d

# Wait for services
echo "[3/4] Waiting for services to start..."
for i in {1..30}; do
    if curl -s http://localhost:5004/health > /dev/null 2>&1; then
        break
    fi
    sleep 2
done

# Optional: seed an initial admin ONLY when the operator supplies credentials via env.
# There is intentionally no default account.
echo "[4/4] Account setup..."
if [ -n "${ADMIN_PASSWORD:-}" ]; then
  ADMIN_EMAIL="${ADMIN_EMAIL:-admin@blacknode.io}"
  curl -s -X POST http://localhost:5004/api/auth/register \
    -H "Content-Type: application/json" \
    -d "{\"username\":\"${ADMIN_USERNAME:-admin}\",\"email\":\"${ADMIN_EMAIL}\",\"password\":\"${ADMIN_PASSWORD}\"}" > /dev/null 2>&1 || true
  echo "  Seeded admin account: ${ADMIN_EMAIL}"
else
  echo "  No ADMIN_PASSWORD set: create your account at http://localhost:3000/register"
fi

echo ""
echo "========================================"
echo "  READY"
echo "========================================"
echo ""
echo "  Open:  http://localhost:3000"
echo "  Register your first account in the UI (no default credentials)."
echo ""
echo "  Pages:"
echo "    Dashboard    — Live overview of your events"
echo "    Applications — Register apps and rotate agent keys"
echo "    Events       — Detections from your agents"
echo "    Threat Intel — Cached NVD/OTX feed data"
echo "    Network      — Checks for your own applications"
echo "    Reports      — Summary + CSV export"
echo ""
echo "========================================"
echo ""
