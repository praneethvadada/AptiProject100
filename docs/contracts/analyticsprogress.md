# analyticsprogress-service contract (owner: Raghuveer)

Covers R-02 (config client), R-03 (mastery rules) and R-04 (pace stages). Internal endpoints need the `x-internal-key` header.

## What this service reads (provider: content-service, owner Praneeth)

All three are optional today. If a call fails (404, down, invalid), the service uses the defaults in `src/lib/config.js`,
reuses the last good answer for up to 15 s before asking again, and never blocks a learner.

| Call | Used for | Until it exists |
|---|---|---|
| `GET /internal/topics` (exists) | Roadmap: slug, name, week, prerequisites, `targetSeconds`, lesson status | Last good copy; if none, the request fails (an empty map is worse than an error) |
| `GET /internal/v1/settings?userId=<uuid>` (A-11) | Effective settings for that student, most specific level wins. Body is `{ "settings": <patch> }` or the patch itself; any key may be left out | Defaults below |
| `GET /internal/v1/company-patterns` (A-12) | `{ "patterns": [{ company, sections: [{ name, questions, secondsPerQuestion }] }] }` for mock tests | Two sample patterns |

### Settings keys (all optional; invalid values reject the whole reply and the defaults are used)

```json
{
  "mastery": {
    "practised": { "minAnswers": 15, "accuracy": 0.7, "window": 20 },
    "mastered":  { "accuracy": 0.8, "minSessions": 2, "minDistinctDays": 2, "minHardMedium": 5, "minPace": "test", "minQuestionsPerSession": 5 },
    "retained":  { "reviewDays": [7, 21], "accuracy": 0.8, "minQuestions": 5 }
  },
  "pace": {
    "multipliers": { "learning": 2.0, "steady": 1.5, "test": 1.0, "exam_ready": 0.8 },
    "advance": { "accuracy": 0.8, "window": 20 }
  }
}
```

The values above are the defaults. Not in the spec (decision needed, listed in D8 / S-06): `learning` multiplier 2.0,
`minQuestionsPerSession` 5, `retained.accuracy` 0.8, `retained.minQuestions` 5.

## Rules

- **Practised**: accuracy at least `practised.accuracy` over the latest `window` answers, with at least `minAnswers` answers.
- **Mastered**: Practised, and in at least `minSessions` sessions on `minDistinctDays` different days (India time), each with at least
  `minQuestionsPerSession` answers at `minPace` or faster and `mastered.accuracy` or better, there are at least `minHardMedium` level 2/3 answers.
- **Retained**: once mastered, a session with `retained.accuracy` or better (at least `minQuestions` answers) counts as the day 7 review when 7 days have
  passed since mastering, then the day 21 review likewise. Both passed means Retained. A failed review does not demote here; that is R-13.
- Status never goes down in this service.
- **Pace stage** is per student per topic: `learning` → `steady` → `test` → `exam_ready`. A student starts at `learning`. They move up one stage after
  `advance.accuracy` over `advance.window` answers given at the current stage. Answers given before a trainer's change do not count.

## Endpoints

| Method and path | Who | What |
|---|---|---|
| `GET /internal/v1/pace/:userId/:topicSlug` | quizpractice | `{ stage, label, phrase, multiplier, targetSeconds, limitSeconds, toNext: { next, answered, needed, accuracyPercent, accuracyNeededPercent } }` |
| `PUT /pace/:userId/:topicSlug` (via gateway `/api/analyticsprogress/pace/...`) | trainer, admin | Body `{ stage, reason }` (reason 3–300 characters). 403 for other roles, 400 for an unknown stage or no reason. Returns the same body as above. Recorded in `pace_changes`. **Not yet limited to the trainer's own batches (A-04).** |
| `POST /internal/practice-completed` | quizpractice | Body gains `pace` (stage of the session) and `answers[].level` (1 easy, 2 medium, 3 hard). Reply gains `retention` (`{ passedDay }` or null) and `paceChange` (`{ from, to, label }` or null) |
| `GET /progress/topics/:slug` | student | Gains `pace` (as above) and `masteredRequirement` |

Replaying a completed session changes nothing (answers are unique per session and question).
