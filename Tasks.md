# Tasks: Praneeth and Raghuveer

> **One developer works on all tasks.** Start with `HANDOVER.md` (setup, traps and the recommended order) and `docs/STATUS.md`. Everything below about two people and who owns which folder is history: keep it only as a way to group work and as the boundary between services.

**Progress:** A-01 to A-14, A-17 to A-19 and R-01 to R-22 done; A-15 and A-16 done except contrast questions and maths/images in questions (the admin set-up is complete: roadmap, settings and company patterns are built and tested; the three admin pages need a visual check by Praneeth). A-09: the 78 topics of spec table 7.4 are loaded (F10 Q30 L15 N5 V11 D7, 94 prerequisite links) with the loop and ordering checks, admin API and bulk import (`docs/contracts/content-service.md`). Foundations are "Drill" topics (no seconds, a fluency target). A-10: Roadmap page (list, add/edit/delete, dependency map drawn from the data). A-11: settings with four levels (app, company, batch, student; most specific wins) in `content-service`, the admin page "Mastery and speed", and `/internal/v1/settings?userId=` which the learning engine already reads. A-12: company patterns (the six spec patterns, editable, add/remove companies; the learning engine's config client reads them). R-05: prerequisite locks follow the unlock setting (Practised or Mastered), trainers (own batches only) and admins open topics early with a recorded reason, students are told what a locked topic needs (`docs/contracts/analyticsprogress-service.md`). The student app lists locks but does not refuse lessons until it has practice (`V1_ENFORCE_LOCKS`). R-09: the student app has a Roadmap page (map by track and week, coloured by level, locked topics explain what opens them, plus a by-week list). R-11: practice in the student app (three levels, pace timer, hint, confidence, feedback naming the mistake, worked solution, results, unlocking), with 45 sample questions for F1-F3 (`docs/contracts/quizpractice-service.md`). Content studio core: authors write questions and mistakes, reviewers approve (never their own), Excel import with a skipped-rows report, approved questions reach practice (`docs/contracts/author-editing-service.md`). Lessons (A-13/A-19/R-10): concept notes, formulas and solved examples are written, reviewed and published; the topic page has recall steps, a hidden-first formula card, three-stage examples, diagrams, the level and a quick check. Still open: contrast questions (A-15), maths and images in questions (A-16). Fixed 2026-11-26 (part of A-26): request limits count signed-in people individually and visitors by their real address, passwords lock after repeated wrong tries (`docs/contracts/gateway.md`). Mistake book and spaced review (R-12/R-13): a Review page with due topics, mixed practice, the mistake book, and a lesson plus contrast set for a repeated mistake; a failed review drops the topic to Practised (tested by moving due dates; written contrast pairs and remedial lesson texts still to come). R-06: the baseline test (55 questions, 58 minutes, two timed parts) with server clock, continuous save, offline answers, resume, one device at a time, auto-submit and a per-section result (`docs/contracts/assessment-service.md`); its 79 questions are samples. R-07: placement per topic cluster (skip ahead, quick review, learn), optional skip of Foundations, tested-out topics Mastered and in review, and a week-by-week plan fitted to the batch's weeks and hours (clusters and figures to confirm with CCC). R-08: the daily plan on Home (warm-up from weak foundation skills, today's topic, review and mistakes, ticked as done, streak). R-14: speed drills (sprints, calculation, shortcut and recognition drills, personal bests) and the speed report flagging accurate-but-slow and fast-but-careless; recognition questions are samples. R-15: the student Progress page (mastery by area, speed, mistakes, test scores, days active) and Report a problem on practice questions, with a reviewer page; three students' reports hide a question. Learning gain waits for a later test. R-16: practice goes on without a connection (answers held on the phone and sent later, today's practice and lesson saved in advance), light mode, and smaller lesson pictures; checked in headless Chrome with the connection cut and slowed, not yet on a real phone. R-17: trainers and administrators can make topic tests, progress checks, full and company mocks and the final test through the API; every student gets a paper of equal difficulty, and the final is a parallel form of their baseline (samples only; taking the tests is R-18). R-18: students have a Tests tab and take staff tests on the exam screen (section rules, negative marking, continuous save, auto-submit, survives a refresh with no connection); a test is opened to students through the API until R-20 gives trainers a screen. Checked in headless Chrome, not on a real phone. R-19: results with accuracy, speed, section and topic analysis, solutions once a test is over for everyone, and learning gain on Progress. A topic test or progress check does not yet change the roadmap (BT-05, BT-07). R-20: trainers and administrators make, publish and schedule tests in the console (start, end, 1 to 5 attempts); students can retake where allowed. The administrator’s view of these pages needs a check on screen. R-21: Batch results in the console (ranks, topic heat map, question analysis, Excel download); staff tests record leaving the screen or full screen and show it to the student and trainer (checked in headless Chrome, not on a real phone; the administrator's view is tested through the API only). R-22: live classes: a trainer opens a session with practice questions (code and QR), students of the batch join from the phone, vote, and see the result when the trainer shows it; changes reach phones over server-sent events (`docs/contracts/live-classroom-service.md`; checked in headless Chrome, not on a real phone or with 150 people). Votes are not yet saved to progress (R-27). R-23 (2026-11-28), projector view: a full-screen view of a live class with large type, join code and QR, timer, answer count, result only when shown, and keyboard or clicker control (`docs/contracts/live-classroom-service.md`; checked in headless Chrome, not on a real projector or clicker). Still open in R-23: team votes for students without a phone (LC-10). Handover prepared 2026-11-27 (`HANDOVER.md`, `scripts/setup.sh`, `scripts/test-all.sh`). Next (see HANDOVER section 9): safety gaps, roadmap updates from tests, then the rest of R-23; progress checks and topic tests updating the roadmap (BT-05, BT-07) is still not a task. Also done (not a numbered task): the guardian step for learners under 18 in the student app (ask, wait, agree, decline, withdraw; `docs/contracts/auth-service.md`; checked in headless Chrome; no real SMS). Auth changes are in `docs/contracts/auth-service.md`.

Plan source: the CCC Functional Specification and `docs/ROLES-AND-SCREENS-PLAN.md` (roles, pages, services).
Task sizes: **S** about 1–2 days · **M** about 3–5 days · **L** about 1–2 weeks. IDs like (LP-01) are the spec's requirement IDs.
The split is a proposal: swap the two tracks if you prefer. What matters is that **each person owns separate folders and services**, so work does not collide.

---

## 1. How the work is split

| | **Track A: Platform, People, Admin and Content** (Praneeth) | **Track B: Learning engine, Student app, Assessments and Live** (Raghuveer) |
|---|---|---|
| Idea | Everything about *who* uses the system and *what content* exists | Everything about *how students learn and are tested* |
| Services | `auth-service`, `content-service`, `author-editing-service` | `quizpractice-service`, `analyticsprogress-service`, `assessment-service`, `live-classroom-service` |
| Apps | Staff console shell, admin, content studio, coordinator dashboards | Student app (`frontend/`), the `/v1` layer, trainer module (test builder, live console, projector) |
| Roles it serves | Admin, Content author, Content reviewer, Programme coordinator | Student, Trainer |
| Gives to the other | Roles/permissions, batches, roadmap, settings, approved content | Mastery and progress data, question statistics, results |

### Who owns which folder (edit only your own; ask for a PR into the other's)

| Path | Owner |
|---|---|
| `services/auth-service/` | Praneeth |
| `services/content-service/` | Praneeth |
| `services/author-editing-service/` | Praneeth |
| `services/quizpractice-service/` | Raghuveer |
| `services/analyticsprogress-service/` | Raghuveer |
| `services/assessment-service/` | Raghuveer |
| `services/live-classroom-service/` | Raghuveer |
| `services/_shared/` (shared helpers) | Both, small PRs, the other reviews |
| `gateway/src/middleware/`, `gateway/src/config.js` | Praneeth |
| `gateway/src/v1/` (the student app's API) | Raghuveer |
| `frontend/` (student app, Next.js) | Raghuveer |
| `web/src/shell/`, `web/src/modules/admin/`, `modules/content/`, `modules/coordinator/` | Praneeth |
| `web/src/modules/trainer/` | Raghuveer |
| `docker-compose*.yml`, `.env.example`, CI, `CODEOWNERS` | Praneeth |
| `docs/contracts/<service>.md` | The owner of that service |
| `scripts/seed-*.js` | Each person for their own services |

---

## 2. Working agreements (so we do not collide)

1. **Contract first.** Before one of us uses the other's service, the provider writes or updates `docs/contracts/<service>.md` (endpoints, request and response, errors, example). The consumer builds against **fake data that follows the contract** until the real thing lands.
2. **One owner per file.** If you need a change in the other's area, open a small PR to them (or ask them). Never push edits straight into their folders.
3. **Migrations belong to the service owner only.** Additive and numbered; never edit one that has been applied.
4. **Small PRs, merged daily.** Branch names: `praneeth/<area>-<what>` and `raghuveer/<area>-<what>`. One feature per PR, under about a day of work. Rebase on `main` every morning. The other person reviews every PR that touches a contract, `_shared`, the gateway or compose.
5. **Shared files are append-only sections.** `README.md`, `.env.example`: each person edits only their own section. Compose is split per track (task A-01) so we stop editing the same file.
6. **Staff console is module-based.** Each role area is a folder under `web/src/modules/<name>/` that registers its own routes and menu items in one `index.ts`. Adding a screen never touches another person's module.
7. **10-minute daily sync, 30-minute weekly demo.** The demo is run against the Docker stack, not a laptop-only build.
8. **Definition of done:** works through the gateway in Docker · contract doc updated · migration included · tests for the rules (not only the happy path) · seed/dummy data updated · role permission checked · works on phone and desktop · no real secrets in the repo.
9. **Dummy accounts and demo data** live in each person's own seed script so a fresh clone can be brought to a working demo with one command each.

---

## 3. Sprint 0: do together first (about 2 days)

| ID | Task | Who | Output |
|---|---|---|---|
| S-01 | Agree the **role and permission matrix** (who may see/do what, per role, per batch) | Praneeth drafts, Raghuveer reviews | `docs/contracts/roles.md` |
| S-02 | Agree the **content formats** that cross services: Topic, Concept chunk, Formula card, Solved example, Question (options with misconception codes, hint, shortcut, target time, pool), Misconception, Test blueprint, Company pattern | Praneeth drafts, Raghuveer reviews | `docs/contracts/content-formats.md` |
| S-03 | List the **calls between services** (who calls whom, for what) and write the first version of each provider's contract | Each writes their own | `docs/contracts/*.md` |
| S-04 | Agree the **design tokens** (nebriqo colours, fonts, spacing) used by both the Next student app and the React staff console | Raghuveer provides, Praneeth applies in console | `docs/design/tokens.md` |
| S-05 | Agree **tenant scoping**: every learner record carries `college_id` and `batch_id`; every list API filters by the caller's scope | Both | section in `roles.md` |
| S-06 | Decide the open questions in section 7 of this file | Both, then Praneeth records | `docs/DECISIONS.md` |

---

## 4. Track A: Praneeth (Platform, People, Admin, Content)

### A-I. Foundations (Sprint 1–2) · unblocks Raghuveer, so do these first

| ID | Task | Size | Depends on | Done when |
|---|---|---|---|---|
| A-01 | Split Docker compose per track (`compose/platform.yml`, `compose/learning.yml`, `compose/apps.yml` with `include:`), add `CODEOWNERS`, PR template, CI (typecheck, tests) | S | S-03 | Each of us edits only our own compose file |
| A-02 | **One `student` role.** Merge `learner` and `student`; migrate data; hide the public "on my own" sign-up behind a flag; shared permission helper in `_shared` | M | S-01 | Existing students keep working; one role in the database |
| A-03 | **Batches.** College → Batch (programme length 6/8/12/16 weeks, hours per week, target-time overrides, join code), batch CRUD API and admin screens | M | S-01 | A student belongs to one batch; join code attaches to a batch |
| A-04 | **Trainer scoping.** Assign trainers to batches; every list a trainer sees is limited to those batches; internal call `GET /internal/scope/:userId` for other services (AC-03) | M | A-03 | A trainer cannot read another batch (tested) |
| A-05 | **Staff console shell**: role-based menu, module registry, nebriqo styling, CCC logo top-right and footer (BR-01), empty-state home per role; move existing admin pages into `modules/admin/` | M | S-04 | Raghuveer can add `modules/trainer/` without touching our files |
| A-06 | **College-email sign-in** for students (decision D1) and staff forced password change | S | D1 | Works end to end |
| A-07 | **Excel bulk upload** for students and staff with a per-row error report (AC-02) | S | A-03 | Bad rows reported and skipped |
| A-08 | **Audit log**: who changed what and when (admin actions here; content actions in A-14) | M | A-05 | Admin can view and filter it |

### A-II. Admin settings (Sprint 2–3)

| ID | Task | Size | Depends on | Done when |
|---|---|---|---|---|
| A-09 | **Roadmap data**: topics, tracks, prerequisites, weeks, target seconds in `content-service`; **load the 78 topics from spec table 7.4**; validation for loops and topics scheduled before their prerequisites (LP-01) | M | S-02 | Seeded; invalid edits refused |
| A-10 | **Roadmap editor** + dependency map drawn from the data (LP-10), edit topics and prerequisites | M | A-09 | Add a topic and see the map update |
| A-11 | **Settings service**: mastery thresholds, review gaps, unlock level, pace multipliers, target times at four levels (app → company → batch → student, most specific wins) (SP-01..03) | M | A-09 | One API returns the effective value for a student |
| A-12 | **Company patterns** (TCS, Infosys, Wipro, Accenture, Cognizant, Capgemini): sections, questions, seconds per question, editable (CP-01) | S | A-11 | Raghuveer's mocks read them |

### A-III. Content studio (Sprint 3–5) · author and reviewer

| ID | Task | Size | Depends on | Done when |
|---|---|---|---|---|
| A-13 | **Content item model** in `author-editing-service`: concept note, formula card, solved example, question, misconception, with versions and statuses (draft, in review, sent back, approved) | L | S-02 | Items saved with history |
| A-14 | **Separation of duties** and change log: an author cannot approve their own item; every change logged (RA-02, governance) | M | A-13 | Tested |
| A-15 | **Misconception library**: code, topic, description, example, remedial lesson, contrast questions (MC-01) | M | A-13 | Raghuveer reads codes |
| A-16 | **Item editor** (author): maths notation, images, options each tied to a misconception or "careless slip", hint, shortcut, target time, exam tag, pool | L | A-13, A-15 | Author can create a full question |
| A-17 | **Review queue** (reviewer): edit, approve, send back, reject; flagged items first (RA-01/02) | M | A-14 | Approved only by someone else |
| A-18 | **Excel question-bank import** with the exact columns from the spec and a skipped-rows report (EX-10) | M | A-13 | Template provided |
| A-19 | **Publish pipeline**: approved items go to `content-service` (chunks) and `quizpractice-service` (questions); never publish unapproved or Reference-only (RA-03) | M | A-17, R-02 | Student sees only approved content |
| A-20 | **Source library**: upload PDF/Word/Excel up to 200 MB, rights status (Owned / Licensed with end date / Reference only), auto-hide when a licence ends (EX-01/02) | M | A-13 | Reference-only cannot be approved |
| A-21 | **Question templates**: parameters, value ranges, answer formula, wrong-option rules; the program computes answers (AI-01) | L | A-16 | Generates valid questions |
| A-22 | **Trainer guides**: structure from 14.1, PDF generated from the same master as student content, ratings and comments (TC-01..05) | L | A-13 | One edit updates PDF and student view |

### A-IV. Dashboards, quality and later (Sprint 6–8)

| ID | Task | Size | Depends on | Done when |
|---|---|---|---|---|
| A-23 | **Coordinator dashboards**: success measures, batch and college comparison, Excel export (RP-03..05) | L | R-30 | All 11 spec measures shown |
| A-24 | **Question statistics and flags** screens for reviewers (IQ-01..04) | M | R-31 | Flagged items sent back to review |
| A-25 | **PDF extraction + AI drafting with automatic checks** (second solve, code check, option check, human review) (EX-03..09, AI-02..07) | L | A-13, A-21 | Behind a feature flag |
| A-26 | **Security and privacy**: DPDP Act 2023 practices, retention (programme + 3 years then anonymise), daily backups with 30-day restore, secrets handling, rate limits | M | | Restore tested |
| A-27 | **Observability**: structured logs, request IDs, health and metrics, alerts | M | | One dashboard for the stack |

---

## 5. Track B: Raghuveer (Learning engine, Student app, Assessments, Live)

### B-I. Foundations (Sprint 1–2)

| ID | Task | Size | Depends on | Done when |
|---|---|---|---|---|
| R-01 | Take over `frontend/` and `gateway/src/v1/`; adapt to the single `student` role and batch scoping | S | A-02 | Sign-in and join still work |
| R-02 | **Config client**: read roadmap, settings and company patterns from `content-service` (cached) with a safe fallback to the current sample data | S | S-02 | Engine never hard-codes thresholds |
| R-03 | **Mastery engine to the spec**: Practised (≥70% over ≥15), Mastered (≥80% at test pace in two sessions on different days incl. ≥5 medium/hard), Retained (day 7 and day 21 reviews); all thresholds read from settings | M | R-02 | Replaces my placeholder rules |
| R-04 | **Pace stages** Learning → Steady (×1.5) → Test pace (×1.0) → Exam ready (×0.8), auto move up at ≥80% over 20 questions, trainer override API (SP-03/04) | M | R-03 | Tested |
| R-05 | **Prerequisite locks** from roadmap data; trainer **early-open with a reason** for a student or batch (LP-02/03) | M | A-09 | Reason recorded |

### B-II. Baseline, plan and learning screens (Sprint 2–4)

| ID | Task | Size | Depends on | Done when |
|---|---|---|---|---|
| R-06 | **Baseline test engine**: blueprint (55 questions, 58 min), two stages, timer, palette, continuous save, resume, auto-submit (BT-01/02/04) | L | R-02 | Resumes after a dropped connection |
| R-07 | **Placement and plan builder**: test out / quick review / full learning per cluster; plan fitted to 6/8/12/16 weeks and batch hours; tested-out topics Mastered (BT-03, LP-04/05, FD-04) | L | R-06 | Placement report page |
| R-08 | **Daily plan**: warm-up (5–10 min, weighted to weak skills), new learning (20–30), mixed review (10–15) (LP-06, FD-02) | M | R-07 | Home shows it |
| R-09 | **Roadmap map screen** coloured by mastery, locked topics explain what opens them (LP-10) | M | A-09 | Works on phone and desktop |
| R-10 | **Topic page**: concept chunks with a recall question every 2–3 chunks, formula card with recall before showing, three-stage solved examples, why-prompts, diagrams, quick check of 3–5 (LN-01..07) | L | A-19 or sample | Works with sample data first |
| R-11 | **Practice**: three levels, pace-stage timer, hint, confidence tap, feedback naming the mistake, worked solution and shortcut (PC-01..05, MC-03) | L | R-04 | Misconception shown per wrong option |
| R-12 | **Mistake book** and remedial trigger: same mistake 3× in 14 days → remedial lesson + contrast set; clears after 3 correct in a row (PC-06, MC-04) | M | R-11, A-15 | Tested |
| R-13 | **Spaced review**: days 1, 3, 7, 14, 30; correct answers stretch the gap; a failed review drops the topic one level (LP-08/09) | M | R-03 | Review queue visible |
| R-14 | **Speed drills**: 60-second sprints, calculation, recognition, shortcut drills; speed reports flag accurate-but-slow and fast-but-careless (SP-05/06) | M | R-11 | Median time vs target |
| R-15 | **Student progress** page and report-a-problem on a question (RP-01, RA-04) | M | R-03 | Problem goes to the review queue (A-17) |
| R-16 | **Light mode and resilience**: compressed images, practice packs for the day, answers held on the phone until sent | M | | Works on weak 4G |

### B-III. Assessments (Sprint 5–6)

| ID | Task | Size | Depends on | Done when |
|---|---|---|---|---|
| R-17 | **Assessment service**: topic tests, checks (weeks 4/7/10), full and company-style mocks, final test; blueprint, equal-difficulty sets, shuffled order (AS-01/02) | L | R-06, A-12 | Parallel final test form |
| R-18 | **Exam screen**: timer, palette, section rules, negative marking, continuous save, auto-submit (AS-04/05) | L | R-17 | Survives refresh and offline |
| R-19 | **Results and analysis**: score, accuracy, speed, section and topic analysis, solutions after the window (AS-06) | M | R-18 | Student results page |
| R-20 | **Trainer test builder and scheduling** (module `trainer`): counts, timing, negative marking, start/end, attempts (AS-01/03) | M | R-17, A-05 | Trainer schedules a batch test |
| R-21 | **Batch results**: ranks, topic heat map, per-question analysis, Excel export; full-screen exits and tab switches (AS-07/08) | M | R-19 | Export works |

### B-IV. Live classroom (Sprint 6–7)

| ID | Task | Size | Depends on | Done when |
|---|---|---|---|---|
| R-22 | **Live service**: sessions, QR and 6-digit join, realtime channel (WebSocket or SSE), response counts, votes (LC-01/02) | L | A-04 | Phones join and vote |
| R-23 | **Trainer console and projector view** (module `trainer`): push question, hide result until reveal, large type, timer, keyboard/clicker control (LC-02, LC-10) | L | R-22, A-05 | Works on a projector |
| R-24 | **Peer instruction** (two votes and the shift), reveal with the mistake behind the most chosen wrong option (LC-03/04) | M | R-22, A-15 | Shift chart shown |
| R-25 | **Extras**: confidence tap, polls, word cloud, leaderboard with anonymous mode, send the concept chunk to phones (LC-05/08) | M | R-24 | Optional per session |
| R-26 | **Weak Wi-Fi and scale**: answers wait on the phone and send on reconnect; test 150 students in one session (LC-07) | M | R-22 | Load test report |
| R-27 | **Session reports** and automatic follow-up practice for low-accuracy topics (LC-09, LC-06) | M | R-24 | Assigned to students |

### B-V. Data for reports and quality (Sprint 5–8)

| ID | Task | Size | Depends on | Done when |
|---|---|---|---|---|
| R-28 | **Report APIs**: batch progress, students behind plan (alert after one week), topic heat map, common mistakes, trainer dashboard (RP-02, LP-11) | L | R-03 | Trainer batch home |
| R-29 | **Success-measure APIs**: learning gain, mastery vs plan, retention, speed, readiness per company, engagement, live participation, misconception reduction (spec section 20) | L | R-28 | Praneeth's dashboards consume them |
| R-30 | **Question statistics**: attempts, % correct, median time, share per option, discrimination, flags; difficulty re-measured after 30 attempts (IQ-01..04) | L | R-11 | Praneeth's flags screen consumes them |
| R-31 | **Practice vs assessment pools** and exposure limits (IQ-06/07) | M | R-17 | Overexposed questions retire to practice |
| R-32 | **Scale tests**: 2,000 students in one assessment, pages under 2 s on 4G | M | R-18 | Report with numbers |

---

## 6. Calendar view: who works on what, in parallel

| Sprint | Praneeth | Raghuveer | Needs from the other |
|---|---|---|---|
| 0 | S-01..S-06, A-01 | S-01..S-06 | Both |
| 1 | A-02, A-03, A-04, A-05, A-09 | R-01, R-02, R-03, R-05 | R-01 needs A-02. R-05 uses sample roadmap until A-09 |
| 2 | A-06, A-07, A-08, A-10, A-11, A-12 | R-04, R-06, R-07, R-09 | R-09 needs A-09 |
| 3 | A-13, A-14, A-15, A-16 | R-08, R-10, R-11 | R-10/11 use sample content until A-19 |
| 4 | A-17, A-18, A-19, A-20 | R-12, R-13, R-14, R-15, R-16 | R-12 needs A-15 |
| 5 | A-21, A-22 | R-17, R-18, R-19 | R-17 needs A-12 |
| 6 | A-23, A-24 | R-20, R-21, R-22, R-28 | A-23 needs R-29; R-20 needs A-05 |
| 7 | A-25, A-26, A-27 | R-23, R-24, R-25, R-26, R-27, R-29, R-30 | A-24 needs R-30 |
| 8 | Hardening, acceptance checks | R-31, R-32, hardening | Both |

Rebalance rule: if one of us is blocked or ahead, take a task from the other's list **only after agreeing in the daily sync**, and then the owner of that folder reviews.

---

## 7. Decisions needed (they block some tasks)

| # | Question | Blocks |
|---|---|---|
| D1 | Students sign in by mobile code only, or also college email? | A-06 |
| D2 | Is a batch a separate group under a college (a batch may mix branches)? | A-03, A-04 |
| D3 | A trainer sees only batches the admin assigns? | A-04 |
| D4 | Staff sign in with email and password only (no code)? | A-06 |
| D5 | Hide the public "on my own" sign-up for release 1? | A-02 |
| D6 | One staff console (React, port 13001) for all five staff roles, restyled with the nebriqo look? | A-05 |
| D7 | Order after Sprint 2: learning core before content studio (suggested), or the other way round? | Sprint 3–4 order |
| D8 | CCC's answers to the spec's section 23 (books and rights, question banks, authors, programme lengths, largest test and live session, extra recruiters, reuse of the NxtAgent.ai engine, CCC portal link, pilot colleges) | A-20, R-17, R-22, A-26 |

---

## 8. Built to scale into future phases

### Engineering rules (apply to every task)
- **Configuration is data, not code.** Roadmap, thresholds, targets, pace multipliers, company patterns, review gaps: all editable settings with an API. A new topic, recruiter or college never needs a deploy.
- **Tenant scoping everywhere.** Every learner record carries `college_id` and `batch_id`; every list is filtered by the caller's scope. Adding a college or a new programme is just data.
- **One database per service**, no cross-database queries. Services talk through versioned internal APIs (`/internal/v1/...`) and, when needed later, events.
- **Contracts are versioned.** A breaking change means `v2` next to `v1`, never an edit in place.
- **Additive migrations only**, so rolling out is safe.
- **Feature flags** for anything not in release 1 (public sign-up, plans, AI drafting, proctoring).
- **Idempotent writes** (idempotency keys, upserts) so retries and weak networks never duplicate answers.
- **Pagination, rate limits and indexes** from the start; every list API is paged.
- **Every service has tests, a health endpoint, a seed script and a contract doc.**
- **Media and files** go through a storage abstraction (local now, object storage later).
- **Language-ready**: user-facing text through keys, content items carry a `language`, even though only English ships first.

### Where the future ideas (spec section 24) plug in

| Future idea | Where it fits, without redesign |
|---|---|
| Scanned books (OCR) | A pluggable "extractor" interface in `author-editing-service` (A-25); OCR is one more extractor |
| Telugu and Hindi | `language` field on content and guides; translation rows next to the English item; UI text keys |
| AI tutor | A new `tutor` service reading approved content through the same publish API (rights filter already applied) |
| Video explanations | A `media` field in the Concept chunk and Question contracts, served through the storage abstraction |
| Proctored tests | The assessment service already records integrity events (R-21); camera monitoring is another event source |
| Readiness score for colleges | Computed from the success-measure APIs (R-29), exposed on the coordinator dashboard |
| More recruiters | New rows in company patterns (A-12) |
| More tracks and topics | New rows in the roadmap (A-09/A-10), checked for loops automatically |
| CCC portal connection | An import/sync adapter in `auth-service` plus webhooks from analytics; does not touch the learning engine |
| Payments and public sign-up | Stay behind flags; the "on my own" flow and plans screens are already built and hidden |
| New roles | Add a row to the role and permission matrix; menus are built from permissions |

### How the parts stay replaceable
- The student app talks only to `/v1` (a thin layer). We can replace or extend that app without changing services.
- The staff console is modules registered in one place. A new role is a new module folder.
- The gateway only routes and authorises. Business rules live in services.

---

## 9. Acceptance (from the spec, section 25): release 1 is done when
1. A new student takes the baseline and gets a placement report and a roadmap with tested-out topics marked.
2. A locked topic opens only after prerequisites reach Practised, and a trainer can open it early with a reason.
3. A student masters a topic, gets spaced reviews on the right days, and failing a review moves the topic back a level.
4. A batch with tighter TCS targets shows them in practice, and a student moves from Steady to Test pace automatically.
5. A wrong option shows the named mistake, and repeating it three times assigns the remedial lesson.
6. After 30 attempts a question's difficulty updates, and a question with a wrong key is flagged.
7. An AI-drafted question with a wrong answer is caught before it reaches a reviewer.
8. 60 students join a live session by QR, answer a peer-instruction question twice, and the report assigns follow-up practice.
9. A trainer opens the PDF guide for Percentages and an update to its worked example reaches the student app.
10. A source marked Reference only cannot have an item approved for students.
11. The coordinator sees learning gain from baseline to final test for a pilot batch and exports it to Excel.
