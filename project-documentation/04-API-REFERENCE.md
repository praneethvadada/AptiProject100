# API reference

Generated from the source code (commit 8839fea plus uncommitted changes). 71 student API routes on the gateway and 241 routes across the seven services. "Guard" is read from the route and router definitions in code; the refusals that were also checked at runtime are listed in [10-TECHNICAL-AUDIT.md](10-TECHNICAL-AUDIT.md). Request and response bodies and error codes are described per service in [docs/contracts/](../docs/contracts/).

## How a call travels

- **Student app:** browser → Next.js `/v1/*` → gateway `gateway/src/v1/index.js` → service, with `x-user-id` / `x-user-role`.
- **Staff console:** browser → nginx `/api/<service>/*` → gateway (token and role rules) → service, with the prefix removed.
- **Service to service:** `/internal/*` with `x-internal-key`.
- **Errors:** services reply `{ error, code, errors }`; the student API replies `{ error, message, details }`.

## Gateway: public routes and role rules (`gateway/src/config.js`)

Open without a token under `/api`: service health checks; `GET auth/public/*`; `POST auth/signup|login|refresh|logout`; `POST auth/otp/send|verify`; `POST auth/join-codes/check`; `POST auth/learners/register`; guardian consent pages; `POST auth/enquiries`.

| Path under /api | Roles |
|---|---|
| auth/admin, content/admin | admin |
| auth/trainer, analyticsprogress/openings, assessment/tests, assessment/batch-results, live-classroom/sessions, live-classroom/question-bank | trainer, admin |
| author-editing | content author, content reviewer, admin |
| everything else | any signed-in user (the service decides) |

Gateway's own routes: `GET /health`, `GET /health/services`.

## Student API (`/v1`)

| Method | Path | Signed in | Guardian check | Calls | Line |
|---|---|---|---|---|---|
| GET | `/v1/health` | no | no | (gateway only) | 188 |
| GET | `/v1/auth/config` | no | no | (gateway only) | 189 |
| POST | `/v1/auth/otp` | no | no | auth /internal/v1/email-allowed<br>auth /otp/send | 191 |
| POST | `/v1/auth/verify` | no | no | auth /internal/v1/otp/check<br>auth /internal/v1/attach-mobile<br>auth /internal/v1/signin<br>auth /internal/v1/people/:id | 209 |
| POST | `/v1/auth/google` | no | no | (gateway only) | 227 |
| POST | `/v1/auth/refresh` | no | no | auth /refresh | 229 |
| POST | `/v1/auth/signout` | no | no | auth /logout | 238 |
| GET | `/v1/dev/last-otp` (development only) | no | no | (gateway only) | 245 |
| GET | `/v1/guardian/request` | yes | no | auth /internal/v1/guardian/:x | 256 |
| POST | `/v1/guardian/request` | yes | no | auth /internal/v1/guardian/:x | 257 |
| GET | `/v1/dev/last-guardian-link` (development only) | no | no | (gateway only) | 264 |
| GET | `/v1/guardian/consent/:token` | no | no | auth /guardian/consent/:token… | 280 |
| POST | `/v1/guardian/consent/:token/code` | no | no | auth /guardian/consent/:token… | 281 |
| POST | `/v1/guardian/consent/:token/respond` | no | no | auth /guardian/consent/:token… | 286 |
| POST | `/v1/guardian/consent/:token/withdraw` | no | no | auth /guardian/consent/:token… | 287 |
| GET | `/v1/me` | yes | no | auth /internal/v1/people/:id | 290 |
| POST | `/v1/join/preview` | yes | no | auth /internal/v1/join/preview | 292 |
| POST | `/v1/onboarding` | yes | no | auth /internal/v1/onboarding | 297 |
| POST | `/v1/join` | yes | no | auth /internal/v1/join | 302 |
| GET | `/v1/access/summary` | yes | no | analyticsprogress /internal/v1/state/:x<br>auth /internal/v1/people/:id | 307 |
| POST | `/v1/access/grants/:id/notice-seen` | yes | no | auth /internal/v1/access/:x/notice-seen | 314 |
| GET | `/v1/content/topics` | yes | yes | analyticsprogress /internal/v1/state/:x<br>auth /internal/v1/people/:id<br>content /internal/v1/topics<br>analyticsprogress /internal/v1/locks/:id | 328 |
| GET | `/v1/roadmap` | yes | yes | content /internal/v1/roadmap<br>analyticsprogress /internal/v1/state/:x<br>auth /internal/v1/people/:id<br>analyticsprogress /internal/v1/locks/:id<br>quizpractice /internal/practice/summary | 344 |
| GET | `/v1/practice/topics/:id` | yes | yes | analyticsprogress /progress/topics/:x<br>auth /internal/v1/people/:id<br>content (topic lookup)<br>quizpractice /internal/practice/summary | 405 |
| POST | `/v1/practice/sessions` | yes | yes | quizpractice /practice/sessions<br>auth /internal/v1/people/:id | 420 |
| GET | `/v1/practice/sessions/:sid` | yes | yes | quizpractice /practice/sessions/:id | 437 |
| GET | `/v1/practice/sessions/:sid/pack` | yes | yes | quizpractice /practice/sessions/:id/pack | 437 |
| POST | `/v1/practice/sessions/:sid/answers` | yes | yes | quizpractice /practice/sessions/:x/answer<br>auth /internal/v1/people/:id | 444 |
| POST | `/v1/practice/sessions/:sid/finish` | yes | yes | quizpractice /practice/sessions/:x/complete<br>auth /internal/v1/people/:id<br>content (topic names) | 457 |
| GET | `/v1/practice/sessions/:sid/results` | yes | yes | quizpractice /practice/sessions/:x/results<br>auth /internal/v1/people/:id<br>content (topic names) | 462 |
| GET | `/v1/review` | yes | yes | analyticsprogress /internal/v1/reviews/:x<br>quizpractice /practice/review-summary<br>auth /internal/v1/people/:id<br>content (topic names)<br>quizpractice /internal/practice/summary | 469 |
| GET | `/v1/practice/mistakes` | yes | yes | quizpractice /practice/mistakes<br>auth /internal/v1/people/:id<br>content (topic names) | 481 |
| GET | `/v1/practice/remedials/:id` | yes | yes | quizpractice /practice/remedials/:x<br>auth /internal/v1/people/:id<br>content (topic names) | 487 |
| GET | `/v1/tests` | yes | yes | assessment /my/tests…<br>auth /internal/v1/people/:id | 506 |
| GET | `/v1/tests/:id` | yes | yes | assessment /my/tests…<br>auth /internal/v1/people/:id | 507 |
| POST | `/v1/tests/:id/start` | yes | yes | assessment /my/tests…<br>auth /internal/v1/people/:id | 508 |
| GET | `/v1/tests/:id/attempt` | yes | yes | assessment /my/tests…<br>auth /internal/v1/people/:id | 509 |
| POST | `/v1/tests/:id/take` | yes | yes | assessment /my/tests…<br>auth /internal/v1/people/:id | 510 |
| PUT | `/v1/tests/:id/answers` | yes | yes | assessment /my/tests…<br>auth /internal/v1/people/:id | 511 |
| POST | `/v1/tests/:id/parts/:stage/submit` | yes | yes | assessment /my/tests…<br>auth /internal/v1/people/:id | 512 |
| GET | `/v1/tests/:id/result` | yes | yes | auth /internal/v1/people/:id<br>content (topic names) | 515 |
| GET | `/v1/tests/:id/solutions` | yes | yes | auth /internal/v1/people/:id<br>content (topic names) | 520 |
| GET | `/v1/live` | yes | no | auth /internal/scope/:x<br>auth /internal/batches/:x | 531 |
| POST | `/v1/live/join` | yes | yes | live-classroom /my/join<br>auth /internal/v1/people/:id | 539 |
| GET | `/v1/live/:id` | yes | no | live-classroom livePath… | 543 |
| PUT | `/v1/live/:id/vote` | yes | yes | live-classroom livePath…<br>auth /internal/v1/people/:id | 544 |
| GET | `/v1/live/:id/events` | yes | no | live-classroom /my/sessions/:id/events (stream) | 549 |
| GET | `/v1/baseline` | yes | yes | assessment /baseline…<br>auth /internal/v1/people/:id | 572 |
| POST | `/v1/baseline/start` | yes | yes | assessment /baseline…<br>auth /internal/v1/people/:id | 573 |
| GET | `/v1/baseline/attempt` | yes | yes | assessment /baseline…<br>auth /internal/v1/people/:id | 574 |
| POST | `/v1/baseline/take` | yes | yes | assessment /baseline…<br>auth /internal/v1/people/:id | 575 |
| PUT | `/v1/baseline/answers` | yes | yes | assessment /baseline…<br>auth /internal/v1/people/:id | 576 |
| POST | `/v1/baseline/parts/:stage/start` | yes | yes | assessment /baseline…<br>auth /internal/v1/people/:id | 577 |
| POST | `/v1/baseline/parts/:stage/submit` | yes | yes | assessment /baseline…<br>auth /internal/v1/people/:id | 578 |
| GET | `/v1/baseline/result` | yes | yes | assessment /baseline…<br>auth /internal/v1/people/:id | 579 |
| GET | `/v1/placement` | yes | yes | analyticsprogress /placement<br>auth /internal/v1/people/:id<br>content (topic names) | 588 |
| GET | `/v1/plan` | yes | yes | analyticsprogress /plan<br>auth /internal/v1/people/:id<br>content (topic names) | 593 |
| POST | `/v1/plan` | yes | yes | analyticsprogress /plan<br>auth /internal/v1/people/:id<br>content (topic names) | 597 |
| GET | `/v1/today` | yes | yes | auth /internal/v1/people/:id<br>content (topic names) | 604 |
| GET | `/v1/speed` | yes | yes | analyticsprogress /speed<br>auth /internal/v1/people/:id<br>content (topic names) | 625 |
| GET | `/v1/dashboard` | yes | yes | analyticsprogress /dashboard<br>quizpractice /practice/review-summary<br>auth /internal/v1/people/:id<br>content (topic names) | 632 |
| POST | `/v1/practice/sessions/:sid/questions/:qid/report` | yes | yes | quizpractice /practice/sessions/:x/questions/:x/report<br>auth /internal/v1/people/:id | 642 |
| GET | `/v1/content/topics/:id/lesson` | yes | yes | content + analyticsprogress (lesson, with limits) | 668 |
| GET | `/v1/content/topics/:id/parts/:order/diagram` | yes | yes | content + analyticsprogress (lesson, with limits) | 672 |
| GET | `/v1/content/bookmarks` | yes | yes | analyticsprogress /internal/v1/bookmarks/:x<br>auth /internal/v1/people/:id<br>content /internal/v1/topics/:id | 678 |
| PUT | `/v1/content/topics/:id/parts/:order/bookmark` | yes | yes | analyticsprogress /internal/v1/bookmarks/:x/:x/:x<br>auth /internal/v1/people/:id<br>content /internal/v1/topics/:id | 689 |
| DELETE | `/v1/content/topics/:id/parts/:order/bookmark` | yes | no | analyticsprogress /internal/v1/bookmarks/:x/:x/:x | 698 |
| POST | `/v1/content/topics/:id/progress` | yes | yes | analyticsprogress /internal/v1/progress/:x/:x<br>auth /internal/v1/people/:id<br>content /internal/v1/topics/:id | 702 |
| POST | `/v1/content/topics/:id/notify` | yes | no | analyticsprogress /internal/v1/notify/:x/:x<br>content /internal/v1/topics/:id | 714 |
| DELETE | `/v1/content/topics/:id/notify` | yes | no | analyticsprogress /internal/v1/notify/:x/:x | 718 |
| POST | `/v1/enquiries` | no | no | auth /enquiries | 723 |

## auth-service (console prefix `/api/auth`)

| Method | Path | Guard | Source |
|---|---|---|---|
| GET | `/admin/audit` | admin | `src/routes/audit.js:48` |
| GET | `/admin/batches` | admin | `src/routes/batches.js:41` |
| DELETE | `/admin/batches/:id` | admin | `src/routes/batches.js:65` |
| GET | `/admin/batches/:id` | admin | `src/routes/batches.js:45` |
| PATCH | `/admin/batches/:id` | admin | `src/routes/batches.js:55` |
| GET | `/admin/batches/:id/students` | admin | `src/routes/batches.js:90` |
| POST | `/admin/batches/:id/students` | admin | `src/routes/batches.js:115` |
| DELETE | `/admin/batches/:id/students/:studentId` | admin | `src/routes/batches.js:128` |
| POST | `/admin/batches/:id/trainers` | admin | `src/routes/batches.js:74` |
| DELETE | `/admin/batches/:id/trainers/:userId` | admin | `src/routes/batches.js:84` |
| GET | `/admin/branches/:branchId/students` | admin | `src/routes/admin.js:171` |
| POST | `/admin/branches/:branchId/students` | admin | `src/routes/admin.js:115` |
| POST | `/admin/branches/:branchId/students/bulk` | admin | `src/routes/admin.js:129` |
| DELETE | `/admin/branches/:id` | admin | `src/routes/admin.js:98` |
| GET | `/admin/branches/:id` | admin | `src/routes/admin.js:82` |
| PATCH | `/admin/branches/:id` | admin | `src/routes/admin.js:88` |
| GET | `/admin/colleges` | admin | `src/routes/admin.js:36` |
| POST | `/admin/colleges` | admin | `src/routes/admin.js:30` |
| GET | `/admin/colleges/:collegeId/batches` | admin | `src/routes/batches.js:36` |
| POST | `/admin/colleges/:collegeId/batches` | admin | `src/routes/batches.js:26` |
| GET | `/admin/colleges/:collegeId/branches` | admin | `src/routes/admin.js:76` |
| POST | `/admin/colleges/:collegeId/branches` | admin | `src/routes/admin.js:68` |
| GET | `/admin/colleges/:collegeId/students` | admin | `src/routes/batches.js:104` |
| DELETE | `/admin/colleges/:id` | admin | `src/routes/admin.js:56` |
| GET | `/admin/colleges/:id` | admin | `src/routes/admin.js:40` |
| PATCH | `/admin/colleges/:id` | admin | `src/routes/admin.js:46` |
| GET | `/admin/enquiries` | admin | `src/routes/adminJoin.js:72` |
| GET | `/admin/join-codes` | admin | `src/routes/adminJoin.js:52` |
| POST | `/admin/join-codes` | admin | `src/routes/adminJoin.js:22` |
| DELETE | `/admin/join-codes/:id` | admin | `src/routes/adminJoin.js:66` |
| PATCH | `/admin/join-codes/:id` | admin | `src/routes/adminJoin.js:56` |
| GET | `/admin/roles` | admin | `src/routes/admin.js:18` |
| DELETE | `/admin/students/:id` | admin | `src/routes/admin.js:220` |
| GET | `/admin/students/:id` | admin | `src/routes/admin.js:187` |
| PATCH | `/admin/students/:id` | admin | `src/routes/admin.js:194` |
| GET | `/admin/users` | admin | `src/routes/admin.js:252` |
| POST | `/admin/users` | admin | `src/routes/admin.js:228` |
| DELETE | `/admin/users/:id` | admin | `src/routes/admin.js:314` |
| GET | `/admin/users/:id` | admin | `src/routes/admin.js:265` |
| PATCH | `/admin/users/:id` | admin | `src/routes/admin.js:271` |
| POST | `/admin/users/:id/reset-password` | admin | `src/routes/admin.js:294` |
| POST | `/admin/users/bulk` | admin | `src/routes/admin.js:235` |
| POST | `/change-password` | signed in | `src/routes/account.js:17` |
| POST | `/enquiries` | public (no sign-in) | `src/routes/learner.js:262` |
| GET | `/guardian/consent/:token` | public (no sign-in) | `src/routes/learner.js:191` |
| POST | `/guardian/consent/:token/otp` | public (no sign-in) | `src/routes/learner.js:204` |
| POST | `/guardian/consent/:token/respond` | public (no sign-in) | `src/routes/learner.js:216` |
| POST | `/guardian/consent/:token/withdraw` | public (no sign-in) | `src/routes/learner.js:248` |
| GET | `/health` | open | `src/index.js:15` |
| GET | `/health/ready` | open | `src/index.js:20` |
| GET | `/internal/batches/:id` | internal key | `src/routes/batches.js:185` |
| GET | `/internal/batches/:id/students` | internal key | `src/routes/batches.js:174` |
| GET | `/internal/scope/:userId` | internal key | `src/routes/batches.js:194` |
| POST | `/internal/students` | internal key | `src/routes/batches.js:178` |
| POST | `/internal/v1/access/:id/notice-seen` | internal key | `src/routes/v1.js:121` |
| POST | `/internal/v1/attach-mobile` | internal key | `src/routes/v1.js:88` |
| POST | `/internal/v1/email-allowed` | internal key | `src/routes/v1.js:57` |
| GET | `/internal/v1/guardian/:userId` | internal key | `src/routes/v1.js:274` |
| POST | `/internal/v1/guardian/:userId` | internal key | `src/routes/v1.js:276` |
| POST | `/internal/v1/join` | internal key | `src/routes/v1.js:204` |
| POST | `/internal/v1/join/preview` | internal key | `src/routes/v1.js:199` |
| POST | `/internal/v1/onboarding` | internal key | `src/routes/v1.js:220` |
| POST | `/internal/v1/otp/check` | internal key | `src/routes/v1.js:49` |
| GET | `/internal/v1/people/:id` | internal key | `src/routes/v1.js:116` |
| POST | `/internal/v1/signin` | internal key | `src/routes/v1.js:69` |
| POST | `/join-codes/check` | public (no sign-in) | `src/routes/learner.js:63` |
| POST | `/learners/register` | public (no sign-in) | `src/routes/learner.js:106` |
| POST | `/login` | public (no sign-in) | `src/routes/public.js:95` |
| POST | `/logout` | public (no sign-in) | `src/routes/public.js:147` |
| GET | `/me` | signed in | `src/routes/account.js:10` |
| GET | `/me/consent` | signed in | `src/routes/learner.js:153` |
| POST | `/me/consent/resend` | signed in | `src/routes/learner.js:166` |
| POST | `/me/join-code` | signed in | `src/routes/learner.js:142` |
| POST | `/otp/send` | public (no sign-in) | `src/routes/learner.js:18` |
| POST | `/otp/verify` | public (no sign-in) | `src/routes/learner.js:25` |
| GET | `/public/colleges` | public (no sign-in) | `src/routes/public.js:10` |
| GET | `/public/colleges/:collegeId/branches` | public (no sign-in) | `src/routes/public.js:15` |
| POST | `/refresh` | public (no sign-in) | `src/routes/public.js:122` |
| POST | `/signup` | public (no sign-in) | `src/routes/public.js:26` |
| GET | `/trainer/batches` | trainer or admin | `src/routes/batches.js:149` |
| GET | `/trainer/batches/:id` | trainer or admin | `src/routes/batches.js:156` |
| GET | `/trainer/batches/:id/students` | trainer or admin | `src/routes/batches.js:159` |

## content-service (console prefix `/api/content`)

| Method | Path | Guard | Source |
|---|---|---|---|
| POST | `/admin/company-patterns` | admin; signed in | `src/routes/patterns.js:66` |
| DELETE | `/admin/company-patterns/:code` | admin; signed in | `src/routes/patterns.js:111` |
| PATCH | `/admin/company-patterns/:code` | admin; signed in | `src/routes/patterns.js:87` |
| POST | `/admin/roadmap/import` | admin; signed in | `src/routes/roadmap.js:164` |
| POST | `/admin/roadmap/topics` | admin; signed in | `src/routes/roadmap.js:113` |
| DELETE | `/admin/roadmap/topics/:slug` | admin; signed in | `src/routes/roadmap.js:148` |
| PATCH | `/admin/roadmap/topics/:slug` | admin; signed in | `src/routes/roadmap.js:129` |
| GET | `/admin/roadmap/validate` | admin; signed in | `src/routes/roadmap.js:200` |
| GET | `/admin/settings` | admin; signed in | `src/routes/settings.js:98` |
| PUT | `/admin/settings` | admin; signed in | `src/routes/settings.js:106` |
| GET | `/admin/settings/history` | admin; signed in | `src/routes/settings.js:149` |
| GET | `/company-patterns` | signed in | `src/routes/patterns.js:57` |
| GET | `/health` | open | `src/index.js:14` |
| GET | `/health/ready` | open | `src/index.js:15` |
| DELETE | `/internal/lesson-items/:id` | internal key | `src/routes/lessons.js:26` |
| PUT | `/internal/lesson-items/:id` | internal key | `src/routes/lessons.js:17` |
| GET | `/internal/topics` | internal key | `src/index.js:47` |
| GET | `/internal/topics/:slug` | internal key | `src/index.js:54` |
| GET | `/internal/v1/company-patterns` | internal key | `src/routes/patterns.js:61` |
| GET | `/internal/v1/roadmap` | internal key | `src/routes/roadmap.js:105` |
| GET | `/internal/v1/settings` | internal key | `src/routes/settings.js:158` |
| GET | `/internal/v1/topics` | internal key | `src/index.js:104` |
| GET | `/internal/v1/topics/:id` | internal key | `src/index.js:109` |
| GET | `/roadmap` | signed in | `src/routes/roadmap.js:93` |
| GET | `/topics` | signed in | `src/index.js:46` |
| GET | `/topics/:slug` | signed in | `src/index.js:60` |
| GET | `/topics/:slug/lesson` | signed in | `src/index.js:69` |

## author-editing-service (console prefix `/api/author-editing`)

| Method | Path | Guard | Source |
|---|---|---|---|
| GET | `/health` | open | `src/index.js:15` |
| GET | `/health/ready` | open | `src/index.js:17` |
| GET | `/history` | content author, reviewer or admin | `src/routes/items.js:250` |
| POST | `/import` | content author, reviewer or admin | `src/routes/import.js:23` |
| GET | `/import/template` | content author, reviewer or admin | `src/routes/import.js:17` |
| POST | `/internal/reports` | internal key | `src/routes/reports.js:55` |
| GET | `/items` | content author, reviewer or admin | `src/routes/items.js:95` |
| POST | `/items` | content author, reviewer or admin | `src/routes/items.js:130` |
| DELETE | `/items/:id` | content author, reviewer or admin | `src/routes/items.js:241` |
| GET | `/items/:id` | content author, reviewer or admin | `src/routes/items.js:127` |
| PUT | `/items/:id` | content author, reviewer or admin | `src/routes/items.js:152` |
| POST | `/items/:id/approve` | content author, reviewer or admin | `src/routes/items.js:180` |
| POST | `/items/:id/reject` | content author, reviewer or admin | `src/routes/items.js:210` |
| POST | `/items/:id/revise` | content author, reviewer or admin | `src/routes/items.js:213` |
| POST | `/items/:id/send-back` | content author, reviewer or admin | `src/routes/items.js:209` |
| POST | `/items/:id/submit` | content author, reviewer or admin | `src/routes/items.js:169` |
| POST | `/items/:id/withdraw` | content author, reviewer or admin | `src/routes/items.js:222` |
| GET | `/library` | content author, reviewer or admin | `src/routes/items.js:86` |
| GET | `/reports` | reviewer or admin; content author, reviewer or admin | `src/routes/reports.js:82` |
| POST | `/reports/:questionId/resolve` | reviewer or admin; content author, reviewer or admin | `src/routes/reports.js:97` |
| GET | `/review-queue` | content author, reviewer or admin | `src/routes/items.js:120` |
| GET | `/stats` | content author, reviewer or admin | `src/routes/items.js:88` |

## quizpractice-service (console prefix `/api/quizpractice`)

| Method | Path | Guard | Source |
|---|---|---|---|
| GET | `/drills` | signed in | `src/drills.js:32` |
| POST | `/drills` | signed in | `src/drills.js:52` |
| GET | `/drills/:id` | signed in | `src/drills.js:75` |
| POST | `/drills/:id/finish` | signed in | `src/drills.js:77` |
| GET | `/health` | open | `src/index.js:13` |
| GET | `/health/ready` | open | `src/index.js:14` |
| PUT | `/internal/mistake-codes/:code` | internal key | `src/publish.js:51` |
| GET | `/internal/practice/bank` | internal key | `src/bank.js:11` |
| POST | `/internal/practice/bank` | internal key | `src/bank.js:15` |
| GET | `/internal/practice/review-summary/:userId` | internal key | `src/review.js:28` |
| GET | `/internal/practice/summary` | internal key | `src/index.js:32` |
| PUT | `/internal/question-state/:id` | internal key | `src/publish.js:45` |
| DELETE | `/internal/questions/:externalId` | internal key | `src/publish.js:39` |
| PUT | `/internal/questions/:externalId` | internal key | `src/publish.js:22` |
| GET | `/practice/mistakes` | signed in | `src/review.js:30` |
| GET | `/practice/remedials/:id` | signed in | `src/review.js:40` |
| GET | `/practice/review-summary` | signed in | `src/review.js:26` |
| POST | `/practice/sessions` | signed in | `src/sessions.js:131` |
| GET | `/practice/sessions/:id` | signed in | `src/sessions.js:168` |
| POST | `/practice/sessions/:id/answer` | signed in | `src/sessions.js:227` |
| POST | `/practice/sessions/:id/complete` | signed in | `src/sessions.js:267` |
| GET | `/practice/sessions/:id/pack` | signed in | `src/sessions.js:172` |
| POST | `/practice/sessions/:id/questions/:questionId/report` | signed in | `src/sessions.js:317` |
| GET | `/practice/sessions/:id/results` | signed in | `src/sessions.js:333` |
| GET | `/practice/summary` | signed in | `src/index.js:31` |

## assessment-service (console prefix `/api/assessment`)

| Method | Path | Guard | Source |
|---|---|---|---|
| GET | `/baseline` | signed in | `src/baseline.js:105` |
| PUT | `/baseline/answers` | signed in | `src/baseline.js:173` |
| GET | `/baseline/attempt` | signed in | `src/baseline.js:154` |
| POST | `/baseline/parts/:stage/start` | signed in | `src/baseline.js:136` |
| POST | `/baseline/parts/:stage/submit` | signed in | `src/baseline.js:200` |
| GET | `/baseline/result` | signed in | `src/baseline.js:215` |
| POST | `/baseline/start` | signed in | `src/baseline.js:122` |
| POST | `/baseline/take` | signed in | `src/baseline.js:163` |
| GET | `/batch-results/:batchId` | signed in | `src/results.js:37` |
| GET | `/batch-results/:batchId/tests/:testId` | signed in | `src/results.js:98` |
| GET | `/batch-results/:batchId/tests/:testId/export` | signed in | `src/results.js:99` |
| GET | `/health` | open | `src/index.js:15` |
| GET | `/health/ready` | open | `src/index.js:17` |
| GET | `/internal/baseline/:userId` | internal key | `src/baseline.js:224` |
| DELETE | `/internal/questions/:externalId` | internal key | `src/publish.js:39` |
| PUT | `/internal/questions/:externalId` | internal key | `src/publish.js:19` |
| GET | `/internal/scores/:userId` | internal key | `src/exam.js:388` |
| GET | `/my/tests` | signed in | `src/exam.js:155` |
| GET | `/my/tests/:id` | signed in | `src/exam.js:186` |
| PUT | `/my/tests/:id/answers` | signed in | `src/exam.js:267` |
| GET | `/my/tests/:id/attempt` | signed in | `src/exam.js:248` |
| POST | `/my/tests/:id/parts/:stage/submit` | signed in | `src/exam.js:311` |
| GET | `/my/tests/:id/result` | signed in | `src/exam.js:356` |
| GET | `/my/tests/:id/solutions` | signed in | `src/exam.js:370` |
| POST | `/my/tests/:id/start` | signed in | `src/exam.js:212` |
| POST | `/my/tests/:id/take` | signed in | `src/exam.js:256` |
| GET | `/tests` | trainer or admin | `src/tests.js:121` |
| POST | `/tests` | trainer or admin | `src/tests.js:130` |
| DELETE | `/tests/:id` | trainer or admin | `src/tests.js:191` |
| GET | `/tests/:id` | trainer or admin | `src/tests.js:148` |
| PUT | `/tests/:id` | trainer or admin | `src/tests.js:150` |
| POST | `/tests/:id/archive` | trainer or admin | `src/tests.js:183` |
| POST | `/tests/:id/forms` | trainer or admin | `src/tests.js:266` |
| GET | `/tests/:id/openings` | trainer or admin | `src/tests.js:297` |
| POST | `/tests/:id/openings` | trainer or admin | `src/tests.js:304` |
| DELETE | `/tests/:id/openings/:openingId` | trainer or admin | `src/tests.js:317` |
| GET | `/tests/:id/preview` | trainer or admin | `src/tests.js:207` |
| POST | `/tests/:id/publish` | trainer or admin | `src/tests.js:168` |
| GET | `/tests/options` | trainer or admin | `src/tests.js:110` |

## live-classroom-service (console prefix `/api/live-classroom`)

| Method | Path | Guard | Source |
|---|---|---|---|
| GET | `/health` | open | `src/index.js:17` |
| GET | `/health/ready` | open | `src/index.js:22` |
| POST | `/my/join` | student | `src/student.js:17` |
| GET | `/my/sessions/:id` | student | `src/student.js:51` |
| GET | `/my/sessions/:id/events` | student | `src/student.js:84` |
| PUT | `/my/sessions/:id/vote` | student | `src/student.js:69` |
| GET | `/question-bank` | trainer or admin | `src/staff.js:26` |
| GET | `/question-bank/:topic` | trainer or admin | `src/staff.js:30` |
| GET | `/sessions` | trainer or admin | `src/staff.js:36` |
| POST | `/sessions` | trainer or admin | `src/staff.js:45` |
| GET | `/sessions/:id` | trainer or admin | `src/staff.js:117` |
| POST | `/sessions/:id/close` | trainer or admin | `src/staff.js:150` |
| POST | `/sessions/:id/end` | trainer or admin | `src/staff.js:160` |
| POST | `/sessions/:id/reveal` | trainer or admin | `src/staff.js:154` |
| POST | `/sessions/:id/show` | trainer or admin | `src/staff.js:141` |

## analyticsprogress-service (console prefix `/api/analyticsprogress`)

| Method | Path | Guard | Source |
|---|---|---|---|
| GET | `/dashboard` | signed in | `src/dashboard.js:13` |
| GET | `/health` | open | `src/index.js:36` |
| GET | `/health/ready` | open | `src/index.js:37` |
| GET | `/home` | signed in | `src/index.js:150` |
| POST | `/internal/practice-completed` | internal key | `src/index.js:273` |
| GET | `/internal/unlock` | internal key | `src/index.js:209` |
| GET | `/internal/v1/bookmarks/:userId` | internal key | `src/v1.js:94` |
| DELETE | `/internal/v1/bookmarks/:userId/:topicId/:order` | internal key | `src/v1.js:105` |
| PUT | `/internal/v1/bookmarks/:userId/:topicId/:order` | internal key | `src/v1.js:97` |
| GET | `/internal/v1/limit/:userId/:topicId` | internal key | `src/v1.js:53` |
| GET | `/internal/v1/locks/:userId` | internal key | `src/index.js:217` |
| DELETE | `/internal/v1/notify/:userId/:topicId` | internal key | `src/v1.js:115` |
| POST | `/internal/v1/notify/:userId/:topicId` | internal key | `src/v1.js:111` |
| GET | `/internal/v1/pace/:userId/:topicSlug` | internal key | `src/index.js:242` |
| POST | `/internal/v1/progress/:userId/:topicId` | internal key | `src/v1.js:65` |
| GET | `/internal/v1/reviews/:userId` | internal key | `src/index.js:231` |
| GET | `/internal/v1/state/:userId` | internal key | `src/v1.js:28` |
| GET | `/internal/v1/state/:userId/:topicId` | internal key | `src/v1.js:38` |
| GET | `/internal/v1/warmup/:userId` | internal key | `src/today.js:34` |
| GET | `/openings` | trainer or admin | `src/openings.js:70` |
| POST | `/openings` | trainer or admin | `src/openings.js:37` |
| DELETE | `/openings/:id` | trainer or admin | `src/openings.js:81` |
| PUT | `/pace/:userId/:topicSlug` | signed in | `src/index.js:95` |
| GET | `/placement` | signed in | `src/plan.js:47` |
| GET | `/plan` | signed in | `src/plan.js:122` |
| POST | `/plan` | signed in | `src/plan.js:57` |
| GET | `/progress` | signed in | `src/index.js:53` |
| POST | `/progress/lesson` | signed in | `src/index.js:119` |
| GET | `/progress/topics/:slug` | signed in | `src/index.js:69` |
| GET | `/speed` | signed in | `src/speed.js:29` |
| GET | `/today` | signed in | `src/today.js:42` |
