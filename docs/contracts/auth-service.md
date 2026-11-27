# auth-service contract (owner: Praneeth)

All paths are called through the gateway as `/api/auth/<path>` with a bearer token unless marked public. Roles: `admin`, `programme_coordinator`, `content_author`, `content_reviewer`, `trainer`, `student`.

## Roles and logins
- One `student` role. Students sign in by mobile code or college email code (the `/v1` layer); staff sign in with email and password (`POST /login`).
- Public self sign-up is closed (`ALLOW_SELF_SIGNUP=false`): a student must join with a code from their college.
- Password sign-in pauses an account after repeated wrong passwords (`429 ACCOUNT_LOCKED`); see `docs/contracts/gateway.md`.
- Email codes go only to a college email domain (set per college), to an email already on an account, or to an email on a college roll list (`STUDENT_EMAIL_MODE=college`; `any` switches the rule off).

## Batches (admin)
| Call | What |
|---|---|
| `POST /admin/colleges/:collegeId/batches` | `{ name, code?, programmeWeeks: 6/8/12/16, hoursPerWeek, startsOn?, endsOn? }` |
| `GET /admin/colleges/:collegeId/batches`, `GET /admin/batches` | Lists with counts: `joined`, `rosterCount`, `trainerCount`, `codeCount` |
| `GET/PATCH/DELETE /admin/batches/:id` | Delete refused (409 `BATCH_IN_USE`) once students have joined |
| `POST /admin/batches/:id/trainers` `{ userId }`, `DELETE .../trainers/:userId` | Only `trainer` accounts (400 `NOT_A_TRAINER`) |
| `GET /admin/batches/:id/students`, `POST .../students` `{ studentIds }`, `DELETE .../students/:studentId` | The batch's roll list |
| `GET /admin/colleges/:collegeId/students?unassigned=true&search=` | Students not yet in a batch |

A join code may carry `batchId` (`POST /admin/join-codes`); joining with it sets the student's batch.

## Trainer (role `trainer` or `admin`)
| Call | What |
|---|---|
| `GET /trainer/batches` | Only the batches assigned to me |
| `GET /trainer/batches/:id` | 403 `NOT_YOUR_BATCH` if not assigned |
| `GET /trainer/batches/:id/students` | Roll list with joined status and last sign-in. **No contact details.** |

## Scope for other services (internal, never forwarded by the gateway)
`GET /internal/scope/:userId` with header `x-internal-key` returns `{ role, all, batchIds, collegeIds }`.
`all: true` for admin and programme coordinator; trainers get their assigned batches; students their own batch.
**Every list another service returns must be filtered with this.**

For reports (assessment-service): `GET /internal/batches/:id/students` and `POST /internal/students` `{ ids }` return `{ students: [{ userId, name, rollNumber }] }`. The caller must first check the person asking may see them.

## Audit log (admin)
`GET /admin/audit?entityType=&action=&actor=&entityId=&from=&to=&page=&limit=` returns `{ entries: [{ at, actorName, actorRole, action, entityType, entityId, method, path, details }], total, entityTypes }`.
Every successful admin write is recorded automatically; passwords are never stored.

## Bulk upload
`POST /admin/branches/:branchId/students/bulk` and `POST /admin/users/bulk` accept an **Excel (.xlsx) or CSV** file in form field `file` (first row = column names; "Roll No", "Name", "Mobile" and similar are understood) or JSON. Valid rows are saved; the reply lists each failed row.

## Colleges
`emailDomains` (array) on `POST/PATCH /admin/colleges`, for example `["campus.edu"]` (lowercased, `@` removed).

## Under 18: the guardian step in the student app (wireframes J4 to J6)
**Joining.** For a learner under 18, `POST /v1/onboarding` saves name and date of birth, keeps the other answers (join code, roll number, "About you") in `users.pending_join`, takes no place, and answers `next: guardian`. When the guardian agrees, the place is taken and the learner is onboarded; if the code has closed or filled meanwhile, the agreement stands and the learner enters a current code on About you. Declining deletes what waited.

| Call (gateway `/v1`) | Who | What |
|---|---|---|
| `GET /v1/guardian/request` | learner | `state`: not_needed / none / pending / expired / granted / declined / withdrawn, masked number, times |
| `POST /v1/guardian/request` `{ guardianMobile? }` | learner | Sends (no number: again). The link is never returned |
| `GET /v1/guardian/consent/:token` | anyone with the link | Learner's name, college, state |
| `POST .../code` | the same | A code to the guardian's phone (to agree or withdraw) |
| `POST .../respond` `{ agree, confirmAdult?, code? }` | the same | Agreeing needs the adult box and the code; declining needs neither |
| `POST .../withdraw` `{ code }` | the same | Pauses the learner's access (`consent_withdrawn`) until a new request is agreed |

**Holding back:** one request a minute and five a day for a learner; five a day to any one number; the learner's own number is refused. A newer request replaces the older link. The gateway does not write the link's token in its log.

**Consent states in `/v1/me`:** `pending` (also a refusal before ever starting), `given`, `withdrawn` (withdrawn, or refused after having started), `not_needed`.

**Link address:** `PUBLIC_WEB_URL`, else the student app (`STUDENT_APP_URL`). **No SMS provider yet:** in development read the link at `/v1/dev/last-guardian-link?destination=<number>` and the code at `/v1/dev/last-otp?destination=<number>`.

**Limits of this check:** the guardian is whoever holds the number the learner typed, plus a self-declaration of being an adult; a learner with a second phone could answer for themselves. Consent is enforced on the student app's `/v1` calls, not on the older learner screens of the staff app (`/api`).
**To confirm with CCC:** the wording shown to the guardian (privacy points, "No advertising"; "Data stays in India" from the wireframe is left out until hosting is settled); 7 days; the limits; how guardians should really be verified.
**Not built:** the guardian's weekly summary and data copy (G screens), erasing saved data after withdrawal, the sample lesson while waiting.

**Tests:** `test/guardian.e2e.js`.

