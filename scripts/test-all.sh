#!/usr/bin/env bash
# Runs all 16 test suites. The stack must be running on the default ports (18080, 13000, 13001): ./scripts/setup.sh
#   ./scripts/test-all.sh [folder-for-logs]
# End-to-end tests make throwaway accounts in the development database; some older ones leave them behind.
set -uo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-$(mktemp -d)}"; mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)

# Tests run on this computer, so their packages are installed here the first time.
for d in services/*-service gateway web; do
  if [ -f "$d/package-lock.json" ] && [ ! -d "$d/node_modules" ]; then
    echo "installing packages in $d"; (cd "$d" && npm ci --no-audit --no-fund >/dev/null) || { echo "FAIL  install in $d"; exit 1; }
  fi
done

failed=0
result() { if [ "$1" = 0 ]; then echo "pass  $2"; else echo "FAIL  $2   (see $OUT/$2.log)"; failed=$((failed + 1)); fi; }
run() { (cd "$2" && npm run -s "$3") >"$OUT/$1.log" 2>&1; result $? "$1"; }

run quiz-unit services/quizpractice-service test:unit
run analytics-unit services/analyticsprogress-service test
run content-unit services/content-service test:unit
run assessment-unit services/assessment-service test:unit
run studio-unit services/author-editing-service test:unit
run live-unit services/live-classroom-service test:unit
run auth-e2e services/auth-service test:e2e
run content-e2e services/content-service test:e2e
run quiz-e2e services/quizpractice-service test:e2e
run analytics-e2e services/analyticsprogress-service test:e2e
run assessment-e2e services/assessment-service test:e2e
run studio-e2e services/author-editing-service test:e2e
run live-e2e services/live-classroom-service test:e2e
run gateway-e2e gateway test:e2e
# The shared package of the student app is tested inside its build image.
(docker build -q --target build -t nebriqo-build-check frontend && docker run --rm nebriqo-build-check pnpm --filter @nebriqo/shared test) >"$OUT/shared.log" 2>&1; result $? shared
docker rmi nebriqo-build-check >/dev/null 2>&1
(cd web && npx tsc --noEmit -p .) >"$OUT/console-types.log" 2>&1; result $? console-types

echo; if [ $failed = 0 ]; then echo "All suites passed."; else echo "$failed suite(s) failed. Logs: $OUT"; exit 1; fi
