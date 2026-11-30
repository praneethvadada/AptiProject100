# Technical audit

> **Internal document. Do not send outside the development team.** It describes how to get past the app's protections, and some of those problems are open now. The showcase (`index.html`) carries only a summary.

Audit date: 29 November 2026. Code: commit `8839fea` plus the uncommitted projector-view changes. No source file was changed.

## 1. How this was checked

| Label | Meaning |
|---|---|
| **Seen** | Done in headless Chrome or by calling the running system, on a throwaway copy with its own empty databases |
| **Tested** | Covered by the project's automated tests, which were run here; not repeated by hand |
| **Code** | Read in the source only. Not proof that it works |
| **Device** | Cannot be confirmed without physical phones, a projector, a network or a real provider |

The throwaway copy ran on ports 23000, 23001 and 28080. Only the port numbers, container names and `.env` (taken from `.env.example`) differed.

## 2. Test results

16 suites in `scripts/test-all.sh`, plus the console's own `npm test`. About 1,230 individual checks passed.

| Suite | Checks passed | Note |
|---|---|---|
| quiz unit / e2e | 60 / 146 | |
| analytics unit / e2e | 64 / 118 | **`npm test` fails on Node 24** (see 6.1); all 64 pass when the files are named |
| content unit / e2e | 72 / 95 | |
| assessment unit / e2e | 114 / 208 | |
| studio unit / e2e | 59 / 61 | |
| live unit / e2e | 8 / 44 | |
| auth e2e | 90 | |
| gateway e2e | 27 | |
| shared package | 58 | |
| console unit (projector keys) | 8 | Not part of `test-all.sh` |
| console type check | passed | |

The first run also showed auth e2e and the type check failing. That was this audit's own copy leaving out folders inside installed packages; both passed after a clean install.

## 3. Security findings

Ordered by severity. "Verified" findings were reproduced on the throwaway copy.

### S1. Critical: anyone can claim a student's account (verified)
The old password sign-up, `POST /api/auth/signup`, is public. With no sign-in, a caller can list colleges and branches, then create the account for a roll number by giving a name and password.
- Asked for: college, branch, roll number, name (compared only if the college recorded one). **Not** asked: one-time code, join code, birth date.
- Result: `201 APPROVED`, working tokens, practice allowed, guardian state "not required".
- The real student was then **refused** (403) when joining with the same roll number.
- `ALLOW_SELF_SIGNUP=false` does not affect this route. A screen for it is live at `/signup/college` in the staff console.
- Code: `services/auth-service/src/routes/public.js:26`, `gateway/src/config.js:20`.
- **Fix:** remove the route, its public-route entry and the old screens.

### S2. Critical with the default key, High otherwise: the `/internal` block can be passed (verified)
The gateway blocks `/internal` with a case-sensitive pattern (`gateway/src/middleware/auth.js:12`). The services match paths **without** regard to case, and the gateway does not remove an `x-internal-key` header sent from outside.
- `/api/auth/internal/...` → 404. `/api/auth/INTERNAL/...` → reaches the service.
- Without the key: 403. With the key: an ordinary, newly made student received **sign-in tokens for another student**.
- The code's fallback key is also the value in `.env.example`, and your local `.env` uses that value.
- Also reachable this way: other internal routes, including the practice question bank and question publishing.
- **Fix:** match case-insensitively (or reject any path whose lower-case form contains `/internal`), delete `x-internal-key` at the gateway, turn on case-sensitive routing in services, and refuse to start with a default key.

### S3. Critical if deployed with defaults: sign-in codes are returned to the caller (verified)
`OTP_DEV_MODE` is on unless set to `false`. `POST /api/auth/otp/send` returns the code to whoever asked, and `/v1/dev/last-otp` shows codes for any number. Anyone could sign in as any student.
- Intended for development and documented, but it fails open.
- **Fix:** default to off; refuse to start in production while on.

### S4. High: secrets have working defaults (code)
`JWT_SECRET`, `INTERNAL_KEY`, `PROXY_KEY` and the database password fall back to values written in the repository. Your local `.env` matches `.env.example` for `JWT_SECRET`, `INTERNAL_KEY`, `DB_PASSWORD` and `ADMIN_PASSWORD`. A known `JWT_SECRET` would allow forging an administrator's token (not exercised).
- **Fix:** no fallbacks outside development; startup check; new values before any shared use.

### S5. High: guardian consent is not enforced on `/api` (verified)
A test learner aged 14, waiting for a guardian, was refused by `/v1` (403) but accepted by `/api`: practice session (201), answer (200), baseline start (200), lesson progress (200). One practice answer and one baseline attempt were **stored**. The privacy page says nothing about learning is kept before agreement.
- Already noted in `HANDOVER.md`; this confirms it.
- **Fix:** enforce consent in the learning services or at the gateway for `/api` too, and remove the old learner screens.

### S6. Medium: two refreshes at once sign the person out (verified)
Refresh tokens are single-use, and a second use is treated as theft: every session ends, including the new one.
- Two simultaneous refreshes: one 200, one 401, and the new token then returned 401.
- Four pages loaded together with an expired access token: three were sent to "session expired".
- Likely with several tabs or link prefetching; how often real users would hit it was not measured.
- **Fix:** allow a short reuse window that returns the same replacement, or serialise refreshes.

### S7. Medium: a disabled account keeps working for up to 15 minutes (verified)
After an administrator disabled a trainer, the old token still got 200 from live classroom, tests and batch lists. Only `/api/auth/me` refused.
- **Fix:** a short deny list at the gateway, or a shorter token life.

### S8. Medium: console tokens in browser storage, no protective headers (verified headers, code storage)
The staff console keeps access and refresh tokens in `localStorage` (`web/src/lib/api.ts`). Its pages send no Content-Security-Policy, X-Frame-Options or nosniff header. The student app has the last two but no CSP.
- **Fix:** add headers in `web/nginx.conf`; consider cookie sessions as the student app uses.

### Low
| ID | Finding | Evidence |
|---|---|---|
| S9 | Gateway echoes any website in `Access-Control-Allow-Origin` (no credentials allowed) | Verified |
| S10 | The 3-try code limit is not atomic: 60 parallel guesses got 4 tries counted; the correct code among them was **not** accepted | Verified |
| S11 | "Must change password" is enforced only by the console screen | Code |
| S12 | Staff console container runs as root; no HTTPS in Compose; `COOKIE_SECURE=false` by default | Verified user, code |

### What held up (verified)
- Role rules refused students and trainers on admin routes, including upper-case paths.
- A student adding `x-user-role: admin` was refused.
- One student could not open another's practice session or results, an unassigned test, batch results, or change pace.
- Without the key, internal routes refused every call.
- Live-class answers and charts did not reach phones before the trainer showed them (150 phones).
- Gateway, auth service and student app containers run as non-root users.
- Rate limits and account lockout pass their tests.

### Not checked
Dependency vulnerabilities (`npm audit` was not run), penetration testing, upload abuse (limits are 2 MB and 10 MB in code), secret scanning of Git history, backup security.

## 4. Missing validations and defects

| ID | Defect | Evidence |
|---|---|---|
| V1 | Raw validation text reaches users: an over-long join code shows "String must contain at most 20 character(s)"; others show "Required" and "Expected string, received number". The field has no length limit, and the gateway allows 20 characters where auth allows 40 | Seen (`s68`) |
| V2 | Server error (500) for `GET /api/auth/admin/audit?from=abc` | Verified |
| V3 | Server error (500) for a null character in the admin user search and in the **public** enquiry form's name | Verified |
| V4 | A page number far out of range answers "Invalid id format" | Verified |
| V5 | The public home offers "On my own" and the join step offers "Start on the free plan", though sign-up without a code is refused | Offer seen; refusal read in code |
| V6 | The public page for guardians promises a weekly summary and control of data. Neither is built | Seen (`s02`), `docs/STATUS.md` |
| V7 | `POST /v1/content/topics/:id/notify` and bookmark removal do not check guardian consent | Code |
| V8 | Old console sign-in shows a Google button; Google sign-in is not set up | Seen (`l05`) |

## 5. Feature status

### Working, seen on the running app
| Feature | What was done |
|---|---|
| Public pages and sign-in by code | Opened every page; signed in with a development code |
| Join with code and roll number | Under-18 joined end to end |
| Guardian consent | Ask, wait, agree, withdraw, access paused |
| Lessons | Opened, saved for offline |
| Practice and mistake book | 10 questions, named mistakes, results |
| Speed drill | One sprint |
| Baseline, placement, plan | Both parts, one-device switch, plan built |
| Home, roadmap, progress | After real activity |
| Offline | Server stopped: saved list, lesson, 10 answers queued and then synced |
| Live class and projector | Two browsers, keyboard control; 150 simulated phones |
| Staff tests | Create, publish, schedule, take, result, solutions |
| Batch results | Ranks, heat map, question analysis |
| Content workflow | Write, validation, submit, review, approve |
| Role separation | Menus per role; refusals by API |

### Covered by automated tests, not repeated by hand
Excel imports and exports, bulk uploads, spaced review pass and fail (dates moved), automatic pace changes, opening topics early, three reports hiding a question, rate limits, lockout, settings and roadmap changes, audit log writing.

### Screen opened only (actions not tried by hand)
Admin editors (colleges, batches, join codes, people, roadmap, settings, patterns), enquiry form, open topics early, Excel import page, light mode.

### Partly built
| Feature | Missing |
|---|---|
| Roadmap | Topic tests and progress checks do not update it (BT-05, BT-07) |
| Topic locks | Practice refuses; lessons stay open unless `V1_ENFORCE_LOCKS=true` |
| Live classroom | Second vote, polls, team votes, weak Wi-Fi handling, session reports, votes into progress |
| Remedial work | Most lesson texts and contrast questions |
| Content | Lessons for 4 of 78 topics; 69 practice and 165 test questions, all samples |
| Audit log | Roadmap, settings, content and test changes |
| Coordinator | Home page only |

### Not built
SMS and email delivery, trainer guides, source library, question statistics, trainer and coordinator dashboards, account edit, download and deletion, notifications, guardian summary, maths and pictures in questions, AI drafting, backups, retention, monitoring, payments.

### Needs physical hardware or outside services
| Item | Why simulation is not enough |
|---|---|
| Real Android phones and iPhones | Layout, keyboards, storage limits, performance |
| Offline and service worker on phones | Browser behaviour differs; iOS storage eviction |
| QR scanning | Needs a camera and a reachable address, not `localhost` |
| Projector and presenter clicker | Key codes and readability across a room |
| Classroom Wi-Fi with 150 phones | Radio capacity, drops, one shared address |
| Full screen and screen-leave record | Differs on mobile browsers |
| SMS and email provider | `deliver()` only writes to the log |
| Production HTTPS and cookies | Never run behind a real domain |
| Screen readers | No accessibility audit was done |

## 6. Technical debt

1. `analyticsprogress-service` `npm test` is `node --test test/`, which fails on Node 24 although setup asks for "22 or newer". It passes on Node 20. Node 22 was not tried.
2. CI (`.github/workflows/ci.yml`) runs `npm test --if-present`; only that one service has a `test` script, so the other services' unit tests, the shared tests, the console tests and all end-to-end tests do **not** run in CI.
3. Two APIs for the same actions (`/v1` and `/api`) with different checks and error shapes. This is the root of S5.
4. Old duplicate screens in `web/src/pages/` (about 1,700 lines, including files still needed for staff sign-in).
5. Shared helpers copied into each service (`lib/common.js`, no longer all identical); `services/_shared/` unused.
6. `gateway/src/v1/index.js` is one 742-line file.
7. Builds are not reproducible: service images use `npm install`; the student app uses `--no-frozen-lockfile`.
8. No structured logging, metrics, backups or restore test.

## 7. Performance

### Live class at its stated capacity (verified, one laptop, no real network)
150 students, 150 open realtime channels through the student app, all requests at once.

| Step | Replies | Median | 95th percentile | Slowest |
|---|---|---|---|---|
| Join | 150 × 200 | 255 ms | 311 ms | 312 ms |
| Question notice reaching phones | 150 of 150 | 38 ms | 45 ms | 45 ms |
| Read question | 150 × 200 | 271 ms | 296 ms | 298 ms |
| Vote | 150 × 200 | 205 ms | 225 ms | 226 ms |
| Read result | 150 × 200 | 144 ms | 166 ms | 169 ms |

The 151st phone was refused (`session_full`). The trainer saw 150 answers. This was one run with one question. It is **not** a classroom or Wi-Fi test.

### Concerns (code)
- The gateway keeps idempotency records and never removes them (`gateway/src/v1/index.js`, `idem`): memory grows until restart.
- Most learner requests first ask auth for the person (one extra call each).
- Rate-limit counts and live-class listeners are held in memory, so only one gateway and one live service can run.
- Batch results and student lists are returned whole, without pages.
- Some foreign keys lack an index (see [03-DATABASE.md](03-DATABASE.md)).
- Not tested: 2,000 students in one test (specification target), large data, slow networks.

## 8. Recommended order of work

| Order | Work | Findings | Rough size |
|---|---|---|---|
| 1 | Remove the old sign-up route and old screens | S1, S5 (partly), V8 | Small |
| 2 | Fix the `/internal` block and strip the key header; test with upper-case paths | S2 | Small |
| 3 | Startup refusal for default secrets and development mode; new secrets | S3, S4 | Small |
| 4 | Enforce guardian consent for every learning route | S5, V7 | Medium |
| 5 | Refresh reuse window; revoke disabled accounts | S6, S7 | Medium |
| 6 | Validation messages, 500s, console headers | V1 to V4, S8 | Small |
| 7 | Run every test in CI; fix the test script | 6.1, 6.2 | Small |
| 8 | Providers, real devices, load tests, backups, monitoring | | Large |

Sizes are estimates, not commitments. Items 1 to 3 should come before anyone outside the team can reach the app. Evidence files: [evidence/](evidence/).
