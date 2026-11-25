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

## Web apps

| App | Port | What it is |
|---|---|---|
| **NEBRIQO web app** (`frontend/`) | 13000 | The Next.js app from the `nebriqo 2` repository, copied in unchanged (including its logo and "Powered by CCC"). Public site, sign in with a mobile or email code, joining with or without a join code, About you, lessons, bookmarks, access and account. |
| **Admin console and learner screens** (`web/`) | 13001 | The React app built earlier: admin console (`/staff-login`), Constellation, practice and results. To be restyled with the nebriqo components later. |

The nebriqo web app talks to the gateway's **`/v1` API** (`gateway/src/v1/`), which keeps that app's exact contract (cookie sessions, error codes, field names) and translates each call to our services:
- auth-service (`/internal/v1/*`): sign-in by code, people, join codes and registration checks, About you, places and access.
- content-service (`/internal/v1/topics`): topics and lessons, converted into the parts and blanks the app expects.
- analyticsprogress-service (`/internal/v1/*`): lesson progress, the free plan's two-topics-a-week limit, bookmarks and "tell me when it is ready".

There is no SMS provider yet: in development the sign-in code is printed in the gateway log and readable at `GET http://localhost:18080/v1/dev/last-otp?destination=<number>`. `/internal` routes are never forwarded from outside.

```bash
docker compose up --build    # NEBRIQO app http://localhost:13000, admin console http://localhost:13001
```

## Learner app

Signed-in learners land in the learning app at `/app`: Home, Constellation (weeks and star map), Topic, Lesson, Practice and Results. See `docs/learner-core.md`.

## Admin console

Admins who sign in at `/staff-login` land in the admin console at `/app`: overview, colleges to branches to students (single add and CSV upload), join codes, people (staff and learner accounts, bulk staff upload, reset password, disable, delete) and institution enquiries. It uses the `/api/auth/admin/*` endpoints described in `docs/auth-service.md`.

## Responsive design

The screens are used as a theme and content guide, not copied pixel for pixel. Layouts adapt from phone to desktop: sign in, join and guardian pages become a split brand panel and form card; the learner app gets a side menu, card grids and two-column topic and practice pages; admin tables scroll sideways on small screens.

## Phase 1 flow: institution students

This follows the flow in the NEBRIQO release 1 repository (`nebriqo 2`):
- **Sign in** (`/signin`): enter a mobile number (or email) and the 6-digit code. There is no college dropdown. An existing learner goes straight home; a new person continues to joining.
- **Join** (`/join`): choose "With a join code" (first option, for students of an institution) or "On my own". With a code, the student types the join code and, if the code is tied to a college list, their registration number. The college, branch and programme are named in full and the registration number is checked against the master list the admin uploaded. Then "About you" and home. Learners under 18 are taken to the guardian step first.
- **The admin** adds colleges, branches and students (the master list), then creates join codes (optionally linked to a college and branch, with "check the registration number" switched on) and gives them to each batch.
- Staff and admin accounts sign in with email and password at `/staff-login`. A temporary password must be changed at first sign-in. Every role has a read-only profile page.
- **Still available, as a secondary option:** college dropdown + roll number + password (`/signin/college`, `/signup/college`). Plans and payments are not open: the Plans page says so and the nav does not link to it.

## Repository layout and who owns what

See Tasks.md. Docker Compose is split per track and merged through COMPOSE_FILE in .env: compose/platform.yml (auth, content, author-editing), compose/learning.yml (quizpractice, analyticsprogress, assessment, live-classroom) and compose/apps.yml (gateway and the two web apps). docker compose up --build works as before.
The staff console (web/) is modules: web/src/shell/ (frame, menu, registry) and web/src/modules/ with admin, content, coordinator and trainer. Each role lands in its own module; a module is registered in web/src/shell/registry.ts.
Contracts between services live in docs/contracts/. Auth-service integration tests: cd services/auth-service and run npm run test:e2e (the stack must be running).
