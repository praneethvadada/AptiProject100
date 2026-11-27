# assessment-service contract: the baseline test (R-06; BT-01, BT-02, BT-04; spec 8) and staff tests (R-17; AS-01, AS-02)

## The test
55 questions in 58 minutes (`src/lib/blueprint.js`), taken once, in two timed parts:

| Section | Questions | Minutes | Part 1 | Part 2 |
|---|---|---|---|---|
| Foundations | 15 | 12 | 8 | 7 |
| Quantitative aptitude | 15 | 18 | 8 | 7 |
| Logical and non-verbal | 10 | 12 | 5 | 5 |
| Verbal ability | 10 | 8 | 5 | 5 |
| Data interpretation (one data set) | 5 | 8 | - | 5 |

Part 1 is 26 questions in 26 minutes, part 2 is 29 in 32. Part 2 starts when the student presses the button; its questions are chosen then: **hard** ones in a section where part 1 was at least 70% right, **medium** elsewhere (BT-02).
Each part asks one question from each listed roadmap topic; if a topic has none, another question of the same section and level. Authored assessment-pool questions are used before samples.

## Clock and saving
- The server sets each part's deadline. Replies carry `serverNow`; the phone counts down from that, not from its own clock.
- `PUT /baseline/answers` saves changes `{ questionId, optionKey | null, flagged, seconds, at }`; the newest `at` wins. With no changes it is the heartbeat (every 15 s).
- A part ends by itself when its time is over (checked on every call, and every `SWEEP_SECONDS` = 30 for students who left).
- **Connection lost:** answers wait on the phone. After the deadline they are accepted for 10 minutes if they were made in time and the next part has not started; a finished test is scored again. Otherwise `rejected: time_up`.
- **Two devices:** only the active device may write (`409 OTHER_DEVICE`); "Continue on this phone" (`/baseline/take`) moves it. A device silent for 60 s is replaced without asking.

## Calls (gateway `/v1`, signed-in learner)
| Call | What |
|---|---|
| `GET /v1/baseline` | `state` (not_ready, not_started, in_progress, between_parts, finished), the plan, deadline, score |
| `POST /v1/baseline/start` `{ deviceId }` | Starts part 1 (repeating it changes nothing) |
| `GET /v1/baseline/attempt?deviceId=` | The open part: questions (no answers, levels or topics inside), saved answers, `otherDevice` |
| `PUT /v1/baseline/answers` `{ deviceId, stage, changes }` | Saves; replies `saved`, `rejected`, `serverNow`, `partClosed` |
| `POST /v1/baseline/take` | Moves the test to this device |
| `POST /v1/baseline/parts/:stage/submit`, `.../start` | Submit a part; start part 2 |
| `GET /v1/baseline/result` | Score, minutes, timed-out parts and per section: right, answered, right within target time, typical seconds against target, `slow` |

Targets are the student's seconds per question for each topic (content settings); drills without one use the section average (Foundations 48 s).
Per-question detail (`items`: topic, section, level, right, seconds, target) is stored with the result and never sent to the student; placement reads it from `GET /internal/baseline/:userId` (R-07, see analyticsprogress-service). Topics are marked Mastered only when the student builds the plan.

## Publishing (studio)
`PUT / DELETE /internal/questions/:itemId` (internal). Approving an **assessment-pool** question sends it here (and keeps it switched off in practice); moving it back to the practice pool switches it off here. The section comes from the topic's roadmap code.

## Screens (`frontend/apps/web`)
`/baseline` (what it is, start or continue) -> `/baseline/test` (exam frame without menus: timer, one question, flag, section palette, review and submit, banners for lost connection, refresh, another device, wrong phone clock) -> `/baseline/result`. Home shows a call to take or finish it. Follows wireframes L12 and L12-S1..S5; L13 (placement) is described in the analyticsprogress-service contract.

## Staff tests (R-17; AS-01, AS-02; BT-05, BT-06; spec 8.3, 17)
Trainers and administrators make tests (screens: see Building and scheduling); taking them is described in the next section.

A test goes `draft` -> `published` -> `archived`. A draft can be changed (its maker or an administrator); other trainers see it only once published. **Publishing compiles the test into slots** (section, topic, difficulty): every student's paper fills the same slots, so papers are of equal difficulty. Topics are spread as evenly as the questions allow.

| Type | Starting shape (all editable while a draft) |
|---|---|
| `topic` (BT-07) | 10 questions of one topic; time from the topic's target (a minute a question for drills) |
| `check` (BT-05), week 4, 7 or 10 | 30 questions in 35 minutes from topics the roadmap teaches by that week, shared by area |
| `full_mock` | The baseline's five areas, counts and section times |
| `company_mock` | The administrator's company pattern: sections, counts and seconds per question; `version: full` is 3 times the counts |
| `final` (BT-06) | No sections of its own: **a parallel form of each student's baseline** (below) |

`timing` is `total` or `sections` (then the total is the sum); `negative` is the share of a mark lost for a wrong answer (0 to 1, default 0; applied when marking, R-18).

**A student's paper** is made once and never changes: questions not seen before come first, authored before samples; order is shuffled within each section (options are not shuffled); questions sharing a passage or table stay together. If a topic has run out since publishing, another topic of that section at the same level stands in.

**Final test:** the same two parts and times as the student's baseline, and for every baseline question another one of the same topic and level (failing the topic, the same area and level). Never a baseline question. Needs a finished baseline.

| Call (gateway `/api/assessment`, trainer or admin) | What |
|---|---|
| `GET /tests/options` | Types, check weeks, assumed figures, company patterns, assessment questions per topic and level |
| `GET /tests?type=&status=`, `GET /tests/:id` | List; one test with its `plan` (questions per section, topic, level), `ready` and `gaps` |
| `POST /tests` `{ type, topicSlug? \| week? \| company?, version?, questions?, title?, timing?, minutes?, negative?, sections? }` | New draft. A section: `{ name, questions, minutes?, topics? \| trackCodes?, levels?: { 1, 2, 3 } }` |
| `PUT /tests/:id`, `DELETE /tests/:id` | Change or delete a draft |
| `POST /tests/:id/publish`, `.../archive` | `409 NOT_ENOUGH_QUESTIONS` with `errors: [gaps]` |
| `GET /tests/:id/preview` | A sample paper **with answers**; nothing is kept and no student's data is used |
| `POST /tests/:id/forms` `{ userIds }` (admin only) | Prepares students' papers; per student `ready` or `BASELINE_NOT_FINISHED` / `NOT_ENOUGH_QUESTIONS` |

Errors: `422 TEST_INVALID` (with fields), `404 TEST_NOT_FOUND`, `403 NOT_YOUR_TEST`, `409 NOT_DRAFT / NOT_PUBLISHED`, `503 CONTENT_UNAVAILABLE`.

**To confirm with CCC:** the topic test and check sizes and times; the full mock's shape; 3 times for full company mocks (spec 17 gives classroom counts only); trainers reading assessment questions and answers in previews. Spec 11 says questions with only an estimated difficulty should not be in assessments: with none measured yet (R-30), the author's level is used.
**Not built:** exposure limits (R-31); a trainer screen (R-20); updating placement after a check, learning gain (R-19).

## Taking a staff test (R-18; AS-04, AS-05; wireframes L14, L15, L15-S1..S5)
**Opening a test.** A published test is seen by students only while it has an opening (topic tests are always open, BT-07). `POST /tests/:id/openings` `{ batchId?, opensAt?, closesAt? }`: no batch = every student (administrator only); a trainer may open to their own batches (`403 NOT_YOUR_BATCH`). `GET .../openings`; `DELETE .../openings/:openingId` stops new starts, and a running attempt carries on.

**Attempts** are set by the schedule (below); one unless it says more. The server keeps the clock.
- `timing: sections`: one part per section, in order, no going back. The next starts when the student's phone asks, at the latest 60 s after the last one ended.
- `timing: total`: one part; all sections open together.
- A part ends after its time or when the window closes, whichever is first; the screen says when starting late.
- Answers save one at a time; a part ends by itself (checked on every call and every 30 s).
- **What counts:** an answer given before the end. Arriving late it counts if it was on its way (15 s), or if the phone had not been heard from since before the end and sends it within 10 minutes; otherwise `rejected: time_up`.
- One device at a time, as in the baseline.

**Marks** (`src/lib/exam.js`): +1 right, −`negative` wrong, 0 empty; the percentage is never below 0.

| Call (gateway `/v1`, signed-in learner) | What |
|---|---|
| `GET /v1/tests` | Open, coming, running, missed and finished tests, and the baseline score |
| `GET /v1/tests/:id` | Sections, time, mark rule, window, time there is if started now, `needsBaseline` |
| `POST /v1/tests/:id/start` `{ deviceId }` | Starts or carries on. `409 not_open_yet / window_closed / baseline_not_finished / not_enough_questions` |
| `GET /v1/tests/:id/attempt?deviceId=`, `PUT .../answers`, `POST .../take`, `POST .../parts/:stage/submit` | As the baseline |
| `GET /v1/tests/:id/result` | Marks and analysis (below); no questions or answers |

Screens: `/tests` (new tab) → `/tests/[id]` → `/tests/[id]/take` (the baseline's `TestRunner`) → `/tests/[id]/result`. The exam page and what it holds are kept on the phone, so **a refresh with no connection still opens a running test** (this now covers the baseline too). The back button asks before leaving.

**Not built:** a topic test or progress check changing the roadmap (BT-05, BT-07: not assigned to a task yet).
**Choices to confirm with CCC:** the 60-second and 10-minute allowances; the phone's report of when an offline answer was given is trusted; marks shown as soon as the student finishes, while others may still be writing.

## Results, analysis and solutions (R-19; AS-06; wireframes L16, L17)
**Result** (`GET /v1/tests/:id/result`): score and marks; `accuracyPercent` (right out of answered), `medianSeconds` against `targetSeconds` (the student's own topic target, else the section average), `withinTarget` (right and in time), `slow`; the same per section; `topics` weakest first; `workOn` (up to 3: topics under 60% right, then slow ones); `solutions { open, opensAt, reason }`. Worked out when read, so it uses today's targets.

**Solutions** (`GET /v1/tests/:id/solutions`, own finished attempt): every question of the student's paper with options, right answer, own answer, worked solution, time and target. `409 solutions_not_open` until the test is over for everyone:

| `reason` | When |
|---|---|
| `window` | Opens 10 minutes after the last window closes (answers held on phones may still arrive until then) |
| `still_writing` | Someone's attempt is unfinished |
| `no_closing_time` | A live opening has no end |
| `topic_test` | Never: topic tests can be taken at any time |

Withdrawing every opening counts as closed; opening the test again shuts the solutions. The baseline shows no solutions.

**Learning gain** (spec 20): `GET /internal/scores/:userId` gives analytics the baseline, the latest final and every test score. On `/v1/dashboard`: `learningGain { baseline, final, change, share }`, with `share = (final − baseline) / (100 − baseline)`; both are right answers out of all, with no negative marking. `tests.scores` lists every finished test, newest first, then the baseline.

Screens: `/tests/[id]/result`, `/tests/[id]/solutions` (all or missed), `/progress` (learning gain, test scores). The link to the solutions and the two filters load a whole page: switching inside the app sometimes did nothing after a first visit in headless Chrome with the offline worker on (cause not found).
**To confirm with CCC:** the 60% figure; no solutions for topic tests or the baseline; scores shown while others may still be writing.

## Building and scheduling (R-20; AS-01, AS-03)
Console **Tests** (`web/src/modules/trainer/tests/`), for trainers and administrators: list; new test (kind, topic / week / company and length, name, wrong-answer mark); a draft's settings (name, marks, one timer or timed sections, questions, minutes and difficulty per section) with what is missing, a sample paper with answers, publish, delete; a published test's **Schedule** and archive. A section's topics are shown, not edited, on screen (the API takes them).

**Schedule:** batch (administrators also "Every student"), start, end, **attempts 1 to 5** (`POST /tests/:id/openings` `{ ..., attempts }`; the screen requires an end). A trainer sees and withdraws only what concerns their own batches. A schedule is not edited: withdraw it and add another.

**Attempts:** `attempts` is the total a student may make while that window is open (the largest among open windows). Each attempt has its own paper and result; a further one is started only when asked (`POST /v1/tests/:id/start` `{ deviceId, newAttempt: true }`, `409 no_attempts_left`). Answers carry `attemptId`, so ones held for an earlier attempt are refused. The list and Progress show the **latest** attempt's score; `?attempt=n` on result and solutions opens an earlier one. The final test allows one attempt only.
**To confirm with CCC:** showing the latest score rather than the best; at most 5 attempts.

## Batch results (R-21; AS-07, AS-08)
Console **Batch results** (`web/src/modules/trainer/results/`): a batch, then a test, then three views (**Students**, **Topics**, **Questions**) and **Download Excel**. A published test's schedule links straight to its results. A trainer sees only their own batches (`403 NOT_YOUR_BATCH`); an administrator sees any batch, or `all` ("Every student": only those who have started the test).

| Call (`/api/assessment`, trainer or admin) | What |
|---|---|
| `GET /batch-results/:batchId` | The tests the group has been given or has taken: `taken`, `writing`, `lastFinishedAt` |
| `GET /batch-results/:batchId/tests/:testId` | `summary`, `students` (ranked), `topics` (weakest first), `questions` (least often right first) |
| `GET .../export` | The same as an Excel file: sheets Students, Topics (percent right), Questions |

Rules (`src/lib/batch.js`, `src/results.js`):
- Each student's **latest finished** attempt is counted. Names and roll numbers come from auth (`/internal/batches/:id/students`, `POST /internal/students`).
- Rank is by marks; equal marks share a rank (1, 2, 2, 4). Writing and not-taken students have none and are listed last.
- Topics: right answers of all asked. On screen: green from 70%, amber from 40%, red below, with the figure in every cell.
- A question is marked for a look only once 5 students were asked it: under 30% right, or a wrong option chosen more than the right one.

**Leaving the screen (AS-08).** In staff tests (not the baseline) the app records the page being hidden (with the seconds away) and full screen being left; a reload is not counted. Starting a test asks for full screen where the browser has it, with a "Use full screen" button after leaving it. The student is told before starting, on returning and on the result (`focus`). Records travel with answer saves (`events: [{ id, kind: left|fullscreen_exit, at, seconds }]`), wait on the phone without a connection, are stored once each in `attempt_events` (at most 500 an attempt) and **change no marks**. They are the phone's own report, so they are a signal and not proof: a second device is not detected, and a modified browser can leave them out.
**To confirm with CCC:** the latest attempt rather than the best; the 70/40 colour bands; the 5-student and 30% marking figures.

## Questions: SAMPLES only
165 sample questions in two sets (`src/seed/baseline-questions.js`, `parallel-questions.js`; numeric answers recomputed by the unit tests): enough for the baseline, a parallel final test, the classroom company mocks, a full mock and the checks, but **only one or two per topic and level**, so students will largely share questions, and most topic tests are short of questions. They must be replaced by authored assessment-pool questions before real use. Figure reasoning is written with text symbols (questions cannot carry images yet, A-16). The studio cannot yet author a shared passage or data table as a set.

## Choices the specification does not make (to confirm with CCC)
Two parts timed separately (26 + 32 minutes) with a pause allowed between; "did well" = 70% in a section, decided per section rather than per topic cluster; 10 minutes for late answers (the phone's report of when an answer was made is trusted); one attempt only (no retake, no administrator reset yet); no negative marking.

## Not built here
Views of the baseline's results for trainers and administrators; programme-level reports (R-28).

## Tests
`npm run test:unit` (blueprint, samples, choosing, saving, scoring; test design, equal papers and 200 parallel final forms) and `npm run test:e2e` (the baseline through the gateway: resume, two devices, lost connection, time running out, unattended auto-submit, result; then staff tests: who may, every type, shortages, equal papers and the final beside a real baseline; then taking them: openings, sections, lost connection, late answers, closing windows and marks; then results, when solutions open, and learning gain; then scheduling and repeat attempts; then batch results: who may, ranks, heat map, question figures, the Excel file and screen records; stack must be running; cleans up).
