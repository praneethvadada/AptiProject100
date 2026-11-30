# Presenting the project

## For a client or investor (about three minutes)
NEBRIQO, from CCC, helps students prepare for campus placements by teaching aptitude **in the right order**.

A student takes one baseline test. It finds what they already know, skips it, and builds a week-by-week plan across 78 topics. Each day they see a short mission: a warm-up, part of a lesson, ten questions. When they get one wrong, the app names the mistake behind the answer they chose and brings that question back later. It keeps working on a weak connection.

Trainers see the room, not only the individual. They run a live vote on the projector, schedule company-style mock tests and see which topics a whole batch is failing. Content is written by authors and approved by a second person before any student sees it. Colleges get their own batches, roll lists and join codes, and learners under 18 need a guardian's agreement.

**Where it stands.** The core journeys work today and we have run them end to end. Before real students: a handful of security fixes, a message provider, real devices testing, and the largest job, writing the content. Sample lessons exist for 4 of 78 topics. Reporting for programme coordinators is not built.

This documentation makes no claim about learning outcomes.

## For a technical architect (about five minutes)
- **Shape:** two web front ends, one gateway, seven Express services, seven PostgreSQL 17 databases, all in Docker Compose. Services sit on an internal network.
- **Two edges:** the student app speaks `/v1` with HttpOnly cookies through a Next.js proxy; the console speaks `/api` with bearer tokens. The gateway sets identity headers; services re-check role and ownership.
- **Data:** each service owns its data and copies what it needs over synchronous internal calls. No queue, no cross-database keys. Simple to reason about; weak on erasure and partial failure.
- **Rules as pure functions:** mastery, pace, review, placement, exam timing and live-class stages live in small tested modules, driven by editable settings.
- **Resilience:** server-owned exam clocks, one-device exams, idempotent finishing, an offline outbox, and server-sent events that carry only a version number.
- **Evidence:** about 1,230 automated checks passed; 150 simulated phones joined and voted on one laptop, with every step under 320 ms at the 95th percentile.
- **Honest weak points:** the older `/api` path and screens bypass rules the newer path enforces, including one that lets a stranger claim a student account; the internal-route block can be passed with upper-case paths; defaults fail open; gateway and live service are single-instance; CI runs little of the test suite.
- **Next:** close the old path, harden the edge and defaults, make consent a service-level rule, then shared state for scaling, CI, backups and monitoring.

## Likely questions
| Question | Answer |
|---|---|
| Can we launch now? | No. Fix S1 to S5, connect SMS, test on phones, add content |
| How many users? | 150 in one live class was simulated locally. 2,000 in a test has not been tried |
| Does it work offline? | Saved lessons and practice did, in headless Chrome. Not yet on phones |
| Is it compliant for minors? | A consent flow exists; one API path ignores it and legal wording awaits approval |
| What does it cost to run? | Not estimated |
| Is there AI? | No. AI drafting is planned, not built |
| Payments? | Outside release 1 |

## Suggested improvements
1. Security and consent fixes (see the audit's order of work).
2. Topic tests and progress checks update the roadmap.
3. Question statistics that flag wrong keys and set difficulty from real answers.
4. Trainer and coordinator dashboards with learning gain and exports.
5. Peer instruction (second vote) and session reports with follow-up practice.
6. Account self-service, guardian summary, notifications.
7. Content tools: maths and pictures, source library, templates, then AI drafting with review.
8. Real-device testing, load tests, backups, monitoring, shared state for more than one instance.
