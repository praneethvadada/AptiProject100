# Learner core (screens L1 to L8)

> **Old document:** a description of the first learner screens, kept as background. For the current state see `docs/STATUS.md` and `docs/contracts/`.

Built on three services, all reached through the gateway at `/api/<service>/...` with the learner's token.

| Service | What it owns | Main endpoints |
|---|---|---|
| `content-service` | Topics, prerequisites, lesson chunks | `GET /topics`, `GET /topics/:slug`, `GET /topics/:slug/lesson` |
| `quizpractice-service` | Questions (wrong options name their mistake), sessions, answers | `POST /practice/sessions`, `POST /practice/sessions/:id/answer`, `POST /practice/sessions/:id/complete`, `GET /practice/sessions/:id/results`, `GET /practice/summary` |
| `analyticsprogress-service` | Topic status, streak, today's plan | `GET /home`, `GET /progress`, `GET /progress/topics/:slug`, `POST /progress/lesson` |

## How it fits together
- Finishing a practice round makes quizpractice call analyticsprogress (`/internal/practice-completed`) so the topic can move up and the results screen can show a "New Star".
- Starting practice asks analyticsprogress whether the topic is unlocked (`/internal/unlock`) and content for the target time.
- analyticsprogress reads the topic list from content (`/internal/topics`).
- `/internal/*` routes need the shared `INTERNAL_KEY` header and the gateway returns 404 for any `/internal` path, so they are not reachable from outside.

## Rules (placeholders until the real model is agreed; all in `analyticsprogress-service/src/lib/progress.js`)
- Status ladder: Not started, Learning, Practised, Mastered, Retained. A topic is **locked** until every prerequisite is Practised or better.
- **Practised:** at least 15 answers and 70% over the last 20. **Mastered:** at least 25 answers and 85% over the last 25. Retained is not awarded yet (needs spaced reviews).
- Pace is "Steady": time limit per question is the topic's target (45 s) times 1.5 = 68 s.
- Today's plan: for the current topic, a Learn item (next two lesson chunks) and a Practise item (10 questions). "Current topic" is the topic being learnt, else the first open topic that has a lesson. Streak and "today" use India time.

## Sample content
All topics, lessons and questions are **sample data** seeded by migrations (`content-service/src/seed/topics.js`, `quizpractice-service/src/seed/questions.js`).
21 topics over 7 weeks; lessons for Fractions, Ratio and proportion, and Percentages; 24 practice questions (12 / 6 / 6). Every other topic shows "In preparation" with an outline. Real content will come from the author-editing service.

## Not built yet
Baseline test and roadmap (the home stepper just shows step 4), warm-up and Mistake book items, bookmarks and notes, "tell me when it is ready", topic tests, Tests and Progress tabs, notifications, offline mode and the edge states listed in the README of the screens.
