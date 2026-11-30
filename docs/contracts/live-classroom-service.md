# live-classroom-service contract: live sessions (R-22; LC-01, LC-02; spec 13; wireframes L18, L19)

## A session
A trainer opens it for one of their batches with 1 to 30 **approved practice questions** (copied into the session, so later edits change nothing). It has a **6-digit code**, a join address `<STUDENT_APP_URL>/live?code=NNNNNN` and its QR picture. Stages: `lobby` → `voting` → `closed` → `revealed`, then the next question; `ended` at the end.

- One question on screen at a time. A timer (10 to 600 s) is optional; when it runs out voting closes by itself. A vote arriving within 2 s of the end counts.
- A student may change their vote while voting is open. A closed question may be asked again (votes kept); a revealed one may not.
- **The chart and the right answer leave the server only when the trainer shows them**, for phones and for the console alike (the console may be on the projector). Mistake notes are never sent.
- Only students of the session's batch join. At most **150** in a session (`LIVE_CAPACITY`); anyone already in can come back.
- The code of an ended session says who ended it, for 24 hours; it is not reused in that time. A session nobody ends is ended after 6 hours. A trainer may have 5 open.
- Phones are told when the trainer's console has not been heard from for 90 s.

## Calls
Student (gateway `/v1`, signed in):
| Call | What |
|---|---|
| `GET /v1/live` | `{ batch: { name, collegeName } \| null }` |
| `POST /v1/live/join` `{ code }` | `{ sessionId }`. `404 code_not_found`, `403 other_batch / students_only`, `409 session_full`, `410 session_ended` |
| `GET /v1/live/:id` | The class as this student may see it (`LiveState` in the shared package). `404 not_joined` |
| `PUT /v1/live/:id/vote` `{ no, optionKey }` | `409 voting_closed / session_ended` |
| `GET /v1/live/:id/events` | The realtime channel (below) |

Trainer (`/api/live-classroom`, trainer for their own sessions, administrator for any):
`GET /question-bank`, `GET /question-bank/:topic` (no answer keys), `GET /sessions`, `POST /sessions` `{ batchId, questionIds, title? }`, `GET /sessions/:id`, `POST /sessions/:id/show` `{ no, seconds? }`, `/close`, `/reveal`, `/end`. Errors: `NOT_YOUR_BATCH`, `QUESTION_GONE`, `TOO_MANY_OPEN`, `ALREADY_REVEALED`, `SESSION_ENDED`.

## Realtime channel
Server-sent events: `data: {"v": n}` whenever something phones must see changes. The phone then reads the session, so one place decides what it may see. A comment every 20 s keeps the line open; the service closes it after 5 minutes and the phone reconnects (signing in again if needed). The gateway and the app's `/v1` pass it through without holding or compressing it. If it is down the phone asks every 3 s, otherwise every 10 s. The trainer's console asks every second (no channel).

**One copy of the service only:** who is listening is kept in memory. More copies need the nudges shared (for example PostgreSQL LISTEN/NOTIFY). A proxy in front of the app must not buffer `text/event-stream`.

## Screens
Student: **Join a live class** on Home → `/live` → `/live/[id]`. Console: trainer **Live session** (`web/src/modules/trainer/live/`): open a session, code and QR, show / close / reveal / end, answers received.

**Projector view (R-23; LC-02)**: `/app/live/:id/projector`, opened from the session page (`Projector.tsx`, key rules in `projectorKeys.ts`). It covers the console, with large type, the join code and QR, the timer, the answer count, and the result only after the trainer shows it. It uses the calls above and adds none.

| Key or clicker button | What happens |
|---|---|
| Page Down, →, Space, Enter | Next step: show the question, close voting, show the result, next question. Never ends the session |
| Page Up, ← | Ask a closed question again. A shown result cannot be taken back |
| B or . | Hide or show the screen. The next press forward or back only brings it back |
| F | Full screen |
| T | Change the timer for the next question |

Held-down keys are ignored, and a step is ignored for 0.7 s after the one before, so a double press cannot close voting and show the result at once. Space and Enter on a focused button or link do what that control does.

## Settings
`STUDENT_APP_URL`: the address phones open (default `http://localhost:13000`, which a phone cannot open; set it to the computer's network address or the public address). `LIVE_CAPACITY` (150).

## Not built here
Team votes entered by the trainer for students without a phone (LC-10) and team scores (rest of R-23); peer instruction and the mistake behind the most chosen wrong option (R-24); confidence tap, polls, word cloud, leaderboard, sending lesson parts (R-25); keeping a held vote across a closed page, and the 150-phone load test (R-26); session reports, saving answers to the student's record, follow-up practice (R-27). Votes are therefore not yet part of progress or mistakes.

## To confirm with CCC
Joining limited to the batch; practice questions as the class question source (trainer guides do not exist yet); the 90 s, 6 h and 24 h figures; five open sessions; the projector layout (no wireframe: trainer screens are phase 2), its keys and the 0.7 s pause.

## Tests
`npm run test:unit` (rules) and `npm run test:e2e` (through the gateway and the app: who may, joining and its refusals, the channel, voting, hidden results, timers, late joining, a full room, ending; stack must be running; cleans up). The projector key rules: `cd web && npm test` (Node 22.18 or newer; not part of `test-all.sh`). The projector screen was checked in headless Chrome, not on a real projector or clicker.
