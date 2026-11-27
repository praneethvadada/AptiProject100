# Roles, pages and plan (from the CCC Functional Specification)

> **Old document:** an early plan, kept as background. For the current state see `docs/STATUS.md` and `docs/contracts/`.

Status key: **Built** = exists today (sample level) · **Partly** = exists but differs from the spec · **New** = not built.
IDs in brackets are the spec's requirement IDs (Must / Should / Could).

## 1. The six roles

| Role | Who | Signs in with | Sees |
|---|---|---|---|
| **Student** | Learner in a college batch | Mobile one-time code, or college email code (AC-02) | Only their own data |
| **Trainer** | Teaches a batch | Email + password | Only the batches assigned to them (AC-03) |
| **Content author** | Writes content, drafts questions | Email + password | Content studio; cannot approve own work |
| **Content reviewer** | Approves content written by others | Email + password | Review queue; cannot approve own work |
| **Programme coordinator** | Follows progress across batches/colleges | Email + password | Reports and exports, read-only |
| **Administrator** | Runs the system | Email + password | Everything in set-up; created only by seed |

Rules for all roles (AC-01, BR-01): each role sees only what its job needs; staff accounts are created by the admin (single or Excel); first sign-in forces a new password; every change to a content item is logged with who and when; the CCC logo sits top-right on every screen with a light watermark on reading and classroom screens and a footer line with copyright.

### What changes in what we built
- **One student role.** Today there are two: `learner` (mobile code) and `student` (college + roll number + password). Merge into `student`, sign in by mobile code or college email. The roll-number list stays as the admin's master data and the join code stays as the way to attach a student to a batch.
- **Public "on my own" sign-up is out of release 1** (spec 6.2). Keep the code, hide it behind a switch.
- **Add Batch.** Spec groups students by *college and batch*; trainers see only their batches. We have College → Branch → Student and join codes. A batch is the teaching group (programme length 6/8/12/16 weeks, hours per week, target-time overrides, trainers, join code). Branch stays as a student attribute.
- **One staff console** (the React app on :13001) with a role-based menu, restyled with the nebriqo tokens. Students keep the Next.js app on :13000.
- Only the admin role works today; the four other staff roles land on a "console coming" page.

---

## 2. Student (app on :13000)

| # | Page | What the student does | Spec | Status |
|---|---|---|---|---|
| S1 | Sign in | Mobile code or college email code; returning students go straight home | AC-02 | Built (mobile/email code); college-email rule New |
| S2 | Join batch | Enter join code + registration number; batch named in full before joining | AC-02/03 | Built |
| S3 | About you | Name, date of birth; goal and pace come from the batch | — | Built |
| S4 | **Baseline test** | 55 questions, 58 min, two stages, timer + palette, answers saved continuously, auto-submit | BT-01/02/04 | New |
| S5 | **Placement report** | Per topic cluster: test out / quick review / full learning; tested-out topics marked Mastered; speed vs target | BT-03, FD-04 | New |
| S6 | **Home / daily plan** | Warm-up (5–10 min), new learning (20–30), mixed review (10–15), sized to batch hours; streak | LP-06, PC-07 | Partly (plan + streak exist, no warm-up/review) |
| S7 | **Roadmap map** | 78 topics coloured by mastery level, locked topics show what to open them; week view | LP-10, LP-02 | Partly (21 sample topics) |
| S8 | **Topic page** | Short concept chunks with a recall question every 2–3 chunks, formula card (recall before showing), solved examples in 3 stages, why-prompts, diagrams, quick check of 3–5 questions, bookmarks and notes | LN-01..08 | Partly (lessons exist for 3 topics, no formula recall / staged examples) |
| S9 | **Practice** | Three levels, pace-stage timer, hint, sure / not-sure tap, instant feedback naming the mistake, worked solution + shortcut | PC-01..05, MC-03 | Partly (one level, no hints) |
| S10 | **Mistake book** | Wrong questions return on a spaced schedule; remedial lesson + contrast set after the same mistake 3× in 14 days; clears after 3 correct in a row | PC-06, MC-04 | New |
| S11 | **Spaced review** | Mastered topics come back after 1, 3, 7, 14, 30 days; failing drops the topic a level | LP-08 | New |
| S12 | **Speed drills** | 60-second sprints, calculation drills, recognition drills, shortcut drills | SP-05 | New |
| S13 | **Tests and results** | Topic tests (test out of a topic), checks in weeks 4/7/10, mocks, final test; results with score, accuracy, speed, section and topic analysis; solutions open after the window | AS-04..06, BT-05..07 | New |
| S14 | **Live session join** | Join by QR / 6-digit code on a phone; vote; second vote in peer instruction; confidence tap | LC-01..03, 05 | New |
| S15 | **Progress** | Roadmap progress, mastery, speed vs target, common mistakes, test scores | RP-01 | New |
| S16 | Profile | Read-only details; only the admin edits | — | Built |
| S17 | Report a problem with a question | Sends the item back to review | RA-04 | New |

Student rules: topic opens when all prerequisites are **Practised** (admin can raise to Mastered); trainer can open early with a reason (LP-03); pace stages Learning → Steady → Test pace → Exam ready, moving up automatically at ≥80% over 20 questions (SP-03/04); no downloads or bulk copying (content protection); light mode for low bandwidth.

---

## 3. Trainer (staff console)

| # | Page | Features | Spec | Status |
|---|---|---|---|---|
| T1 | Sign in + forced password change | Email + password | AC-01 | Built (login); role landing New |
| T2 | **Batch home** | My batches; progress vs plan; students behind by more than a week (alert); topic heat map; common mistakes; latest results | RP-02, LP-11 | New |
| T3 | **Batch roster** | Students of my batches only, with status and last activity | AC-03 | New |
| T4 | **Topic unlocks** | Open a topic early for a student or the whole batch, with a recorded reason | LP-03 | New |
| T5 | **Trainer guides** | One PDF guide per topic (goals, 90-minute session plan, warm-up, teaching notes, worked examples, mistakes, shortcuts, class question set, speed drill, exit check, after-class); handbook, session plans (6/8/12/16 weeks), assessment calendar; rate and comment on each guide | TC-01..05, 14.1 | New |
| T6 | **Live session console** | Start from a guide or question set; QR + 6-digit code; push a question; live response count; hide result until reveal; peer-instruction two-vote mode; reveal chart, correct answer and the mistake behind the most-chosen wrong option; send the concept chunk to phones; polls, word cloud, leaderboard (anonymous option); up to 150 students | LC-01..09 | New (service is a stub) |
| T7 | **Projector view** | Large type, timer, reveal, team scores, keyboard / clicker control for phone-free classes | LC-10 | New |
| T8 | **Session reports** | Accuracy per question and per student; assigns follow-up practice for low-accuracy topics | LC-09 | New |
| T9 | **Test builder + scheduling** | Topic tests, checks, full and company-style mocks: question count, timing, section timing, negative marking, blueprint, start/end time, attempts, shuffled equal-difficulty sets | AS-01..03 | New |
| T10 | **Batch results** | Ranks, topic heat map, per-question analysis, Excel export, full-screen exits and tab switches | AS-07/08 | New |
| T11 | Move pace stage | Move a student up or down | SP-04 | New |

---

## 4. Content author (staff console)

| # | Page | Features | Spec | Status |
|---|---|---|---|---|
| A1 | **Source library** | Upload text PDF / Word / Excel (≤200 MB) with progress; record title, author, publisher, edition, **rights status** (Owned / Licensed with end date / Reference only), licence reference | EX-01/02 | New |
| A2 | **Processing report** | Per source: items found, question–answer links, flagged items | EX-09 | New |
| A3 | **Item editor** | Edit concept notes, formula cards, solved examples, questions (text, 4–5 options each with a misconception code or "careless slip", answer, solution, hint, shortcut, target time, campus relevance, exam tag, pool practice/assessment); maths notation; images | 18, EX-05/07/08 | New |
| A4 | **Template builder** | Question templates with parameters, value ranges, answer formula and wrong-option rules (the program computes answers) | AI-01 | New |
| A5 | **AI drafting** | Draft questions with automatic check results shown (second solve, code check, option check) | AI-02..07 | New |
| A6 | **Misconception library** | Code, topic, description, example, remedial lesson, contrast questions | MC-01 | New |
| A7 | **Excel import** | Section, topic, difficulty, question, option_a..e, answer, misconception_a..e, solution, hint, shortcut, data_set_id, exam_tag; DataSets sheet; rows with problems reported and skipped | EX-10 | New |
| A8 | My items and statuses | Draft, in review, sent back, approved; cannot approve own items | RA-02 | New |
| A9 | Profile | — | — | Built |

## 5. Content reviewer (staff console)

| # | Page | Features | Spec | Status |
|---|---|---|---|---|
| R1 | **Review queue** | Each item beside its source page, flagged items first, the checks it passed; edit, approve, send back or reject; **cannot approve own items**; unapproved and Reference-only items never reach students | RA-01..03 | New |
| R2 | **Question statistics and flags** | Attempts, % correct, median time, share choosing each option; flags for discrimination <0.15, wrong option chosen by <5%, strong students preferring a wrong option, time far from target; pulled-back AI items | IQ-01..04, AI-06 | New |
| R3 | Misconception library (edit/approve) | As A6 | MC-01/02/05 | New |
| R4 | Profile | — | — | Built |

---

## 6. Programme coordinator (staff console)

| # | Page | Features | Spec | Status |
|---|---|---|---|---|
| C1 | **Success-measure dashboard** | Learning gain (final − baseline) / (100 − baseline), mastery progress vs plan by week, retention (day 7 / 21), speed, readiness per company at phase 4, engagement, live-class participation, misconception reduction, placement outcome, content quality | RP-04, 20 | New |
| C2 | **Batch and college comparison** | Compare across batches and colleges | RP-03 | New |
| C3 | **Exports** | Any report to Excel | RP-05 | New |
| C4 | Profile | — | — | Built |

---

## 7. Administrator (staff console)

| # | Page | Features | Spec | Status |
|---|---|---|---|---|
| D1 | Overview | Counts, getting-started checklist | — | Built |
| D2 | **Colleges and batches** | Colleges; **batches** with programme length, hours per week, assigned trainers, join code | AC-03, LP-05 | Partly (colleges/branches exist; batches New) |
| D3 | Students | Master list per batch: single add, **Excel bulk upload**, edit, delete | AC-02 | Built (CSV); Excel New |
| D4 | Join codes | Create/pause/delete, tied to college + batch, registration check | — | Built |
| D5 | **People (staff)** | Create each of the five staff roles, bulk from Excel, disable, reset password | AC-01 | Built |
| D6 | **Roadmap editor** | The 78 topics as editable data: prerequisites, week, target seconds, track; the app checks for loops and topics scheduled before their prerequisites | LP-01 | New |
| D7 | **Mastery settings** | Thresholds for Practised / Mastered / Retained, unlock level, review gaps | LP-07 | New (values currently my placeholders) |
| D8 | **Speed settings** | Target time at four levels (app, company, batch, student; most specific wins); pace multipliers; auto-advance rule | SP-01..03 | New |
| D9 | **Company patterns** | TCS, Infosys, Wipro, Accenture, Cognizant, Capgemini: sections, questions, seconds per question; edit each season | CP-01, 17 | New |
| D10 | Enquiries | Messages from the public form | — | Built (may be dropped) |
| D11 | Audit log | Who changed which content item and when | 21 | New |
| D12 | Profile | — | — | Built |

---

## 8. Which service owns what

| Service | Gets |
|---|---|
| auth | Users, roles, colleges, batches, trainer-to-batch assignment, student master list, sign-in, join codes |
| content | Roadmap (78 topics, prerequisites, weeks), concept chunks, formula cards, solved examples, trainer guides |
| author-editing | Sources and rights, extraction, item editor, templates, AI drafting + checks, Excel import, review workflow, audit trail |
| quizpractice | Practice question pool, misconception library, practice sessions, mistake book, drills |
| assessment | Tests, blueprints, mocks, company patterns, exam delivery, results |
| live-classroom | Sessions, join codes, votes, peer instruction, reports |
| analyticsprogress | Mastery, spaced review, pace stages, plans, success measures, reports, exports |

## 9. Plan (each step ships on its own)

0. **Roles and logins** (first, because everything hangs on it): one `student` role; batches; trainer-to-batch scoping; role-based staff menu with empty-state pages per role; college-email sign-in rule; Excel upload; audit log; CCC logo and footer on every screen.
1. **Admin set-up:** roadmap editor seeded with the 78 topics from the spec (tables 7.4), mastery and speed settings, company patterns.
2. **Content studio:** misconception library, item editor, review queue with separation of duties, Excel import, source library with rights status. (AI drafting and PDF extraction later in this step.)
3. **Student learning to the spec:** baseline + placement, roadmap map, topic page, practice with misconception feedback, spec mastery rules and pace stages, mistake book, spaced review, daily plan, drills.
4. **Assessments:** test builder, mocks in company patterns, exam screen, results.
5. **Trainer and live classroom:** batch home, topic unlocks, guides, live console + projector view, session reports.
6. **Coordinator dashboards and exports.**
7. **Quality and scale:** question statistics and flags, AI checks, 2,000 students in one test and 150 per live session, pages under 2 s on 4G, daily backups with 30-day restore, privacy (DPDP Act 2023), data retention.

## 10. Decisions needed before step 0

1. **Student sign-in:** mobile code only, or also "college email" (a code to the student's college address, or a password)?
2. **Batch vs branch:** confirm a batch is a separate group under a college (a college can have several batches; a batch can mix branches).
3. **Trainer access:** a trainer sees only batches the admin assigns. OK?
4. **Staff sign-in:** email + password is enough for now (no SMS/code for staff)?
5. **Public "on my own" sign-up:** hide for release 1 (spec says no public sign-up)?
6. **Where staff work:** one console app (:13001) for all five staff roles, restyled with the nebriqo look. OK?
7. **Which step first** after step 0? My suggestion is 1 → 3 so students get the real roadmap early, then 2 so content can be authored.
8. The spec's own open points (section 23): which books and rights status; size of current CCC question banks; author/reviewer availability; programme lengths and hours; largest assessment and live session; extra recruiters; reuse of the NxtAgent.ai assessment engine; connection to the CCC portal; which colleges/batches are in the pilot.
