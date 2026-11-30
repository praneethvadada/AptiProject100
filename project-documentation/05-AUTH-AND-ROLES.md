# Authentication and authorization

Gaps in what follows are listed in [10-TECHNICAL-AUDIT.md](10-TECHNICAL-AUDIT.md) (S1 to S8).

## Tokens
| Token | Form | Life | Kept |
|---|---|---|---|
| Access | JWT (HS256): user id and role | 15 minutes | Student: `nbq_at` HttpOnly cookie. Console: `localStorage` |
| Refresh | Random; only its hash is stored | 7 days, single use | Student: `nbq_rt` HttpOnly cookie. Console: `localStorage` |
| One-time code | 6 digits, keyed hash stored | 5 minutes, 3 tries, resend after 30 s, 5 an hour | Server |
| Guardian link | Random; hash stored | 7 days | In the message to the guardian |

## Student sign-in
```mermaid
sequenceDiagram
  participant B as Student browser
  participant W as Next.js
  participant G as Gateway /v1
  participant A as auth
  B->>W: mobile number
  W->>G: POST /v1/auth/otp
  G->>A: POST /otp/send
  A-->>G: sent (development mode: includes the code)
  G-->>B: signed challenge, masked number
  B->>G: POST /v1/auth/verify (through Next.js)
  G->>A: /internal/v1/otp/check
  G->>A: /internal/v1/signin (creates the account the first time)
  G-->>B: HttpOnly cookies, next step
```

## Staff sign-in and a request
```mermaid
sequenceDiagram
  participant C as Console
  participant G as Gateway /api
  participant S as Service
  C->>G: POST /api/auth/login
  G->>S: auth /login (bcrypt, lockout)
  S-->>C: access and refresh tokens
  C->>G: request with bearer token
  G->>G: drop x-user-*, block /internal, verify token, role rule
  G->>S: request with x-user-id, x-user-role
  S->>S: role and ownership check
```

## Keeping signed in
Next.js middleware refreshes before rendering when the access token has under 30 seconds left; the browser client refreshes once on a 401. A used refresh token presented again ends all of that person's sessions.

## Joining and guardian consent
```mermaid
stateDiagram-v2
  [*] --> Verified: one-time code
  Verified --> CodeChecked: join code and roll number
  CodeChecked --> Joined: 18 or over
  CodeChecked --> Pending: under 18
  Pending --> Joined: guardian agrees with own code
  Pending --> Pending: declined or expired, may resend
  Joined --> Withdrawn: guardian withdraws
  Withdrawn --> Pending: learner asks again
```
Until agreement, the answers given while joining wait in `users.pending_join` and no place is taken.

## Four layers of authorization
1. **Gateway:** token required except listed public routes; role rules by path.
2. **Service role check:** for example `requireAdmin`.
3. **Ownership and scope:** a trainer is limited to their batches (`/internal/scope/:userId`); a student to their own sessions and attempts.
4. **Business rules:** consent (on `/v1` only), topic locks, answers hidden until allowed, authors never approving their own work.

## Permission matrix
| Action | Student | Author | Reviewer | Trainer | Coordinator | Admin |
|---|---|---|---|---|---|---|
| Learn, practise, take tests, vote | Yes | - | - | - | - | - |
| Live sessions, question bank | - | - | - | Own batches | - | API only, no menu |
| Make, publish, schedule tests | - | - | - | Own batches | - | All |
| Batch results | - | - | - | Own batches | - | All |
| Open topics early, set pace | - | - | - | Own batches | - | API; no menu |
| Write and import content | - | Yes | Yes | - | - | Yes |
| Approve content | - | - | Others' work | - | - | Others' work |
| Resolve reported problems | - | - | Yes | - | - | Yes |
| Colleges, batches, codes, people, audit | - | - | - | - | - | Yes |
| Roadmap, settings, patterns | - | - | - | - | - | Yes |
| Coordinator reports | - | - | - | - | Not built | - |

"Approve" for administrators follows the content-studio roles; it was exercised here only as a reviewer.

## Security features present
Passwords hashed with bcrypt (8 to 72 characters, a letter and a number); account lockout (10 wrong tries per address, 50 per account in 15 minutes); rate limits per person and address with a trusted-proxy key; hashed codes, refresh tokens and guardian links; refresh rotation with reuse detection; services on a network with no published ports; admin audit log with passwords and tokens hidden; request validation with Zod; security headers on the student app and gateway; student cookies HttpOnly and SameSite=Lax.
