# NEBRIQO aptitude app: developer handover

Written 27 November 2026. Read this once, top to bottom. It takes about 20 minutes and saves days.

| Read next | What it is |
|---|---|
| [docs/STATUS.md](docs/STATUS.md) | What is built and what is missing, page by page, for every role |
| [Tasks.md](Tasks.md) | The task list with requirement IDs. Its progress paragraph is the running log |
| [docs/contracts/](docs/contracts/) | One file per service: calls, rules, choices still to be confirmed |
| [docs/DEPLOY-VPS.md](docs/DEPLOY-VPS.md) | Putting the demo on a VPS over plain http, every command |
| [CLAUDE.md](CLAUDE.md) | Rules for an AI assistant working here (also a short checklist for people) |
| [docs/HANDOVER-PROMPT.md](docs/HANDOVER-PROMPT.md) | A ready prompt to start an AI assistant on this project |

## 1. What this is

An aptitude learning and practice app for CCC (Hyderabad), brand NEBRIQO. Release 1 is for **college students**: a baseline test, a roadmap of 78 topics, lessons, practice with named mistakes, spaced review, speed drills, tests, and live classroom voting. Staff use a separate console. The source of truth for features is the **CCC Functional Specification** (PDF); the look comes from the **NEBRIQO wireframes**.

State: the main student, trainer, author, reviewer and admin flows work and are tested. It is **not ready for real students**: content is mostly samples, there is no SMS or email provider, and several modules are not built.

## 2. Get these from the previous owner

| Item | Why | Note |
|---|---|---|
| Access to the Git repository | The code | Check that it is **private** |
| `Aptitude_Learning_App_Functional_Specification_CCC.pdf` (27 pages) | Requirements, rules, acceptance checks | Not in the repository |
| `NEBRIQO_Screens_v2` folder | Wireframes. Files are named by screen ID (L1, J4, ...); `README.txt` lists them | © CCC, not to be shared without written permission. Not in the repository |
| The original `nebriqo 2` folder (optional) | Where the student app's UI came from | Only `frontend/` here is used |
| CCC's contact person | Open questions (section 12) | |

No database needs copying: a new setup creates the roadmap, sample questions, sample lessons and dummy accounts.

## 3. Start it

You need **Docker** (Desktop, or Engine with Compose v2), **Node.js 22 or newer** and Git, on macOS or Linux. On Windows use WSL 2.

```bash
git clone https://github.com/praneethvadada/AptiProject100.git
```

```bash
cd AptiProject100
```

```bash
./scripts/setup.sh
```

The script creates `.env` from `.env.example`, builds and starts 17 containers, waits for them, and adds the dummy data. It is safe to run again. The first build takes several minutes.

| Open | Address |
|---|---|
| Student app | http://localhost:13000 |
| Staff console | http://localhost:13001/staff-login |
| API health | http://localhost:18080/health/services |

### Logins

**Staff** sign in with email and password in the staff console.

| Role | Email | Password |
|---|---|---|
| Admin | `admin1@gmail.com` (`ADMIN_EMAIL`) | `ADMIN_PASSWORD` in your `.env` (`scripts/dummy-accounts.js` lists the demo value) |
| Trainer | `trainer1@gmail.com` | `PASSWORDS.trainer` in `scripts/dummy-accounts.js` |
| Content author | `author1@gmail.com` | `PASSWORDS.author`, same file |
| Content reviewer | `reviewer1@gmail.com` | `PASSWORDS.reviewer` |
| Programme coordinator | `coordinator1@gmail.com` | `PASSWORDS.coordinator` |

These are made-up development logins on real-looking addresses. Replace them before the app is shared.

**Students** sign in with a mobile number and a one-time code (or a college email). The dummy student is mobile `9000000001`, roll `DEMO-001`, batch *PO-2027 Section B* at *Campus Vijayawada*, with `trainer1@gmail.com`.

There is no SMS provider, so in development read codes here:
- Sign-in or guardian code: `http://localhost:13000/v1/dev/last-otp?destination=9000000001`
- Guardian's link: `http://localhost:13000/v1/dev/last-guardian-link?destination=<guardian number>`

A code can be asked for again only after 30 seconds, and 5 times an hour per number.

### Try the main flows
1. **Student:** sign in, Home, take the baseline, build the plan, open a lesson (`squares-cubes`, Fractions, Ratio or Percentages), practise, look at Review, Drills, Progress.
2. **Trainer and student together** (use a private window for the student): console **Live session**, open one; student **Home → Join a live class**.
3. **Tests:** trainer **Tests** → make a company mock, publish, schedule for the batch; student **Tests** → take it; trainer **Batch results** → Excel.
4. **Content:** author writes a question; reviewer approves it in **Review queue**; it appears in practice.
5. **Under 18:** admin adds a roll number to the branch; join at `/join/verify?path=code` with the join code the setup script printed, enter a birth date under 18, and answer as the guardian from the two development links.

## 4. How it is built

```
 Student app (Next.js, :13000)          Staff console (React + Vite, :13001)
        │  /v1  (cookies)                      │  /api  (Bearer token)
        └──────────────┬───────────────────────┘
                 API gateway (:18080)  ── checks sign-in, role, rate limits
                        │  private network; services are not reachable from outside
   auth · content · author-editing · quizpractice · assessment · live-classroom · analyticsprogress
     each with its own PostgreSQL database
```

| Service (`services/…`) | Port | Database | Owns | Start reading at |
|---|---|---|---|---|
| `auth-service` | 4001 | auth_db | People, roles, colleges, batches, join codes, one-time codes, guardian consent, audit | `src/routes/` |
| `content-service` | 4002 | content_db | Roadmap, lessons, mastery and speed settings, company patterns | `src/routes/`, `src/lib/` |
| `author-editing-service` | 4003 | author_editing_db | Content studio: write, review, publish, Excel import, problem reports | `src/routes/items.js`, `src/lib/rules.js` |
| `quizpractice-service` | 4004 | quizpractice_db | Practice, mistake book, remedial, drills, offline packs | `src/sessions.js` |
| `assessment-service` | 4005 | assessment_db | Baseline, staff tests, exam rules, results, batch results | `src/exam.js`, `src/tests.js`, `src/results.js` |
| `live-classroom-service` | 4006 | live_classroom_db | Live sessions, votes, realtime channel | `src/staff.js`, `src/student.js`, `src/hub.js` |
| `analyticsprogress-service` | 4007 | analyticsprogress_db | Mastery, pace, locks, reviews, plan, daily plan, progress | `src/lib/` |

**Folder map**

| Path | Contents |
|---|---|
| `gateway/src/index.js`, `config.js`, `limits.js` | Proxy for `/api`, public routes, role rules, rate limits |
| `gateway/src/v1/index.js` | The student app's whole API: translates cookie calls into service calls |
| `frontend/apps/web/src/app/` | Student pages. Groups: `(public)`, `(app)` with menus, `(test)` exam frame, `(live)`, `(drill)`, `join`, `g/[token]` |
| `frontend/apps/web/src/components/`, `lib/` | Screens' parts; `lib/api.ts` (calls), `lib/server-api.ts` (server calls), `lib/outbox.ts`, `lib/offline.ts` |
| `frontend/apps/web/public/sw.js` | Offline service worker |
| `frontend/packages/shared/src/` | Types and pure functions shared by the student app, with tests |
| `web/src/shell/`, `web/src/modules/<role>/` | Staff console: frame and one folder per role area; menus are in each module's `index` |
| `compose/*.yml`, `docker-compose.yml` | Containers (merged through `COMPOSE_FILE` in `.env`) |
| `scripts/` | `setup.sh`, `test-all.sh`, seeds, dummy accounts, `screen-driver.js` |
| `services/_shared/` | Unused old copy of the helpers; each service uses its own `src/lib/common.js` |

**How requests are trusted**
- The gateway checks the token and sets `x-user-id` and `x-user-role`. Services trust those headers only because nothing else can reach them. Each service still checks ownership (a trainer sees only their own batches: ask auth `/internal/scope/:userId`).
- Service-to-service calls go to `/internal/...` with `x-internal-key`. The gateway never forwards `/internal`.
- Errors: services return `{ error, code, errors }`; `/v1` returns `{ error: code_in_lowercase, message }`. Add new `/v1` codes to `frontend/packages/shared/src/errors.ts`.
- Services call each other directly and copy what they need (a live session copies its questions). There is no message queue.

### Adding a feature (the usual order)
1. Migration in the owning service (`migrations/`, never edit one that has run).
2. Rules as pure functions in `src/lib/`, with unit tests.
3. Routes in the service; add a role rule in `gateway/src/config.js` (console) or a route in `gateway/src/v1/index.js` (student app).
4. Shared types and wording in `frontend/packages/shared/src/`.
5. Screen, following the wireframe with the same screen ID and the existing components.
6. End-to-end test through the gateway, covering refusals as well as success.
7. Check the screen at phone and computer size. Update the contract file and `Tasks.md`.

## 5. Everyday commands

Run these from the project folder.

| To | Command |
|---|---|
| Rebuild after a change | `docker compose up -d --build <service>` (for example `web`, `web-admin`, `api-gateway`, `assessment-service`) |
| See logs | `docker compose logs -f <service>` |
| Open a database | `docker compose exec auth-service-db psql -U postgres -d auth_db` |
| New migration | `cd services/<name> && npm run migrate:create -- <what>` |
| All tests | `./scripts/test-all.sh` |
| One suite | `cd services/<name> && npm run test:unit` or `npm run test:e2e` |
| Console type check | `cd web && npx tsc --noEmit -p .` |
| Stop | `docker compose down` |
| **Wipe all data** | `docker compose down -v` then `./scripts/setup.sh` (deletes every database) |

Code is built into the images: a change shows only after a rebuild.

## 6. Testing

- **16 suites** in `./scripts/test-all.sh`; all passed on 27 November 2026. A clean copy was built and set up from scratch the same day.
- End-to-end tests need the stack running on the default ports, and use the admin login in `.env` and the dummy accounts.
- Older auth tests leave throwaway colleges and accounts behind. Newer ones clean up. Wipe the database if it gets cluttered.
- There are no automated browser tests in the repository. Screens were checked with headless Chrome through `scripts/screen-driver.js` (usage at the top of the file).
- **Nothing has been tried on a real phone**, and there has been no load test.

## 7. Rules to keep

These came from the owner and the specification.

- **Wording** is plain and short, written for students. Never show a raw error.
- **Wireframes first:** follow the screen with that ID, keeping the existing UI components and theme. Do not restyle the student app.
- **Branding (BR-01):** CCC logo top right on every screen, "Powered by CCC" and copyright in the footer.
- **Phase 1 is institution students:** sign in by code, join with a join code checked against the college's roll list. Public "on my own" sign-up is off (`ALLOW_SELF_SIGNUP`).
- **Signed-in people never see the public pages.**
- Students see **only approved content**, and never an answer before the rules allow it. Practice and assessment questions are separate pools. Authors cannot approve their own work.
- Roadmap, thresholds, timings and patterns are **editable settings**, not code.
- When the specification does not say, choose, and write it under **"To confirm with CCC"** in that contract file.
- A task is done when it works through the gateway in Docker, has a migration, tests, a role check and an updated contract file, and works on phone and computer.

## 8. Traps already found

| Trap | What to know |
|---|---|
| Next.js drops `content-encoding` in `app/v1/[...path]/route.ts` | Never compress replies there; it breaks them |
| The live channel is server-sent events | Gateway and app must pass it unbuffered. One copy of the live service only |
| Phones on a classroom network use plain `http` | No `crypto.randomUUID`; use `newId()` from the shared package |
| Result → Solutions in-app navigation sometimes stuck with the service worker | Those links load a full page (`fullPage`). Cause never found |
| Some embedded browsers do not register service workers | Test offline in real Chrome |
| Values computed differently on server and browser | Causes React hydration errors; set them in an effect |
| One-time code limits (30 s, 5 an hour) | Use a new number for each test run |
| Request limits are per signed-in person | See `docs/contracts/gateway.md`; counts live in memory |
| Answer keys go to the phone for offline practice | Chosen knowingly; reversible (`quizpractice-service.md`) |
| Topic locks | Practice refuses locked topics; lessons stay open unless `V1_ENFORCE_LOCKS=true` |
| Under-18 consent | Enforced on `/v1` only, **not** on `/api` or the old student screens in the staff console |
| `web/src/pages/` | Holds old public and student screens that duplicate the student app; to be removed |

## 9. Where to start

**Day 1:** set up, run the tests, try the five flows above, read `docs/STATUS.md`, and open the specification beside `Tasks.md`.

**Then, in this order.** This order is a recommendation; confirm it with the owner.

| # | Work | Why first | Done when |
|---|---|---|---|
| 1 | Close safety gaps: remove the old public, join and learner screens in `web/src/pages` and their routes in `web/src/App.tsx` (keep `StaffLogin` and `AppEntry` in `Account.tsx`, and `Profile.tsx`, which the console uses), and stop `/api` learning calls for learners who are waiting or paused | Consent can be bypassed | A waiting learner is refused everywhere; tests cover it |
| 2 | Progress checks and topic tests update the roadmap (BT-05, BT-07; no task number yet). Look at `analyticsprogress-service/src/lib/placement.js` and `assessment-service/src/exam.js` | "Must" requirements that join tests to learning | Passing a check or topic test moves levels and the plan |
| 3 | **R-23** trainer projector view with keyboard or clicker control (`web/src/modules/trainer/live/`). View built 28 November; team votes (LC-10) and a real projector check remain | The live basics exist; this makes them usable in class | Works on a projector |
| 4 | **R-24** peer instruction (`votes.round` already exists), then **R-27** session reports and follow-up practice | Acceptance check 8 | Two votes, the shift chart, a report that assigns practice |
| 5 | **R-30** question statistics, then **A-24** its screens | Acceptance check 6 | Difficulty updates after 30 attempts; wrong keys flagged |
| 6 | **R-28**, **R-29**, **A-23** trainer and coordinator dashboards | The coordinator has nothing; acceptance check 11 | Learning gain exported to Excel |
| 7 | **A-20**, **A-16**, **A-22**, then **A-21**, **A-25** sources, maths and pictures, trainer guides, templates, AI drafting | Needed to produce real content at scale; checks 7 and 9 | As in `Tasks.md` |
| 8 | **R-25**, **R-26**, **R-31**, **R-32**, **A-26**, **A-27** extras, weak Wi-Fi and scale, pools, security, monitoring | Hardening before launch | Load test reports, restore tested |

Also needed, with no task number: a real SMS and email provider (`auth-service/src/lib/otp.js`, function `deliver`), account self-service (edit, download, delete), notifications, and the guardian's summary pages. **Writing real content is the largest job and can run alongside from day 1.**

### Release acceptance checks (specification section 25)

| # | Check, shortened | State |
|---|---|---|
| 1 | Baseline gives placement and roadmap | Built, with sample questions |
| 2 | Locks, and trainer opens early with a reason | Built (lessons stay open unless enforced) |
| 3 | Mastery, spaced reviews, failed review drops a level | Built; tested by moving dates |
| 4 | Batch targets show in practice; pace moves up by itself | Built; covered by rule tests, not one end-to-end run |
| 5 | Named mistake; three repeats assign remedial work | Built; most remedial texts not written |
| 6 | Difficulty updates after 30 attempts; wrong key flagged | Not built |
| 7 | AI-drafted wrong answer caught | Not built |
| 8 | 60 students, peer instruction, follow-up | Partly: join and single vote; not load tested |
| 9 | Trainer PDF guide updates with content | Not built |
| 10 | "Reference only" material cannot be approved | Built and tested for studio items |
| 11 | Coordinator sees learning gain and exports | Not built |

## 10. Before any real user

- [ ] Real SMS and email provider, then `OTP_DEV_MODE=false` (this also removes the `/v1/dev/...` pages)
- [ ] New values for `JWT_SECRET`, `INTERNAL_KEY`, `PROXY_KEY`, `DB_PASSWORD`, `ADMIN_PASSWORD`
- [ ] Remove or change the dummy accounts and `scripts/dummy-accounts.js` (it is in Git history)
- [ ] `COOKIE_SECURE=true`, HTTPS, `CORS_ORIGINS` limited, `STUDENT_APP_URL`, `PUBLIC_WEB_URL`, `STAFF_SIGNIN_URL` set to public addresses
- [ ] Old student screens in the staff console removed; consent enforced on every route
- [ ] Sample questions and lessons replaced by reviewed content
- [ ] CCC approves privacy, terms and guardian wording; a real support address (the app names support@nebriqo.com)
- [ ] Backups with a tested restore, data retention and erasure (A-26)
- [ ] Load tests (150 in a live class, 2,000 in a test) and checks on real Android phones and iPhones
- [ ] More than one gateway or live service needs shared counts and channels (Redis or PostgreSQL notify)

## 11. Documents: which to trust

| File | State |
|---|---|
| `HANDOVER.md`, `docs/STATUS.md`, `docs/contracts/*` | Current |
| `Tasks.md` | Progress paragraph current; the two-person ownership tables are history |
| `docs/auth-service.md`, `docs/postman/` | Mostly current for auth; the contract file is newer |
| `docs/ROLES-AND-SCREENS-PLAN.md`, `docs/learner-core.md` | **Old** plans and the first learner screens. Background only |

`docs/contracts/analyticsprogress.md` (settings, mastery, pace) and `analyticsprogress-service.md` (everything else) are both in use.

## 12. Open questions for CCC

Specification section 23 (book rights, question banks, authors, programme lengths, largest test and class, extra recruiters, reuse of the NxtAgent.ai engine, portal link, pilot colleges) and every **"To confirm with CCC"** note:

```bash
grep -rn -A2 "To confirm with CCC" docs/contracts
```

The biggest are the placement clusters and figures, test sizes and timings, which attempt counts as the score, how guardians are verified, and who supplies real questions and lessons.
