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
