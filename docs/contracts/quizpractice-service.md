# quizpractice-service contract: practice, mistake book and review sessions (R-11..R-13; PC-01..06, MC-03/04, LP-08/09)

## How a session works
1. `POST /practice/sessions` `{ topicSlug, level?: 1|2|3, count? (default 10) }`. Refused with `423 TOPIC_LOCKED` if the topic is locked for the student (asks analytics), `409 NO_QUESTIONS` if the topic has none (or none at that level), `404 TOPIC_NOT_FOUND`.
   The time limit comes from the student's pace stage (asked from analytics; Steady if it cannot be reached).
2. `GET /practice/sessions/:id`: questions (stem, options, level, hint, no answers inside) plus what is answered so far, so a closed page resumes.
3. `POST /practice/sessions/:id/answer` `{ questionId, optionKey, sure, seconds }`: replies `{ correct, correctKey, mistake { title, why } | null, solution, shortcut, overTime }`. One answer per question (`409 ALREADY_ANSWERED`). On the Learning stage nothing is ever over time.
4. `POST /practice/sessions/:id/complete`: records progress in analytics (mastery, pace, unlocks) and returns the results with `progress`. **The session is only marked finished once progress is recorded**: if analytics is unavailable it answers `503 PROGRESS_UNAVAILABLE` and the student can finish again; recording is safe to repeat.
5. `GET /practice/sessions/:id/results`.

`GET /practice/summary` and `GET /internal/practice/summary`: questions per topic `{ topicSlug, questionCount, easy, medium, hard }`.

`GET /internal/practice/bank?topic=` and `POST /internal/practice/bank` `{ ids }` (live-classroom only): active questions with options and correct key, for a live class.

## The student app (`/v1`, gateway)
| Call | What |
|---|---|
| `GET /v1/practice/topics/:id` | What to show before practising: level, lock (with what it needs), what Practised needs, answers and recent accuracy, pace (`limitSeconds` null on Learning), question counts by level |
| `POST /v1/practice/sessions` `{ topicId, level?, count? (1-10) }` | Starts a session (a short one is the lesson's quick check) |
| `GET /v1/practice/sessions/:id` | Session with the topic named |
| `POST /v1/practice/sessions/:id/answers` | Answers one question |
| `POST /v1/practice/sessions/:id/finish`, `GET .../results` | Finishes; results with the topic named |

Errors use the app's shape `{ error, message }` with codes `topic_locked`, `no_questions`, `already_answered`, `session_completed`, `session_not_found`, `nothing_answered`, `not_finished`, `progress_unavailable`, `topic_not_found`.
`GET /v1/roadmap` topics also carry `questionCount`.

## Screens (`frontend/apps/web`)
`/practice/[topicId]` (start: level, what is needed, pace, choose Easy/Medium/Hard or a mix) → `/practice/session/[id]` (one question at a time, hint, "I'm sure / Not sure", right and wrong marked, the mistake named, worked solution and shortcut, timer for the pace stage) → `/practice/results/[id]` (score, accuracy, speed, level and pace changes, topics that opened, sure-but-wrong). Entry points: the roadmap's topic panel and the end of a lesson.

## Review: session kinds, mistake book, remedial lessons (R-12, R-13)
`POST /practice/sessions` takes `kind` (default `topic`):

| kind | Questions | Timer |
|---|---|---|
| `topic` | As above | The student's pace for the topic |
| `review` | Up to 3 due topics (oldest first), 5 questions each, plus up to 5 mixed questions once 3 topics of a track are mastered (LP-09) | Each question at its topic's pace |
| `mistakes` | Up to 10 mistake-book questions that are due (a newer approved version is used; withdrawn ones are skipped) | None |
| `warmup` | 7 to 14 questions from open foundation skills, mostly the weak ones, not-answered-today first (daily plan, R-08) | Each question at its topic's pace |
| `contrast` + `remedialId` | Up to 5 questions where that mistake is possible, from topics already practised, not-recently-answered first | None |

`409 NOTHING_DUE` (review, mistakes), `404 REMEDIAL_NOT_FOUND`. Each question in a session carries `topicSlug` and `limitSeconds`. Finishing records progress **topic by topic** (`topics[]` in the result; `progress` only for a topic session). Mistake and contrast sessions never count as a topic's spaced review.

**Mistake book (PC-06).** A wrong answer puts the question in, due after the first gap (`review.gapsDays`). A right answer on or after the due day moves it to the next gap; passing the last gap removes it; a right answer before it is due changes nothing; a wrong answer starts it again.

**Remedial lesson (MC-04).** The same mistake `mistakes.repeatCount` (3) times within `mistakes.windowDays` (14) opens a lesson; one per mistake. `mistakes.clearStreak` (3) right answers in a row on questions where the mistake is possible clear it; any wrong answer there restarts the count; after clearing, only newer mistakes count. Answer and finish replies list `remedials: [{ type: opened|cleared, id, code, title }]`.

| Call (gateway `/v1`) | What |
|---|---|
| `GET /v1/review` | `today`, `due` and `upcoming` topics, `mixTopics`, `mistakes { open, due, nextDueOn }`, `remedials` |
| `GET /v1/practice/mistakes` | The mistake book |
| `GET /v1/practice/remedials/:id` | The lesson: the mistake's description, example and written lesson, and up to 3 of the student's own wrong answers |

Screens: `/review`, `/review/mistakes`, `/review/lesson/[id]`; Home shows a reminder when something is due.

**Choices the specification does not make (to confirm with CCC):** the session sizes above; no timer on mistake and contrast sets; a question needs 5 spaced passes to leave the book; a lesson can be cleared without being opened, even in the session that opened it. The sample mistake library has descriptions but no written remedial lessons yet (authors add them in the content studio). Contrast sets reuse ordinary questions; written contrast pairs are A-15.

## Speed drills (R-14, SP-05; spec 9.3; wireframes L11, L11-S1)
| Kind | What | Personal best |
|---|---|---|
| `sprint` | 60 seconds on one skill (10 skills; questions and answers made by code) | most right |
| `calculation` | 20 mixed foundation questions, timed | most right, then least time (only when finished) |
| `shortcut` | 10 questions for one of 8 methods; the method is shown after each answer | as calculation |
| `recognition` | 8 questions shown for 10 seconds; pick the topic and the first step | as calculation |

`GET /v1/drills` (choices and bests), `POST /v1/drills` `{ kind, skill }` (a run **with its answers**, so it plays without waiting on the network), `GET /v1/drills/:id`, `POST /v1/drills/:id/finish` `{ answers: [{ n, value | topic + step, ms }] }` (marked on the server; answers beyond the minute, or beyond the time really passed, do not count; repeating changes nothing). `404 DRILL_NOT_FOUND`, `409 NOTHING_ANSWERED`.
Drills do not change topic mastery. Facts missed in a sprint come first in the next one, and that topic gets up to double weight in the warm-up for two days.
Because the answers travel with the questions, a determined student could cheat on their own personal best; nothing else depends on it (do not add leaderboards without changing this).
**Recognition questions are SAMPLES** (18, `src/seed/recognition.js`); the content studio cannot author them yet.

## Report a problem (R-15, RA-04; wireframe L7-S4)
`POST /v1/practice/sessions/:sessionId/questions/:questionId/report` `{ reason: wrong_answer | unclear | missing_figure | other, note? (500) }` → `201 { received: true }`. The question must be in the student's own session (`400 NOT_IN_SESSION`). The report is passed with a copy of the question to author-editing-service, which owns the rules (see its contract); if that fails, `503 report_failed` and the student can try again.
Internal: `PUT /internal/question-state/:id` `{ active }` switches a **sample** question off or on (studio questions are published and unpublished instead).
Reporting is offered on practice questions only, not on lesson items or tests.

## Weak and no connection (R-16; spec 21 "Low bandwidth" and "Reliability"; wireframes L1-S4, L1-S8, L5-S1, L7-S3, S2)
**Answer pack.** `GET /v1/practice/sessions/:id/pack` (`GET /practice/sessions/:id/pack` here): the session plus `key`, per question `{ correctKey, solution, shortcut, mistakes: { <wrong option>: { code, title, why } } }`. Own sessions only. The practice screen loads it with every session, so a connection lost half way changes nothing.
**This puts the answers on the student's device before they answer.** Someone who inspects the app can read them and raise their own practice mastery. Tests never send a key. The server marks every answer itself.

**Late answers.** `POST .../answers` takes `answeredAt` (ISO), believed only between the session's start and now. It dates the answer, the mistake book, and (through `practice-completed`, `answers[].answeredAt`) progress, so streaks and mastery days follow when the work was done. A repeat answers `409 already_answered`; a second finish returns the same result.

**On the phone** (`frontend`: `packages/shared/src/offline.ts` rules, `apps/web/src/lib/outbox.ts`, `public/sw.js`):
- Waiting work (answers, finishes, drill results, lesson places) is kept per student in the browser and sent oldest first: at once, on reconnecting, every 15 seconds, and when the app is reopened. An answer waits 8 seconds for a reply before it is kept. What the server will never accept (finished or gone) is dropped and the student is told.
- **Save today for offline** (Home): starts today's remaining practice sessions, stores their packs, and saves today's lesson. They open at `/offline`, which also appears when another page cannot load. Home and saved lessons open offline.
- Signing out sends waiting work first, asks before losing any, then removes saved pages, practice and the queue. If someone else signs in, the previous student's saved pages and practice are removed; their unsent answers stay until they sign in again.
- **Light mode** (Account: Automatic, Always on, Off; per phone): system fonts, no animation, a plain mission card, and lesson pictures only on request (`GET /v1/content/topics/:id/lesson?light=1`, then `GET .../parts/:order/diagram`). Automatic uses the browser's connection report, which iPhones do not give.
- Lesson pictures are shrunk in the content studio on upload (at most 1200 px and 300 KB, WebP where the browser can).

**Not built:** downloading packs by itself in advance (the student presses Save), offline drills (a drill must start online), offline reports of a problem, compression of `/v1` replies by the web app (leave it to the web server in front when deploying). Not tried on a real phone or mobile network.
**To confirm with CCC:** answers on the device (see above).

## Questions: SAMPLES only
69 sample questions: F1, F2, F3 (15 each, 5 per level, with hints and worked solutions; `src/seed/foundation-questions.js`, every answer recomputed by `test/seed.unit.js`) and the earlier 24 for Fractions (F4), Ratio (Q8) and Percentages (Q9) (no hints or worked solutions). Real questions come from the content studio (A-13..A-19).

## Tests
`npm run test:unit` (sample questions; mistake book and remedial rules) and `npm run test:e2e` (the learning loop, then `e2e/review.e2e.js`: spaced review, mistake book, remedial lesson and mixed practice, `e2e/drills.e2e.js`: the four drills and the speed report, `e2e/reports.e2e.js`: problem reports from practice to the reviewer, and `e2e/offline.e2e.js`: answer packs, late answers and the light lesson; standing in for passing days by moving the throwaway student's due dates; stack must be running; cleans up).
