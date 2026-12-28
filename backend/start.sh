#!/bin/bash
# Starts the backend using environment variables (or backend/.env via dotenv in the app).
# Fails fast in the app if JWT_SECRET / MONGODB_URI are missing in production.
set -euo pipefail
cd "$(dirname "$0")"
exec node src/index.js
