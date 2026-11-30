# Screens

152 screenshots of the running application, captured on 29 November 2026 from a throwaway copy built from this working tree (student app on :23000, staff console on :23001). Names, colleges, numbers and codes are dummy data. Phone shots are 390 px wide; console shots are computer width. None were drawn or edited.

None of the phone pages visited scrolled sideways at 390 px. This is a headless Chrome check, not a real phone.

## Visitor and sign-in (student app)

### Public home
`/`

Public landing page: what the product is, goal picker, six-step journey, ways to join. Visitors pick a goal and start. It also offers “On my own”, which the server refuses in this release.

<img src="screenshots/s01-home-public.png" width="300" alt="Public home">

### For everyone
`/for-everyone`

Audience page for learners, guardians, trainers, institutions and content team. Note: it promises guardians a weekly summary, which is not built.

<img src="screenshots/s02-for-everyone.png" width="300" alt="For everyone">

### Institutions and enquiry form
`/institutions`

Institution pitch with the enquiry form; the message goes to the admin’s Enquiries page.

<img src="screenshots/s03-institutions.png" width="300" alt="Institutions and enquiry form">

### Help
`/help`

Help questions that open and close, and the support address.

<img src="screenshots/s04-help.png" width="300" alt="Help">

### Privacy
`/privacy`

Privacy notice in plain words (DPDP Act). Wording awaits CCC approval.

<img src="screenshots/s05-privacy.png" width="300" alt="Privacy">

### Terms
`/terms`

Terms of use.

<img src="screenshots/s06-terms.png" width="300" alt="Terms">

### Sign in
`/signin`

Sign in with a mobile number or switch to a college email code.

<img src="screenshots/s07-signin.png" width="300" alt="Sign in">

### Join: start
`/join`

Join start: choose “With a join code” or “For my institution”.

<img src="screenshots/s08-join.png" width="300" alt="Join: start">

### Join: verify
`/join/verify?path=code`

Join step 1: verify the mobile number.

<img src="screenshots/s09-join-verify.png" width="300" alt="Join: verify">

### Public home on a computer
`/`

The landing page at computer width.

<img src="screenshots/s10-home-public-desktop.png" width="760" alt="Public home on a computer">

### Sign in: enter the one-time code
`/signin`

Six-digit code entry with resend countdown and “Change number”.

<img src="screenshots/s11-signin-code.png" width="300" alt="Sign in: enter the one-time code">

## Student: home, lessons, roadmap

### Home (before the baseline)
`/home`

Home before the baseline: journey, today’s mission, links to live class and drills.

<img src="screenshots/s12-home.png" width="300" alt="Home (before the baseline)">

### Lessons
`/learn`

All topics by week with their state; topics without a lesson say “In preparation”.

<img src="screenshots/s13-lessons.png" width="300" alt="Lessons">

### Roadmap
`/roadmap`

Roadmap map by track and week, coloured by level.

<img src="screenshots/s14-roadmap.png" width="300" alt="Roadmap">

### Review
`/review`

Review hub before any practice: spaced review and mistake book.

<img src="screenshots/s15-review.png" width="300" alt="Review">

### Speed drills
`/drills`

Speed drill menu with personal bests.

<img src="screenshots/s16-drills.png" width="300" alt="Speed drills">

### Progress (new student)
`/progress`

Progress for a new student: empty states explain what is needed.

<img src="screenshots/s17-progress.png" width="300" alt="Progress (new student)">

### Tests (none yet)
`/tests`

Tests tab with nothing scheduled; baseline link.

<img src="screenshots/s18-tests-empty.png" width="300" alt="Tests (none yet)">

### Join a live class
`/live`

Join a live class by six-digit code or QR.

<img src="screenshots/s19-live-join.png" width="300" alt="Join a live class">

### Account
`/account`

Account: details, access, light mode (data saving), sign out. Editing and deletion are by email to support.

<img src="screenshots/s20-account.png" width="300" alt="Account">

### Your access
`/access`

Where the student’s access comes from and when it ends.

<img src="screenshots/s21-access.png" width="300" alt="Your access">

### Enter a join code
`/join-code`

Add another join code.

<img src="screenshots/s22-join-code.png" width="300" alt="Enter a join code">

### Saved for offline
`/offline`

“Saved on this phone” before anything is saved.

<img src="screenshots/s23-offline.png" width="300" alt="Saved for offline">

## Student: lesson, drill, practice, review

### Lesson: a topic in short parts
`/learn/squares-cubes`

Lesson in short parts with recall steps, bookmark and “Save for offline”.

<img src="screenshots/s25-lesson.png" width="300" alt="Lesson: a topic in short parts">

### Practice: choose a level
`/practice/squares-cubes`

Before practising: level, requirement, pace stage, difficulty choice.

<img src="screenshots/s26-practice-intro.png" width="300" alt="Practice: choose a level">

### Speed drill
`/drills/:id`

60-second sprint with an on-screen number pad.

<img src="screenshots/s27-drill-start.png" width="300" alt="Speed drill">

### Speed drill result
`/drills/:id`

Drill result and personal best.

<img src="screenshots/s28-drill-result.png" width="300" alt="Speed drill result">

### Practice question
`/practice/session/:id`

Question with hint, report link and confidence buttons (“I’m sure” / “Not sure”).

<img src="screenshots/s29-practice-question.png" width="300" alt="Practice question">

### Practice: wrong answer with the named mistake
`/practice/session/:id`

Wrong answer: the right option, the named mistake, worked solution and shortcut.

<img src="screenshots/s30-practice-wrong.png" width="300" alt="Practice: wrong answer with the named mistake">

### Practice results
`/practice/results/:id`

Session result: accuracy, time, answers that were “sure but wrong”.

<img src="screenshots/s32-practice-results.png" width="300" alt="Practice results">

### Review after practice: mistake book
`/review`

Review after practice: questions now in the mistake book.

<img src="screenshots/s33-review-after.png" width="300" alt="Review after practice: mistake book">

### Mistake book
`/review/mistakes`

Mistake book: each question, its named mistake and when it returns.

<img src="screenshots/s34-mistakes.png" width="300" alt="Mistake book">

## Student: baseline, plan, progress

### Baseline: introduction
`/baseline`

Baseline introduction: 55 questions, two timed parts, what to expect.

<img src="screenshots/s24-baseline-intro.png" width="300" alt="Baseline: introduction">

### Baseline: exam screen
`/baseline/test`

Exam frame: server-timed clock, flag, question palette, review and submit.

<img src="screenshots/s35-baseline-exam.png" width="300" alt="Baseline: exam screen">

### Test open on another device: only one device can save answers
`/baseline/test`

One-device rule seen live: a second browser is told to “Continue on this phone” before it can answer.

<img src="screenshots/s35b-baseline-other-device.png" width="300" alt="Test open on another device: only one device can save answers">

### Baseline: review before submitting part 1
`/baseline/test`

Review sheet before submitting a part: answered, missed and flagged.

<img src="screenshots/s36-baseline-review-p1.png" width="300" alt="Baseline: review before submitting part 1">

### Baseline: review before submitting part 2
`/baseline/test`

Review sheet before submitting a part: answered, missed and flagged.

<img src="screenshots/s36-baseline-review-p2.png" width="300" alt="Baseline: review before submitting part 2">

### Baseline: between the two parts
`/baseline/test`

Between parts: the second timer starts only when the student asks.

<img src="screenshots/s38-baseline-between.png" width="300" alt="Baseline: between the two parts">

### Baseline result and placement
`/baseline/result`

Placement by area: skip ahead, quick review or learn step by step.

<img src="screenshots/s39-baseline-result.png" width="300" alt="Baseline result and placement">

### Study plan built from the baseline
`/roadmap?built=1`

The week-by-week plan built from the baseline.

<img src="screenshots/s40-plan.png" width="300" alt="Study plan built from the baseline">

### Home with the daily plan
`/home`

Home with today’s plan: warm-up, lesson parts, practice, ticked as done.

<img src="screenshots/s41-home-plan.png" width="300" alt="Home with the daily plan">

### Progress after baseline and practice
`/progress`

Progress after practice: mastery by area and most frequent mistakes.

<img src="screenshots/s42-progress-after.png" width="300" alt="Progress after baseline and practice">

### Roadmap as a map
`/roadmap`

Roadmap map after the plan.

<img src="screenshots/s43-roadmap-map.png" width="300" alt="Roadmap as a map">

### Review after the plan
`/review`

Review tab with the plan in place.

<img src="screenshots/s44-review-plan.png" width="300" alt="Review after the plan">

### Student home on a computer
`/home`

Student home at computer width.

<img src="screenshots/s45-home-desktop.png" width="760" alt="Student home on a computer">

### Roadmap on a computer
`/roadmap`

Roadmap at computer width.

<img src="screenshots/s46-roadmap-desktop.png" width="760" alt="Roadmap on a computer">

## Student: live class

### Live class: joined, waiting for a question
`/live/:id`

Joined and waiting for the trainer.

<img src="screenshots/s47-live-waiting.png" width="300" alt="Live class: joined, waiting for a question">

### Live class: question on the phone
`/live/:id`

Question on the phone while voting is open.

<img src="screenshots/s48-live-question.png" width="300" alt="Live class: question on the phone">

### Live class: vote sent
`/live/:id`

Vote received; can be changed until voting closes.

<img src="screenshots/s49-live-voted.png" width="300" alt="Live class: vote sent">

### Live class: result on the phone
`/live/:id`

Result and correct answer, shown only after the trainer reveals it.

<img src="screenshots/s50-live-result.png" width="300" alt="Live class: result on the phone">

## Student: staff tests

### Student: scheduled test
`/tests`

A scheduled test with its closing time.

<img src="screenshots/s51-tests-list.png" width="300" alt="Student: scheduled test">

### Student: test instructions
`/tests/:id`

Rules before starting: sections, timers, offline answers, screen-leave record.

<img src="screenshots/s52-test-intro.png" width="300" alt="Student: test instructions">

### Student: exam screen
`/tests/:id/take`

Timed section of a company mock.

<img src="screenshots/s53-test-exam.png" width="300" alt="Student: exam screen">

### Student: test result
`/tests/:id/result`

Score, section analysis and topics to work on.

<img src="screenshots/s55-test-result.png" width="300" alt="Student: test result">

### Student: asking for solutions early returns to the result
`/tests/:id/result`

Asking for solutions while the window is open returns to the result.

<img src="screenshots/s56-test-solutions-locked.png" width="300" alt="Student: asking for solutions early returns to the result">

### Student: solutions after the window ends (dates moved for the capture)
`/tests/:id/solutions`

Solutions after the window ended (the test dates were moved back in the throwaway database to show this).

<img src="screenshots/s56b-test-solutions.png" width="300" alt="Student: solutions after the window ends (dates moved for the capture)">

## Student: offline use

### Saved for offline: before losing connection
`/offline`

Saved practice and lessons while online.

<img src="screenshots/s57-offline-saved.png" width="300" alt="Saved for offline: before losing connection">

### Server stopped: saved list still opens
`/offline`

Web server stopped: the saved list still opens.

<img src="screenshots/s58-offline-list-nonet.png" width="300" alt="Server stopped: saved list still opens">

### Server stopped: saved lesson opens
`/learn/fractions`

Web server stopped: a saved lesson opens.

<img src="screenshots/s59-offline-lesson-nonet.png" width="300" alt="Server stopped: saved lesson opens">

### Server stopped: practice marked on the phone
`/offline`

Web server stopped: the answer is marked on the phone and queued.

<img src="screenshots/s60-offline-practice-nonet.png" width="300" alt="Server stopped: practice marked on the phone">

### Server stopped: end of the offline session
`/offline`

Ten answers waiting to be sent.

<img src="screenshots/s60b-offline-finished.png" width="300" alt="Server stopped: end of the offline session">

### Server stopped: a page that was not saved
`/offline?from=%2Fprogress`

A page that was not saved shows what is available instead.

<img src="screenshots/s61-offline-unsaved-page.png" width="300" alt="Server stopped: a page that was not saved">

### Back online: waiting answers are sent
`/home`

Server back: Home loads and waiting answers are sent (database rose from 10 to 20 answers).

<img src="screenshots/s62-back-online.png" width="300" alt="Back online: waiting answers are sent">

### Offline list after syncing
`/offline`

Saved list after syncing.

<img src="screenshots/s63-offline-synced.png" width="300" alt="Offline list after syncing">

## Joining and guardian consent

### Join: check your join code
`/join/verify?path=code`

Join code check after verifying the number.

<img src="screenshots/s64-join-about.png" width="300" alt="Join: check your join code">

### Join: code and roll number checked
`/join/verify?path=code`

Code and roll number matched to a college place.

<img src="screenshots/s65-join-code-ok.png" width="300" alt="Join: code and roll number checked">

### Join: about you, birth date under 18
`/join/about`

About you with a birth date under 18; goal and hours come from the batch.

<img src="screenshots/s66-join-about.png" width="300" alt="Join: about you, birth date under 18">

### Under 18: ask a parent or guardian
`/join/guardian`

Under 18: ask a parent or guardian.

<img src="screenshots/s67-guardian-ask.png" width="300" alt="Under 18: ask a parent or guardian">

### Under 18: waiting for the guardian
`/join/guardian`

Waiting for the guardian; the screen updates itself.

<img src="screenshots/s69-guardian-waiting.png" width="300" alt="Under 18: waiting for the guardian">

### Under 18 and waiting: Home redirects back
`/join/guardian`

While waiting, opening Home returns here.

<img src="screenshots/s70-minor-blocked.png" width="300" alt="Under 18 and waiting: Home redirects back">

### Guardian: the approval page
`/g/<guardian-link>`

Guardian’s page (from the SMS link): what is kept, why, who sees it.

<img src="screenshots/s71-guardian-page.png" width="300" alt="Guardian: the approval page">

### Guardian: code entered
`/g/<guardian-link>`

Guardian enters the code sent to their own phone.

<img src="screenshots/s72-guardian-code.png" width="300" alt="Guardian: code entered">

### Guardian: agreement recorded
`/g/<guardian-link>`

Agreement recorded.

<img src="screenshots/s73-guardian-done.png" width="300" alt="Guardian: agreement recorded">

### Under 18 after agreement
`/home`

The learner can now use the app.

<img src="screenshots/s74-minor-approved.png" width="300" alt="Under 18 after agreement">

### Guardian returns to the link and can withdraw
`/g/<guardian-link>`

Guardian returns to the link and may withdraw.

<img src="screenshots/s77-guardian-return.png" width="300" alt="Guardian returns to the link and can withdraw">

### Guardian has withdrawn agreement
`/g/<guardian-link>`

Agreement withdrawn.

<img src="screenshots/s78-guardian-withdrawn.png" width="300" alt="Guardian has withdrawn agreement">

### Learner after withdrawal: access paused
`/access`

Learner’s access is paused with a way to ask again.

<img src="screenshots/s79-access-paused.png" width="300" alt="Learner after withdrawal: access paused">

### Defect found: a raw validation message is shown for an over-long join code
`/join/verify?path=code`

Defect: an over-long join code shows a raw validation message.

<img src="screenshots/s68-bug-raw-error.png" width="300" alt="Defect found: a raw validation message is shown for an over-long join code">

### Not allowed page
`/not-allowed`

Not-allowed page.

<img src="screenshots/s75-not-allowed.png" width="300" alt="Not allowed page">

### Page not found
`/this-page-does-not-exist`

Page-not-found screen.

<img src="screenshots/s76-not-found.png" width="300" alt="Page not found">

## Staff console: trainer

### Staff sign in
`/staff-login`

Staff sign in with email and password.

<img src="screenshots/c01-staff-login.png" width="760" alt="Staff sign in">

### Trainer: my batches
`/app`

Only the batches assigned to this trainer.

<img src="screenshots/c02-trainer-batches.png" width="760" alt="Trainer: my batches">

### Trainer: students of a batch
`/app/batches/:id`

Roll number, name, joined state and last sign-in (no contact details).

<img src="screenshots/c26-trainer-students.png" width="760" alt="Trainer: students of a batch">

### Trainer: open topics early
`/app/open-topics`

Open a locked topic early for a batch or student, with a reason on record.

<img src="screenshots/c03-trainer-open-topics.png" width="760" alt="Trainer: open topics early">

### Trainer guides: not built yet
`/app/guides`

Trainer guides are not built; the address falls back to the batch list.

<img src="screenshots/c27-trainer-guides-soon.png" width="760" alt="Trainer guides: not built yet">

## Staff console: live class and projector

### Trainer: live sessions
`/app/live`

Create a live session for a batch.

<img src="screenshots/c04-trainer-live-list.png" width="760" alt="Trainer: live sessions">

### Trainer: choose questions for a live class
`/app/live`

Tick up to 30 approved questions in the order to ask them.

<img src="screenshots/c07-trainer-live-new.png" width="760" alt="Trainer: choose questions for a live class">

### Trainer: session open, code and QR
`/app/live/:id`

Session open: code, QR, joined count, show a question, timer.

<img src="screenshots/c08-trainer-live-session.png" width="760" alt="Trainer: session open, code and QR">

### Projector: join screen with code and QR
`/app/live/:id/projector`

Projector view before the first question.

<img src="screenshots/c09-projector-join.png" width="760" alt="Projector: join screen with code and QR">

### Projector: voting open (Page Down pressed)
`/app/live/:id/projector`

Voting open after one press of Page Down.

<img src="screenshots/c10-projector-voting.png" width="760" alt="Projector: voting open (Page Down pressed)">

### Projector: answers counted
`/app/live/:id/projector`

Answer count rises as students vote.

<img src="screenshots/c11-projector-count.png" width="760" alt="Projector: answers counted">

### Projector: voting closed, result hidden
`/app/live/:id/projector`

Voting closed; result still hidden.

<img src="screenshots/c12-projector-closed.png" width="760" alt="Projector: voting closed, result hidden">

### Projector: result shown
`/app/live/:id/projector`

Result shown with the correct answer.

<img src="screenshots/c13-projector-result.png" width="760" alt="Projector: result shown">

### Projector: blank screen (B key)
`/app/live/:id/projector`

Screen hidden with the B key.

<img src="screenshots/c14-projector-blank.png" width="760" alt="Projector: blank screen (B key)">

### Trainer: result of the question
`/app/live/:id`

The same result on the trainer’s control page.

<img src="screenshots/c15-trainer-live-result.png" width="760" alt="Trainer: result of the question">

### Trainer: class ended
`/app/live/:id`

Ended session with a summary table.

<img src="screenshots/c16-trainer-live-ended.png" width="760" alt="Trainer: class ended">

## Staff console: tests and batch results

### Trainer: tests
`/app/tests`

Empty test list.

<img src="screenshots/c05-trainer-tests.png" width="760" alt="Trainer: tests">

### Trainer: test list with a draft
`/app/tests`

Draft in the list.

<img src="screenshots/c05b-trainer-tests-list.png" width="760" alt="Trainer: test list with a draft">

### Trainer: new test
`/app/tests/new`

Five kinds of test; company mock options.

<img src="screenshots/c17-test-new.png" width="760" alt="Trainer: new test">

### Trainer: draft test
`/app/tests/:id`

Draft settings: sections, timers, marks, difficulty mix.

<img src="screenshots/c18-test-draft.png" width="760" alt="Trainer: draft test">

### Trainer: sample paper with answers
`/app/tests/:id`

Sample paper with answers (nothing is stored).

<img src="screenshots/c19-test-preview.png" width="760" alt="Trainer: sample paper with answers">

### Trainer: published test, ready to schedule
`/app/tests/:id`

Published test ready to schedule.

<img src="screenshots/c20-test-published.png" width="760" alt="Trainer: published test, ready to schedule">

### Trainer: test scheduled for the batch
`/app/tests/:id`

Scheduled for a batch with window and attempts.

<img src="screenshots/c21-test-scheduled.png" width="760" alt="Trainer: test scheduled for the batch">

### Trainer: batch results
`/app/results`

Choose a batch for results.

<img src="screenshots/c06-trainer-results.png" width="760" alt="Trainer: batch results">

### Trainer: tests of a batch
`/app/results/:id`

Tests of that batch and how many finished.

<img src="screenshots/c23-batch-results.png" width="760" alt="Trainer: tests of a batch">

### Trainer: batch results for a test
`/app/results/:id/:id`

Ranked students with screen-leave record and Excel download.

<img src="screenshots/c22-batch-test-results.png" width="760" alt="Trainer: batch results for a test">

### Trainer: topic heat map
`/app/results/:id/:id`

Topic heat map, weakest first.

<img src="screenshots/c24-batch-heatmap.png" width="760" alt="Trainer: topic heat map">

### Trainer: question analysis
`/app/results/:id/:id`

Question analysis, least often right first.

<img src="screenshots/c25-batch-questions.png" width="760" alt="Trainer: question analysis">

## Staff console: content studio

### Author: home
`/app`

Author home with counts by state.

<img src="screenshots/c28-author-home.png" width="760" alt="Author: home">

### Author: content list
`/app/items`

All content with filters.

<img src="screenshots/c29-author-items.png" width="760" alt="Author: content list">

### Mistake library
`/app/library`

Mistake library: codes behind wrong options.

<img src="screenshots/c30-author-library.png" width="760" alt="Mistake library">

### Excel import
`/app/import`

Excel import with rights and source.

<img src="screenshots/c31-author-import.png" width="760" alt="Excel import">

### Source library: not built yet
`/app/sources`

Source library: planned, not built.

<img src="screenshots/c32-author-sources-soon.png" width="760" alt="Source library: not built yet">

### Author: question editor
`/app/items/new?type=question`

Question editor: options, mistake per wrong option, solution, pool, rights.

<img src="screenshots/c33-question-editor.png" width="760" alt="Author: question editor">

### Author: question filled in
`/app/items/new?type=question`

Editor filled in.

<img src="screenshots/c34-question-filled.png" width="760" alt="Author: question filled in">

### Validation: every wrong option needs a named mistake or "careless"
`/app/items/:id/edit`

Validation: saved as draft until every wrong option names a mistake or “careless”.

<img src="screenshots/c34b-editor-validation.png" width="760" alt="Validation: every wrong option needs a named mistake or careless">

### Author: question sent for review
`/app/items/:id`

Sent for review; only a reviewer can approve.

<img src="screenshots/c35-question-submitted.png" width="760" alt="Author: question sent for review">

### Author: lesson (concept note) editor
`/app/items/new?type=concept_note`

Concept note editor for lessons.

<img src="screenshots/c61-lesson-editor.png" width="760" alt="Author: lesson (concept note) editor">

### Author: formula card editor
`/app/items/new?type=formula_card`

Formula card editor.

<img src="screenshots/c62-formula-editor.png" width="760" alt="Author: formula card editor">

### Reviewer: home
`/app`

Reviewer home.

<img src="screenshots/c36-reviewer-home.png" width="760" alt="Reviewer: home">

### Reviewer: review queue
`/app/review`

Review queue with items to check first.

<img src="screenshots/c37-review-queue.png" width="760" alt="Reviewer: review queue">

### Reviewer: approve, send back or reject
`/app/items/:id`

Approve, send back or reject, with history.

<img src="screenshots/c38-review-item.png" width="760" alt="Reviewer: approve, send back or reject">

### Reviewer: approved and published
`/app/items/:id`

Approved and published to students.

<img src="screenshots/c39-review-approved.png" width="760" alt="Reviewer: approved and published">

### Reviewer: reported problems
`/app/reports`

Problems reported by students.

<img src="screenshots/c40-reports.png" width="760" alt="Reviewer: reported problems">

### Question statistics: not built yet
`/app/statistics`

Question statistics: planned, not built.

<img src="screenshots/c41-statistics-soon.png" width="760" alt="Question statistics: not built yet">

## Staff console: administrator

### Admin: overview
`/app`

Key counts and getting-started steps.

<img src="screenshots/c42-admin-overview.png" width="760" alt="Admin: overview">

### Admin: colleges
`/app/colleges`

Colleges.

<img src="screenshots/c43-admin-colleges.png" width="760" alt="Admin: colleges">

### Admin: one college, branches and roll list
`/app/colleges/:id`

One college: branches and roll lists.

<img src="screenshots/c57-admin-college.png" width="760" alt="Admin: one college, branches and roll list">

### Admin: batches
`/app/batches`

Batches.

<img src="screenshots/c44-admin-batches.png" width="760" alt="Admin: batches">

### Admin: one batch, trainers, students and codes
`/app/batches/:id`

One batch: trainers, students, join codes.

<img src="screenshots/c58-admin-batch.png" width="760" alt="Admin: one batch, trainers, students and codes">

### Admin: join codes
`/app/join-codes`

Join codes: capacity, roll-list check, pause.

<img src="screenshots/c45-admin-join-codes.png" width="760" alt="Admin: join codes">

### Admin: people
`/app/people`

People: add, bulk add, reset password, disable.

<img src="screenshots/c46-admin-people.png" width="760" alt="Admin: people">

### Admin: enquiries
`/app/enquiries`

Institution enquiries.

<img src="screenshots/c47-admin-enquiries.png" width="760" alt="Admin: enquiries">

### Admin: audit log
`/app/audit`

Audit log of admin changes.

<img src="screenshots/c48-admin-audit.png" width="760" alt="Admin: audit log">

### Admin: roadmap editor
`/app/roadmap`

Roadmap editor with validity check.

<img src="screenshots/c49-admin-roadmap.png" width="760" alt="Admin: roadmap editor">

### Admin: topic dependency map
`/app/roadmap`

Topic dependency map.

<img src="screenshots/c59-admin-roadmap-map.png" width="760" alt="Admin: topic dependency map">

### Admin: mastery and speed settings
`/app/settings`

Mastery, review, pace and target-time settings at four levels.

<img src="screenshots/c50-admin-settings.png" width="760" alt="Admin: mastery and speed settings">

### Admin: company patterns
`/app/patterns`

Recruiter patterns used by mocks.

<img src="screenshots/c51-admin-patterns.png" width="760" alt="Admin: company patterns">

### Admin: tests
`/app/tests`

Tests made by any trainer.

<img src="screenshots/c52-admin-tests.png" width="760" alt="Admin: tests">

### Admin: batch results
`/app/results`

Results by batch or for every student.

<img src="screenshots/c53-admin-results.png" width="760" alt="Admin: batch results">

### Admin: results for every student
`/app/results/all`

Every student’s tests.

<img src="screenshots/c60-admin-all-results.png" width="760" alt="Admin: results for every student">

## Staff console: coordinator and refusals

### Programme coordinator: home (planned features)
`/app`

Coordinator home lists what is planned; no features yet.

<img src="screenshots/c54-coordinator-home.png" width="760" alt="Programme coordinator: home (planned features)">

### Coordinator exports: not built yet
`/app/exports`

“Soon” pages show the same home.

<img src="screenshots/c55-coordinator-soon.png" width="760" alt="Coordinator exports: not built yet">

### Role check: a trainer opening an admin page
`/app/people`

A trainer opening an admin address gets the trainer home instead.

<img src="screenshots/c56-trainer-forbidden.png" width="760" alt="Role check: a trainer opening an admin page">

## Old screens still in the staff console (to be removed)

### Old public home inside the staff console
`/`

Old public landing page.

<img src="screenshots/l01-legacy-home.png" width="760" alt="Old public home inside the staff console">

### Old "For everyone"
`/everyone`

Old audience page.

<img src="screenshots/l02-legacy-everyone.png" width="760" alt="Old For everyone">

### Old plans page
`/plans`

Old plans page, although payments are outside this release.

<img src="screenshots/l03-legacy-plans.png" width="760" alt="Old plans page">

### Old institutions page
`/institutions`

Old institutions page.

<img src="screenshots/l04-legacy-institutions.png" width="760" alt="Old institutions page">

### Old student sign-in
`/signin`

Old student sign-in, with a Google button that is not configured.

<img src="screenshots/l05-legacy-signin.png" width="760" alt="Old student sign-in">

### Old college password sign-in
`/signin/college`

Old roll-number and password sign-in.

<img src="screenshots/l06-legacy-college-signin.png" width="760" alt="Old college password sign-in">

### Old college password sign-up
`/signup/college`

Old password sign-up. Its server route is the most serious finding in the audit.

<img src="screenshots/l07-legacy-college-signup.png" width="760" alt="Old college password sign-up">

### Old join flow
`/join`

Old join flow, including “On my own”.

<img src="screenshots/l08-legacy-join.png" width="760" alt="Old join flow">

