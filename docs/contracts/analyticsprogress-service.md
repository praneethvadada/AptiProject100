# analyticsprogress-service contract: locks and early open (R-05)

Called through the gateway as `/api/analyticsprogress/<path>` with a bearer token.

## The lock rule (LP-02)
A topic that a student has **not started** is **locked** until every one of its prerequisites has reached the **required level**:
**Practised** by default; the setting `unlock.requiredLevel` (content-service settings, A-11) can raise it to **Mastered** for a strict programme, per batch.
- A topic the student has already started (Learning or better) never locks again, even if a prerequisite later drops back (for example after a failed review).
- A topic passed in the baseline test or a test-out is Mastered and never locked.
- An **early opening** (below) opens just that topic; it does not open the topics after it.
Computed in `src/lib/progress.js` (`computeStates`, `statesFor`, `lockView`); the rules are tested in `test/locks.test.js`.

## Early open (LP-03) by a trainer or administrator
| Call | Who | What |
|---|---|---|
| `POST /openings` | trainer (own batches), admin | `{ topicSlug, scope: "student" \| "batch", scopeId, reason }`. `scopeId` is a student's user id or a batch id. `reason` is required (3 to 300 characters) |
| `GET /openings?batchId=&includeWithdrawn=` | trainer (own batches; `batchId` required), admin (any, or all) | Openings for a batch: its own and those for its students, newest first, with topic name and code |
| `DELETE /openings/:id` `{ reason? }` | trainer (own batches), admin | Withdraws an opening. The record is kept (who withdrew it, when, why) |

Errors: `403 NOT_YOUR_BATCH` (a trainer outside their own batches; checked with a fresh answer from auth-service each time, never a cached one), `404 TOPIC_NOT_FOUND / BATCH_NOT_FOUND / STUDENT_NOT_FOUND`, `409 ALREADY_OPEN` (the topic is not locked for that student), `409 ALREADY_OPENED_EARLY`, `409 ALREADY_WITHDRAWN`, `400` (no reason, or a reason that is too short). If auth-service cannot be reached the call fails with `503`: it never grants access on a guess.
An opening for a student is tied to the student's batch at the time, so the batch's trainers can list and withdraw it. One live opening per topic and student or batch (`topic_openings`).
Withdrawing locks the topic again for students who have not started it.

The pace override `PUT /pace/:userId/:topicSlug` is now limited the same way: a trainer can only change the pace of a student in one of their own batches (`403 NOT_YOUR_STUDENT`).

## What students and other services read
| Call | What |
|---|---|
| `GET /progress`, `GET /progress/topics/:slug`, `GET /home` | Each topic carries `locked` and `lock: { requiredLevel, needs: [{ slug, name, code, status }], openedEarly: { reason, by, openedAt } \| null }` (`lock` is null for an open topic) |
| `POST /progress/lesson` | `423 TOPIC_LOCKED` while locked |
| `GET /internal/unlock?userId=&topic=` | `{ unlocked, openedEarly }`; quizpractice calls it before a practice session (`423 TOPIC_LOCKED`) |
| `GET /internal/v1/locks/:userId` | `{ requiredLevel, topics: { slug: { locked, needs, openedEarly } } }` for locked or early-opened topics only; the gateway adds it to the student app's lesson list |

## The student app (`/v1`)
`GET /v1/content/topics` now also returns, for each topic, `locked` (boolean) and `lock` (`{ needs: [{ id, name, status }], openedEarly: { reason } | null }` or null). The screens ignore the extra fields for now.
**Lessons are not refused in the student app** unless `V1_ENFORCE_LOCKS=true` is set on the gateway (`GET /v1/content/topics/:id/lesson` then answers `423 topic_locked`). Practice (quizpractice) always refuses a locked topic. A lesson opened in the student app (its second part reached) counts as **Learning** everywhere (`statesFor` merges it), so that topic can be practised and is never locked.

## The roadmap screen (R-09, LP-10)
`GET /v1/roadmap` (gateway, signed-in student) returns everything the screen draws:
`{ requiredLevel, tracks: [{ code, name, total, practised }], phases, summary: { total, notStarted, locked, learning, practised, mastered, retained }, topics: [...] }`.
Each topic: `id, code, name, track, trackCode, week, position, targetSeconds (null for a drill), fluencyTarget, lessonStatus, status (not_started | learning | practised | mastered | retained), locked, lock { needs[{ id, code, name, status }], openedEarly { reason } } | null, prerequisites[], opens[]`.
- `status` is the mastery level from practice; a topic whose lesson the student has opened (reached its second part) counts as **Learning** and is never shown as locked. The summary counts add up to the total (every topic is in exactly one of notStarted, locked, learning, practised, mastered, retained).
- Built from three internal calls: `content /internal/v1/roadmap` (tracks, phases, topics), `analytics /internal/v1/locks/:userId` (statuses and locks) and `analytics /internal/v1/state/:userId` (lessons opened).
- The student app page `/roadmap` (`frontend/apps/web/src/components/RoadmapBoard.tsx`): a **map** with one column per track and one row per week (layout in `packages/shared/src/roadmap.ts`, tested), nodes coloured by level, lines from a topic to those it opens; selecting a topic shows what it needs, what it opens and why it is locked. A **By week** list is the same information for screen readers and phones. Every state has a word and an icon as well as a colour. On a phone the details slide up above the tabs; on a computer they sit beside the map.

## Spaced review (R-13, LP-08/09; spec 7.2, 7.7)
A topic that becomes Mastered enters `topic_reviews`, due after the first of `review.gapsDays` (1, 3, 7, 14, 30).
`POST /internal/practice-completed` takes `topicQuestions` and `reviewable` (default true). If the topic is due, the session is reviewable and has at least `mastery.retained.minQuestions` questions of it (all of them if the topic has fewer), it is the review: **passed** at `mastery.retained.accuracy` moves to the next gap; **failed** returns to the first gap and a Mastered or Retained topic drops to **Practised** (earlier test-pace sessions and retention checks no longer count). The reply carries `review { passed, nextOn, dropped } | null`.
`GET /internal/v1/reviews/:userId` returns `{ today, due, upcoming, mix }` (dates in India time; `mix` = mastered topics of tracks with at least three).

## Placement and study plan (R-07; BT-03, LP-04/05, FD-04; spec 7.6, 8.2)
**Placement** (`src/lib/placement.js`): the 78 topics are grouped into 25 clusters. From the baseline's per-question record each cluster is `test_out` (at least `placement.testOut.minQuestions` = 2 asked and 80% right **within target time**), `quick_review` (at least 50% right) or `full`. The Foundations track can be skipped as a whole when 80% of its questions were right within target (offered ticked; the student decides).

**Building the plan** (once; repeating changes nothing): tested-out topics become **Mastered** (`topic_progress.tested_out_at`) and join spaced review, at most three first reviews a day from tomorrow; the decisions are stored in `plans`.

**Weeks** (`src/lib/plan.js`, worked out on every read): the roadmap's 12-week weeks scaled to the batch's 6, 8, 12 or 16 weeks; tested-out topics drop out. If that leaves a teaching week empty or heavier than the hours allow (a topic 15 min, a quick review 6 min, half of study time for new topics), topics are spread evenly over the teaching weeks, always in prerequisite order. `tooTight` and `hoursNeeded` say when the batch's hours are not enough. Week 1 starts on the batch's start date, else the Monday the plan was built. Without a batch: 12 weeks, 6 hours.

| Call (gateway `/v1`) | What |
|---|---|
| `GET /v1/placement` | Areas, clusters (with reason and topics), foundations offer; `409 BASELINE_NOT_FINISHED` before the test |
| `POST /v1/plan` `{ skipFoundations }` | Builds the plan |
| `GET /v1/plan` | `{ built: false }` or weeks with each topic's level, `currentWeek`, skipped topics, `behind`, hours |

It reads the baseline from assessment-service (`GET /internal/baseline/:userId`) and the batch from auth-service.
**To confirm with CCC:** the clusters, every placement figure, the minutes per topic (all editable settings, groups Placement and Study plan); a cluster's topics are tested out together even when only some were asked.
Screens: `/baseline/result` (placement report, wireframe L13), `/roadmap` ("My plan" week by week, wireframe L2), Home (build the plan, current week, lessons suggested in plan order).
Not built: updating placement after progress checks (BT-05), trainer alert when a student falls behind (LP-11), daily plan (R-08), placement report for trainers.

## Daily plan (R-08; LP-06, FD-02; spec 7.7)
`GET /v1/today` (`GET /today?topicsPerWeek=` here) returns the day: `minutes`, `topic`, `warmup.focus`, `items`, `done`, `total`, `streak`, `remedial`.
- **Minutes** from the batch's hours: 6 hours a week = 50 a day (warm-up 8, new learning 30, review 12); warm-up stays 5 to 10 and review 10 to 15.
- **New topic**: the first in plan order (else roadmap order) that is open, not yet practised and has a lesson or questions; one already being learnt, due this week or earlier, comes first. Chosen once a day (`daily_plans`).
- **Items** (shown when there is something to do or it was done today): `warmup` (a finished warm-up), `learn` (two more lesson parts, or the lesson completed), `practise` (a finished session on today's topic), `review`, `mistakes` (a finished session of that kind). Practice answers carry `kind` (`answer_log.session_kind`).
- **Warm-up** (FD-02): `GET /internal/v1/warmup/:userId` weighs each open foundation skill by recent accuracy and speed (FD-03); quizpractice picks 7 to 14 questions, at least one per skill with questions. Warm-up answers count as practice but never as a spaced review.
- **Streak**: days in a row with the warm-up and one more item.
Home (wireframe L1): mission, today's plan, streak, one mistake to fix. Before the baseline or the plan, the mission is that step.
**To confirm with CCC:** the split of minutes at other hours, two lesson parts a day, ten practice questions, the streak rule.
Not built: speed sprints (R-14), a daily reminder, trainers seeing whether students do their day.

## Speed report (R-14, SP-06; spec 9.4)
`GET /v1/speed`: for each practised topic, over the last 30 answers: `medianSeconds`, `targetSeconds` (the student's own target, else the roadmap's), `ratio`, `accuracyPercent`, and `flag`: `accurate_slow` (80% or more right, slower than target) or `fast_careless` (under 60% right, faster than 0.8 × target), once there are 8 answers. Figures are settings (group Speed report; assumed, to confirm with CCC). Foundation drill topics have no target in the specification: their time is shown, never flagged. Shown on `/drills`. Trainers do not see it yet.

## Student progress (R-15, RP-01; wireframes L17, L17D)
`GET /v1/dashboard` (`GET /dashboard` here; the gateway adds topic names and the mistake book and remedial lesson counts):

| Field | What |
|---|---|
| `areas` | Foundations, Quantitative, Logical (tracks L and N), Verbal, Data interpretation: topics, mastered (includes Retained), practised, being learnt, percent mastered, and `speed` (`slow`, `careless`, `on_target`, `too_early`, `not_started`) |
| `activity` | Days with answers out of the days since the plan started (else the first answer); `quietWeek` after more than 7 days without; `early` until 5 days of answers |
| `speed` | The flagged topics from the speed report |
| `planCompletion` | Topics practised or better out of those the plan has reached; null without a plan |
| `tests` | `available` and every finished test's score (`testId` null for the baseline), newest first. The page still opens if assessment-service cannot be reached |
| `learningGain` | The final test against the baseline (see the assessment contract); null until both |
| `mistakes` | The three most common in 30 days, and how often "sure" answers were wrong |

Screen `/progress`: journey, mastery by area, speed and days active (replaced by an "early" card until there are 5 days), mistakes, test scores, a warm-up prompt after a quiet week, and a table view on a computer. Phone tabs are now Home, Lessons, Roadmap, Review, Progress; Account opens from the picture in the header.
**Not built:** trends over time, progress for trainers (R-28).
**To confirm with CCC:** the 5-day and 7-day figures.

## Screens
Trainer console, **Open topics early** (`web/src/modules/trainer/OpenTopics.tsx`): choose a batch, the whole batch or one student, a topic and a reason; the list shows what is open early in the batch and lets the trainer withdraw it.

## Tests
`npm test` (lock, mastery, pace, plan, speed and progress rules; no database) and `npm run test:e2e` (the whole flow through the gateway with real accounts: refusals, open, student app list, batch open, withdraw with the record kept, admin; needs the stack running).
