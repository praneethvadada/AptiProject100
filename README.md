# AptiProject100

Microservices behind a single public API gateway. Every service has its own PostgreSQL database.

| Service | Folder | Private port | Database | Gateway prefix |
|---|---|---|---|---|
| API Gateway (**public**) | `gateway` | 8080 | none | n/a |
| Auth | `services/auth-service` | 4001 | auth_db | `/api/auth` |
| Content | `services/content-service` | 4002 | content_db | `/api/content` |
| Author editing | `services/author-editing-service` | 4003 | author_editing_db | `/api/author-editing` |
| Quiz practice | `services/quizpractice-service` | 4004 | quizpractice_db | `/api/quizpractice` |
| Assessment | `services/assessment-service` | 4005 | assessment_db | `/api/assessment` |
| Live classroom | `services/live-classroom-service` | 4006 | live_classroom_db | `/api/live-classroom` |
| Analytics & progress | `services/analyticsprogress-service` | 4007 | analyticsprogress_db | `/api/analyticsprogress` |

## Run

```bash
cp .env.example .env
docker compose up --build
```

Only `api-gateway` publishes a host port (`GATEWAY_PORT`, default 18080). Services and databases sit on an
`internal` Docker network, so they cannot be reached from the host or the internet.

## Request flow

`client -> gateway (rate limit, CORS, JWT check, role check) -> service`

- The gateway strips any incoming `x-user-id` / `x-user-role` header, then sets them from the verified JWT.
  Services should trust those headers and nothing else.
- Public (no JWT): every `/api/<service>/health`, plus `POST /api/auth/{register,login,refresh,forgot-password,reset-password}`.
  Edit `gateway/src/config.js` (`publicRoutes`, `roleRules`) to change this.
- The gateway removes the prefix: `/api/content/lessons` reaches content-service as `/lessons`.
- JWT claims expected: `sub` (user id) and `role`. The auth service must sign with the same `JWT_SECRET`.

## Health endpoints

- `GET /health` on the gateway: gateway is up.
- `GET /health/services` on the gateway: calls every service's readiness check; 200 if all are up, 503 otherwise.
- `GET /api/<service>/health`: liveness of one service.
- `GET /api/<service>/health/ready`: that service plus its database.

## Adding routes to a service

Add them in that service's `src/index.js` (marked with a TODO). Read the caller from `x-user-id` / `x-user-role`.

## Database migrations

Each service owns its schema through [node-pg-migrate](https://github.com/salsita/node-pg-migrate):
migrations live in `services/<name>/migrations/` and run automatically on service start
(set `RUN_MIGRATIONS=false` to skip). Applied migrations are tracked in the `pgmigrations` table of that service's DB.

```bash
cd services/content-service
npm run migrate:create -- create-lessons   # new file in migrations/
npm run migrate:up                         # needs the DB reachable (DB_HOST/DB_PORT/... or DATABASE_URL)
npm run migrate:down                       # revert the last one
```

Write migrations with `pgm` helpers (`pgm.createTable(...)`) or `pgm.sql(...)`; never edit one that has been applied.
The databases are private, so to run the CLI by hand use `docker compose exec <service> npm run migrate:up`.

The gateway listens on host port 18080 by default (8080 is used by another container on this machine); change it with `GATEWAY_PORT` in `.env`.

## Auth service

Details: `docs/auth-service.md`. Postman collection: `docs/postman/auth-service.postman_collection.json`.
The first admin is created on startup from `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env`.

## Web app (`web/`)

React + Vite + TypeScript, built to the NEBRIQO screens. It is served by nginx (container `web`, host port `WEB_PORT`, default **13000**), which forwards `/api` to the gateway, so the browser only ever talks to the gateway.

```bash
docker compose up --build        # open http://localhost:13000
cd web && npm install && npm run dev   # or run it with hot reload on :5173 (proxies /api to localhost:18080)
```

Built so far: public pages (home, for everyone, plans, institutions + enquiry form), sign in (mobile/email code), join flow (how are you joining, verify + join code, about you, guardian step, waiting for guardian), guardian consent page, staff sign in at `/staff-login`, and a signed-in placeholder at `/app`.
The CCC badge is a placeholder drawing; replace `CccBadge` in `web/src/components/ui.tsx` with the real artwork.

## Learner app

Signed-in learners land in the learning app at `/app`: Home, Constellation (weeks and star map), Topic, Lesson, Practice and Results. See `docs/learner-core.md`.

## Admin console

Admins who sign in at `/staff-login` land in the admin console at `/app`: overview, colleges to branches to students (single add and CSV upload), join codes, people (staff and learner accounts, bulk staff upload, reset password, disable, delete) and institution enquiries. It uses the `/api/auth/admin/*` endpoints described in `docs/auth-service.md`.

## Responsive design

The screens are used as a theme and content guide, not copied pixel for pixel. Layouts adapt from phone to desktop: sign in, join and guardian pages become a split brand panel and form card; the learner app gets a side menu, card grids and two-column topic and practice pages; admin tables scroll sideways on small screens.

## Phase 1 scope: institution students

Phase 1 is for students of institutions (colleges), as set out in the original brief:
- The admin adds colleges, branches and students (single or bulk). That is the master data.
- A student signs up at `/signup`: college and branch from dropdowns, roll number, name, optional email and mobile, password. If the roll number matches that college and branch (and any name, email or mobile the admin recorded), the student is approved automatically and lands on the home page. A mismatch is shown against the exact field.
- Students sign in at `/signin` with college + roll number + password (or email + password). A student cannot edit their details afterwards; only the admin can. Everyone has a read-only profile page (`/app/profile`) with change password.
- Admin, content author, content reviewer, programme coordinator and trainer accounts are created by the admin and sign in at `/staff-login`. A temporary password must be changed at first sign-in.

Kept as **demos** for a later phase (labelled "Preview" in the app, entry at `/demo`): mobile and email code sign-in, joining on your own, join codes, guardian consent and the Plans page.
