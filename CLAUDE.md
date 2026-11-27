# NEBRIQO aptitude app

College aptitude learning app for CCC: API gateway, 7 Node services each with its own PostgreSQL, a Next.js student app (`frontend/`, :13000) and a React staff console (`web/`, :13001). Gateway :18080.

**Read first:** `HANDOVER.md` (setup, architecture, traps, where to start), `docs/STATUS.md` (done and pending), `Tasks.md` (tasks and progress), `docs/contracts/<service>.md` before touching a service.

## Commands
- `./scripts/setup.sh`: build, start, dummy data
- `docker compose up -d --build <service>`: needed after every change
- `./scripts/test-all.sh`: all 16 suites (stack running)
- `cd web && npx tsc --noEmit -p .`: console type check
- `scripts/screen-driver.js`: check screens in headless Chrome

## How to work here
- Take one task at a time. Finish it, say what was and was not verified, propose the next, and wait for approval.
- Git is the owner's: commit or push only when asked.
- Follow the wireframes by screen ID and the existing components. Do not restyle the student app. Plain, short wording. CCC logo top right and "Powered by CCC" stay.
- Order for a feature: migration, rules with unit tests, service routes, gateway route or role rule, shared types, screen, end-to-end test, contract file, `Tasks.md`.
- Never edit an applied migration. Services trust `x-user-id` only from the gateway and still check ownership and batch scope. `/internal` needs the internal key.
- Students see only approved content and never an answer early. Settings are data, not code.
- When the specification is silent, choose and list it under "To confirm with CCC" in the contract file. Do not invent facts shown to users.
- A task is not done without tests for refusals as well as success, and a phone-size check.

## Careful
- Ask before deleting data (`docker compose down -v` wipes every database).
- Never put secrets or real people's details in the repository.
- `.env` is not committed. `OTP_DEV_MODE=true` exposes codes at `/v1/dev/...` and is for development only.
- Traps: see section 8 of `HANDOVER.md`.
