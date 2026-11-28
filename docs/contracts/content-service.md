# content-service contract: roadmap (owner: Praneeth)

Called through the gateway as `/api/content/<path>` with a bearer token. Writes are admin only (the gateway and the service both check).

## Roadmap model
- **Tracks** (fixed set of 6): `F` Foundations, `Q` Quantitative aptitude, `L` Logical reasoning, `N` Non-verbal reasoning, `V` Verbal ability, `D` Data interpretation.
- **Phases** (4, default 12 weeks): Foundations wk 1-2, Core 3-6, Applied 7-10, Speed and mocks 11-12.
- **Topic**: `slug` (the id other services already use), `code` (spec code such as `Q12`), `name`, `trackCode`, `week` (1-16), `position` (order inside the week), `targetSeconds` (`null` = Drill), `drill`, `fluencyTarget`, `prerequisites` (array of slugs), plus `status` and `chunkCount` for lessons.

## Read
| Call | What |
|---|---|
| `GET /roadmap` | `{ tracks (with topicCount), phases, topics, total, valid, errors, warnings }` for any signed-in user |
| `GET /topics`, `/topics/:slug`, `/topics/:slug/lesson` | Unchanged (learner screens) |
| `GET /internal/topics` | Unchanged; topics now also carry `code` and `trackCode` through `/roadmap` |

## Change (admin)
| Call | What |
|---|---|
| `POST /admin/roadmap/topics` | `{ name, trackCode, week, code?, slug?, position?, targetSeconds?, prerequisites? }` |
| `PATCH /admin/roadmap/topics/:slug` | Any of `code, name, trackCode, week, position, targetSeconds, prerequisites` |
| `DELETE /admin/roadmap/topics/:slug` | 409 `TOPIC_IN_USE` if other topics need it, 409 `TOPIC_HAS_LESSON` if it has a lesson |
| `POST /admin/roadmap/import` | `{ dryRun?, topics: [...] }`: add or update many by code (then slug). Prerequisites may be codes (`Q3`) or slugs and may point forward in the list. This is how the 78 topics go in |
| `GET /admin/roadmap/validate` | Checks the whole map without changing it |

Prerequisites may be written as slugs or codes in every call.

## Rules (LP-01). A change that breaks one is refused as a whole, nothing is saved
`422 ROADMAP_INVALID` with `errors: [{ code, message, ... }]`:
`LOOP` (topics depending on each other), `SELF_PREREQUISITE`, `UNKNOWN_PREREQUISITE`, `DUPLICATE_PREREQUISITE`, `PREREQUISITE_TOO_LATE` (a topic in an earlier week than its prerequisite), `DUPLICATE_CODE`, `UNKNOWN_TRACK`, `WEEK_TOO_LATE` (beyond 16).
Warnings (saved, but reported): `SAME_WEEK_ORDER` (prerequisite later in the same week), `CODE_TRACK_MISMATCH` (code letter differs from the track).

## Data status: the 78 topics of spec table 7.4 are loaded
Migration `1700000000004_roadmap_spec_78` loads them (source: `src/seed/roadmap-spec.js`, transcribed from spec 7.4 and 7.3): F10, Q30, L15, N5, V11, D7, with 94 prerequisite links, and it refuses to finish if the map breaks a rule. A fresh database gets the same result.
- **Foundations are drills.** The spec gives them no seconds per question, so `targetSeconds` is `null`, `drill` is `true`, and `fluencyTarget` holds the 7.3 text (for example F2: "Tables to 20, squares 1 to 30, cubes 1 to 15, each recalled within 2 seconds"). `/roadmap` returns the raw values. The older learner endpoints (`/topics`, `/internal/topics`) return the app default of 45 for drills so pace calculations keep working, until the speed settings (A-11) define drill targets.
- **Sample topics:** 18 kept their id and took the spec's values, so lessons, questions and progress stay attached: `squares-cubes`=F2, `fractions`=F4, `number-system`=Q1, `simplification`=Q3, `coding-decoding`=L2, `ratio-proportion`=Q8, `averages`=Q5, `number-series`=L1, `percentages`=Q9, `blood-relations`=L5, `synonyms-antonyms`=V5, `profit-loss`=Q10, `direction-sense`=L4, `sentence-correction`=V3, `mixtures-alligations`=Q14, `time-work`=Q15, `speed-distance`=Q17, `syllogisms`=L10. Three had no spec match and were removed: `calculation-fluency`, `successive-discounts`, `di-percentages`.
- **Ids of new topics** come from their names (for example `compound-interest`). Other services should keep using the slug as the topic id.
- Only F4, Q8 and Q9 have lessons (3 topics, as before). The other 75 show "In preparation".

## Lessons (A-19, LN-02..07)
The content studio publishes approved lesson items to `PUT /internal/lesson-items/:id` `{ kind, topicSlug, version, position, data }` (and `DELETE` to withdraw). A topic with at least one published **concept note** shows this lesson; otherwise the older sample chunks (F4, Q8, Q9) are shown, else "in preparation".
Parts are built in `src/lib/lessons.js`: concept chunks in order, a **recall** part after every two chunks and after the last, then one **formula card** with every formula, then the **solved examples**. Parts carry `diagram { src, alt }`, `recall [{ question, answer }]`, `formulas [{ tex, meaning, example }]` or `example { problem, steps, fadeStep, fadeAnswer, whyPrompt, shortcut }`. A topic with a published lesson counts as `ready` with that many parts everywhere (topic list, roadmap, progress). Older block-format screens get a simplified version.
The student app's topic page shows each part (recall and formulas hidden until the student asks; the solved example in three stages), the student's level, and ends with a **quick check**: a 4-question practice session.
A **sample** lesson for F2 can be created with `node scripts/seed-sample-lesson.js`.

## Settings (A-11): mastery, review, unlock, pace, target times
Four levels, least to most specific: **app -> company -> batch -> student; the most specific value wins.** "Company" is chosen by the `company` setting on a batch or student (the student's own choice beats the batch's); that company's values then sit between the app and the batch. Only changes are stored (`settings_overrides`); the app level starts from the specification's defaults in `src/lib/settings.js`. Values the spec does not give are flagged `assumed` (to confirm with CCC, Tasks.md D8).

| Setting keys | Defaults (spec) | Levels it can be set at |
|---|---|---|
| `mastery.practised.minAnswers / accuracy / window` | 15 / 70% / 20 (window assumed) | app, batch |
| `mastery.mastered.accuracy / minSessions / minDistinctDays / minHardMedium / minPace / minQuestionsPerSession` | 80% / 2 / 2 / 5 / test / 5 (last assumed) | app, batch |
| `mastery.retained.reviewDays / accuracy / minQuestions` | [7, 21] / 80% / 5 (last two assumed) | app, batch |
| `review.gapsDays` | [1, 3, 7, 14, 30] | app, batch |
| `mistakes.repeatCount / windowDays / clearStreak` | 3 times / 14 days / 3 in a row | app, batch |
| `placement.testOut.accuracy / minQuestions`, `placement.quickReview.accuracy`, `placement.foundationsSkip.accuracy` | 80% / 2 / 50% / 80% (assumed) | app, batch |
| `plan.minutesPerTopic / minutesQuickReview / newLearningShare` | 15 / 6 / 50% (assumed) | app, batch |
| `speed.minAnswers / accurateAt / slowAbove / carelessBelow / fastBelow` | 8 / 80% / ×1 / 60% / ×0.8 (assumed) | app, batch |
| `unlock.requiredLevel` | practised (`mastered` for a strict programme) | app, batch |
| `pace.multipliers.learning / steady / test / exam_ready` | 2.0 (assumed) / 1.5 / 1.0 / 0.8 | all four |
| `pace.advance.accuracy / window` | 80% / 20 | all four |
| `company` | none | batch, student |
| `target.<topic id>` (seconds per question) | the roadmap's `targetSeconds` | company, batch, student (the app value is edited in the Roadmap) |

Ratios are stored as 0.1 to 1. Rules that tie values together are checked on every save: pace stages must keep getting tighter, the Practised window cannot be smaller than the questions needed, distinct days cannot exceed the sessions needed.

| Call (admin) | What |
|---|---|
| `GET /admin/settings?level=app\|company\|batch\|student&scopeId=` | For each setting: `value` in force, `source` (default, app, company, batch or student), `overridden` (changed at this scope), `inherited` (what it would be without this scope's change). Also `targets` (per topic, not at app level), `company`, `batchId`. `scopeId`: company code, batch id or student's user id. A student's batch is read from auth-service |
| `PUT /admin/settings` | `{ level, scopeId, values: { key: value } }`; `null` removes the change (back to inherited). All or nothing; 422 `SETTINGS_INVALID` with `errors: [{ field, code, message }]` |
| `GET /admin/settings/history?limit=` | Recent changes: `{ at, by, level, scopeId, key, old, new }` |
| `GET /internal/v1/settings?userId=` (internal) | `{ settings (nested, the shape the learning engine reads), targets { topicId: seconds } (only topics with a change), company, batchId, sources { key: level } }`. Without `userId` it returns the app values. This is what the analytics service's config client calls |

**Learning-side to do:** the engine already reads `settings`; quizpractice should use `targets` for a student's seconds per question, and unlocking, spaced review and company mocks should read `unlock`, `review` and the company values when they are built.

## Company patterns (A-12, CP-01, spec section 17)
Each recruiter has sections (name, number of questions, the roadmap tracks it draws from) and one **seconds per question**. The six starting patterns are the specification's: TCS 75 s (Numerical 8, Verbal 6, Reasoning 6), Infosys 90 s, Wipro 60 s, Accenture 60 s, Cognizant 75 s, Capgemini 70 s. They are starting points for the **classroom version**; the administrator checks them every placement season. Companies can be added, edited, made inactive and deleted, so the open question about extra recruiters (D8) needs no code change.

| Call | What |
|---|---|
| `GET /company-patterns` (any signed-in user) | `{ patterns: [{ code, name, secondsPerQuestion, active, notes, sections: [{ position, name, questions, trackCodes, secondsPerQuestion }], totalQuestions, totalMinutes, updatedAt }], tracks }` |
| `POST /admin/company-patterns` | `{ code (2-12 capitals/digits), name, secondsPerQuestion (10-300), sections (1-8), active?, notes? }` |
| `PATCH /admin/company-patterns/:code` | Any of `name, secondsPerQuestion, active, notes, sections` (sections are replaced as a list) |
| `DELETE /admin/company-patterns/:code` | 409 `COMPANY_IN_USE` while a batch or student is aimed at it or it has its own target times; use `active: false` instead |
| `GET /internal/v1/company-patterns` (internal) | Active patterns only, in the shape the learning engine's config client reads (`company`, `sections[].name / questions / secondsPerQuestion`) plus `code`, `trackCodes` and totals |

Rules: section names are unique inside a company, every track must exist, at most 200 questions in a test, each change is all-or-nothing (422 `PATTERN_INVALID` with `errors`). Every change is also written to `settings_history` (level `company_pattern`).
The settings' `company` choice (A-11) now uses this list. A company's pattern (the mock) and its per-topic **target times** in settings are separate things: mocks read the pattern, practice reads the company's target times.

## Tests
`npm run test:unit` (roadmap, settings and pattern rules, no database) and `npm run test:e2e` (roadmap, settings and patterns through the gateway, needs the stack running).
