# Modules

Rules below are read from the code and the contracts in `docs/contracts/`; figures marked "setting" can be changed by an administrator. Status words are explained in the [audit](10-TECHNICAL-AUDIT.md).

## 1. Accounts and institutions
- **Service:** auth. **Screens:** sign in, join, guardian; admin colleges, batches, join codes, people, enquiries, audit.
- **Tables:** users, roles, colleges, branches, batches, batch_trainers, master_students, join_codes, memberships, otp_codes, refresh_tokens, guardian_consents, login_failures, audit_log, enquiries.
- **Rules:** a student needs a join code checked against the college roll list; students may use only a college email domain; under-18s need a guardian; bulk upload from Excel or CSV.
- **Status:** working. Old sign-up route must be removed (S1). No real SMS or email.

## 2. Roadmap, settings and company patterns
- **Service:** content. **Screens:** admin Roadmap, Mastery and speed, Company patterns; student Roadmap and Lessons list.
- **Rules:** 78 topics in 6 tracks with prerequisites; changes that make a loop or wrong order are refused; settings resolve app → company → batch → student; six recruiter patterns to check each season.
- **Status:** working.

## 3. Lessons
- **Service:** content (published items), analyticsprogress (position, bookmarks).
- **Parts:** key idea, recall, formula card, three-stage solved example, diagram, quick check; offline save; light mode.
- **Status:** working; written for 4 topics.

## 4. Practice, mistakes and review
- **Services:** quizpractice, analyticsprogress. **Screens:** practise, session, results, Review, mistake book, remedial lesson.
- **Rules:** answer one question at a time with confidence; each wrong option may name a mistake; wrong questions return after growing gaps; the same mistake 3 times in 14 days opens remedial work, cleared by 3 right in a row (settings); a mastered topic returns after 1, 3, 7, 14 and 30 days and a failed review drops it to Practised; three students' reports hide a question.
- **Status:** working; remedial texts and contrast questions mostly unwritten.

## 5. Mastery, pace and plans
- **Service:** analyticsprogress.

| Level | Rule (defaults, settings) |
|---|---|
| Learning | Started |
| Practised | 70% over at least 15 questions |
| Mastered | 80% at test pace or faster, 2 sessions on different days, 5 or more medium or hard |
| Retained | Passes the later reviews (days 7 and 21 after mastery) |

| Pace | Time allowed |
|---|---|
| Learning | No timer in practice |
| Steady | 1.5 × target |
| Test | 1.0 × target |
| Exam ready | 0.8 × target |

Pace rises at 80% over 20 answers; a trainer may set it with a reason. Plans fit the batch's weeks and hours (default 12 weeks, week 12 kept for sprints and mocks). The daily plan holds a warm-up, lesson parts, practice and review, with a streak.
- **Status:** working; staff tests do not yet move levels.

## 6. Speed drills
60-second sprints (squares, cubes, tables and more), a 20-question calculation drill, shortcut and recognition drills, personal bests, and a report flagging accurate-but-slow and fast-but-careless. Drills do not change levels. **Status:** working; recognition questions are samples.

## 7. Baseline and placement
55 questions, 58 minutes, two parts; part 2 is harder where part 1 reached 70%. Server clock, continuous save, one device, late answers accepted for 10 minutes under conditions. Placement per topic group: skip ahead, quick review or learn. **Status:** working; one attempt, no reset; sample questions.

## 8. Staff tests and results
- **Types:** topic, progress check (week 4, 7, 10), full mock, company mock, final (parallel to the baseline).
- **Rules:** publishing fixes the paper's shape so students get equal difficulty; schedule per batch with 1 to 5 attempts; negative marking optional; solutions open 10 minutes after the window ends; leaving the screen is recorded and changes no marks.
- **Results:** ranks, topic heat map, question analysis, Excel.
- **Status:** working; question pool too small for real use.

## 9. Live classroom
1 to 30 approved questions, 6-digit code and QR, stages lobby → voting → closed → revealed, optional timer, up to 150 phones, 5 open sessions per trainer, ends after 6 hours. Projector view with keys or clicker. **Status:** working for single votes; votes are not saved to progress.

## 10. Content studio
- **Service:** author-editing.
```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> InReview: submit (checks pass)
  InReview --> Approved: approve (not the author)
  InReview --> SentBack: send back
  InReview --> Rejected: reject
  SentBack --> InReview: fix and resubmit
  Approved --> Draft: new version
```
Questions (practice or test pool), mistakes, concept notes, formulas, examples; rights per item (owned, licensed, reference only: never shown to students); Excel import with a skipped-rows report. **Status:** working; no maths or pictures in questions; no source library.

## 11. Progress and reporting
Student Progress: mastery by area, speed, mistakes, test scores, days active, learning gain after a final test. Batch results for trainers. **Not built:** trainer and coordinator dashboards, behind-plan alerts, question statistics.

## 12. Gateway
Routing, sign-in, role rules, rate limits (300 a minute per person; 600 per address when signed out; stricter for passwords, codes and forms), the student API, health of all services.
