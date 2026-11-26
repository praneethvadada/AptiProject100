# assessment-service contract: the baseline test (R-06; BT-01, BT-02, BT-04; spec 8)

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

## Questions: SAMPLES only
79 sample questions (`src/seed/baseline-questions.js`; numeric answers recomputed by the unit test), enough for exactly one form: most students will see the same questions. They must be replaced by authored assessment-pool questions before real use. Figure reasoning is written with text symbols (questions cannot carry images yet, A-16). The studio cannot yet author a shared passage or data table as a set.

## Choices the specification does not make (to confirm with CCC)
Two parts timed separately (26 + 32 minutes) with a pause allowed between; "did well" = 70% in a section, decided per section rather than per topic cluster; 10 minutes for late answers (the phone's report of when an answer was made is trusted); one attempt only (no retake, no administrator reset yet); no negative marking.

## Not built here
Progress checks and final test (BT-05, BT-06), topic test-out (BT-07), trainer or admin views of results.

## Tests
`npm run test:unit` (blueprint, samples, choosing, saving, scoring) and `npm run test:e2e` (the whole test through the gateway: resume, two devices, lost connection, time running out, unattended auto-submit, result; stack must be running; cleans up).
