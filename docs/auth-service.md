# Auth service

All URLs below are called on the gateway: `http://localhost:18080/api/auth<path>`.
Errors look like `{ "error": "message", "code": "CODE", "errors": [{ "field", "code", "message" }] }`.

## Roles

Roles are rows in the `roles` table (not hard-coded), so adding one is a single `INSERT` in a new migration.

| Role key | Created by | Login | Profile |
|---|---|---|---|
| `admin` | seeded from `ADMIN_EMAIL`/`ADMIN_PASSWORD` (no signup) | email | yes |
| `content_author`, `content_reviewer`, `programme_coordinator`, `trainer` | admin only (single or bulk) | email | yes |
| `student` | signs up on their own | college + roll number, or email | yes |

## Data model

`colleges` -> `branches` -> `master_students` (admin's master data). A student signing up *claims* a master row and becomes a `users` row.
Roll numbers are stored uppercase and are unique within a college. The DB guarantees a student's branch belongs to the same college.

## Student signup (auto-approval)

`POST /signup` `{ collegeId, branchId, rollNumber, fullName, email?, phone?, password }`

| Check | Error `code` (field) |
|---|---|
| college exists | `COLLEGE_NOT_FOUND` (collegeId) |
| branch exists and belongs to the college | `BRANCH_NOT_FOUND`, `BRANCH_COLLEGE_MISMATCH` (branchId) |
| roll number exists in that college | `ROLL_NOT_FOUND` (rollNumber) |
| roll number is in the selected branch | `BRANCH_MISMATCH` (branchId) |
| name / email / phone equal what the admin recorded (only if admin recorded them) | `NAME_MISMATCH`, `EMAIL_MISMATCH`, `PHONE_MISMATCH` |
| roll number not already registered | 409 `ALREADY_REGISTERED` (rollNumber) |

Any failure returns **422** `SIGNUP_REJECTED` with every problem found in `errors[]`. On success: **201** `{ status: "APPROVED", user, accessToken, refreshToken }`, so the app can go straight to the home page.
Details the admin left blank are filled from the signup. After that **students cannot edit anything**; only the admin can (editing a student also updates their account).

## Endpoints

Public: `GET /public/colleges`, `GET /public/colleges/:collegeId/branches`, `POST /signup`, `POST /login`, `POST /refresh`, `POST /logout`
Any logged-in user: `GET /me`, `POST /change-password`
Admin only (`/admin/...`): see the Postman collection for the full list and sample bodies.

| Area | Endpoints |
|---|---|
| Roles | `GET /admin/roles` |
| Colleges | `POST/GET /admin/colleges`, `GET/PATCH/DELETE /admin/colleges/:id` |
| Branches | `POST/GET /admin/colleges/:collegeId/branches`, `GET/PATCH/DELETE /admin/branches/:id` |
| Students | `POST/GET /admin/branches/:branchId/students`, `POST /admin/branches/:branchId/students/bulk`, `GET/PATCH/DELETE /admin/students/:id` |
| Accounts | `POST/GET /admin/users`, `POST /admin/users/bulk`, `GET/PATCH/DELETE /admin/users/:id`, `POST /admin/users/:id/reset-password` |

Bulk uploads accept a CSV (multipart field `file`, max 2 MB) or JSON. Valid rows are saved and the response lists each failed row (`row` is the 1-based record number) with reasons.

## Behaviour worth knowing

- **Tokens:** access JWT (15 min, claims `sub`, `role`, verified by the gateway) + rotating refresh token (7 days). Replaying a used refresh token revokes all that user's sessions.
- **Temporary passwords:** when the admin omits `password`, one is generated and returned once; the user is flagged `mustChangePassword`.
- **Deleting:** a college with branches, or a branch with students, cannot be deleted (409). Deleting a student also deletes their login. Deleting a user account keeps the student's master record.
- **Disabling** an account revokes its refresh tokens. An already-issued access token stays valid until it expires (max 15 min).
- Login endpoints are rate limited by the gateway (50 per 15 min per IP; `AUTH_RATE_LIMIT`).

## Learner sign-in, join codes and guardian consent (follows the NEBRIQO screens)

Learners use a **one-time code** (SMS to a mobile, or email), not a password. Staff and admin still use email + password.
There is **no SMS/email provider connected yet**: with `OTP_DEV_MODE=true` (default) the code is logged by the auth service and returned in the response as `devOtp`, and the web app shows it in an orange "DEV ONLY" box. Set `OTP_DEV_MODE=false` and implement `deliver()` in `src/lib/otp.js` before going live.

| Step | Endpoint | Notes |
|---|---|---|
| Send code | `POST /otp/send` `{channel:"mobile"\|"email", target}` | 30 s between sends, max 5 per hour |
| Verify | `POST /otp/verify` `{channel, target, code}` | existing learner: `SIGNED_IN` + tokens; new: `NEW_ACCOUNT` + `signupToken` (30 min). 5 wrong tries lock the code |
| Check join code | `POST /join-codes/check` `{code, registrationNumber?}` | errors: `JOIN_CODE_NOT_FOUND`, `JOIN_CODE_ENDED`, `JOIN_PLACES_FULL`, `JOIN_NOT_ON_LIST` |
| Create account | `POST /learners/register` | needs `signupToken`; under-18 needs `guardianMobile` (not the learner's own number) |
| Add another code later | `POST /me/join-code` | authenticated |
| Guardian status (learner) | `GET /me/consent`, `POST /me/consent/resend` | pending / granted / declined / expired / withdrawn |
| Guardian page | `GET /guardian/consent/:token`, `POST .../otp`, `POST .../respond`, `POST .../withdraw` | link valid 7 days; agreeing and withdrawing need the guardian's own code |
| Enquiry form | `POST /enquiries` | admin reads them at `GET /admin/enquiries` |
| Admin join codes | `POST/GET /admin/join-codes`, `PATCH/DELETE /admin/join-codes/:id` | code is generated if omitted; `requiresRegistration` checks the learner's registration number against the college's master roll list |

A join code ties a learner to a college/branch batch. When `requiresRegistration` is on, the registration number must exist in that college's master data (the same roll list the admin uploads), and it links the learner to that master record.
The older roll-number `POST /signup` still works but the web app no longer uses it.
