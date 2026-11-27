#!/usr/bin/env bash
# First-time setup of a development machine: settings file, containers, databases and dummy data. Safe to run again.
#   ./scripts/setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."

command -v node >/dev/null || { echo "Install Node.js 22 or newer first."; exit 1; }
command -v docker >/dev/null || { echo "Install Docker Desktop (or Docker Engine with Compose v2) first."; exit 1; }
docker info >/dev/null 2>&1 || { echo "Start Docker, then run this again."; exit 1; }
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' || { echo "Node.js 22 or newer is needed; found $(node -v)."; exit 1; }

[ -f .env ] || { cp .env.example .env; echo "Created .env from .env.example. Change the passwords and secrets before sharing the app."; }

echo "Building and starting the containers (the first time takes several minutes)…"
docker compose up -d --build

value() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- || true; }
gateway=$(value GATEWAY_PORT); gateway=${gateway:-18080}
web=$(value WEB_PORT); web=${web:-13000}
admin=$(value WEB_ADMIN_PORT); admin=${admin:-13001}

echo -n "Waiting for every service"
for i in $(seq 1 90); do
  curl -sf "http://localhost:$gateway/health/services" >/dev/null 2>&1 && break
  if [ "$i" = 90 ]; then echo; echo "Not all services are healthy. See: docker compose ps   and   docker compose logs <service>"; exit 1; fi
  echo -n "."; sleep 2
done
echo " ready."

node scripts/seed-dummy-accounts.js
node scripts/seed-sample-lesson.js

cat <<DONE

Ready.
  Student app     http://localhost:$web
  Staff console   http://localhost:$admin/staff-login
  API health      http://localhost:$gateway/health/services
Logins and next steps: HANDOVER.md
DONE
