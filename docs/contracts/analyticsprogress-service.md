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

## Screens
Trainer console, **Open topics early** (`web/src/modules/trainer/OpenTopics.tsx`): choose a batch, the whole batch or one student, a topic and a reason; the list shows what is open early in the batch and lets the trainer withdraw it.

## Tests
`npm test` (lock rules, mastery and pace rules, no database) and `npm run test:e2e` (the whole flow through the gateway with real accounts: refusals, open, student app list, batch open, withdraw with the record kept, admin; needs the stack running).
