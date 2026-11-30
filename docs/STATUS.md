# What is built, page by page (27 November 2026)

Codes like R-23 or A-22 are task numbers in `Tasks.md`. "Built" means it works with sample data and has automated tests or was checked in headless Chrome. Nothing has been tried on a real phone.

**Content in a new setup:** 78 topics on the roadmap; lessons for 4 (3 built in, plus `squares-cubes` from the setup script); 69 practice questions across 6 topics; 165 sample test questions.

## Visitor and joining (student app, port 13000)

| Page | Built | Pending |
|---|---|---|
| Home, For everyone, Institutions | Public pages; institution enquiry form | "Start free" is still offered, but only students with a join code can finish |
| Help, Privacy, Terms | Pages exist | CCC to confirm wording and support email |
| Sign in | Mobile or email code; staff sign-in link | Real SMS and email |
| Join, Verify, About you | Join code and roll number check, batch assigned; a code can also be typed on About you | |
| Guardian (under 18) | Ask, wait, agree, decline, withdraw | Real SMS; stronger identity check; weekly summary and data pages |

## Student

| Page | Built | Pending |
|---|---|---|
| Home | Journey, daily plan, streak, mistake to fix, drills and live class links | Notifications |
| Lessons and topic | Short parts, formula card, solved examples, diagrams, quick check, bookmarks, offline, light mode | Lessons for most topics; maths and pictures in questions (A-16); AI "explain simpler" |
| Roadmap | Map by track and week, levels, locked topics explained | Test results updating it (BT-05, BT-07); lessons open even when locked |
| Practice | Three levels, pace timer, hint, confidence, named mistake, solution, report a problem, offline | More questions; contrast questions (A-15) |
| Drills | Sprints, calculation, shortcut, recognition, personal bests | Real recognition questions |
| Review | Due reviews, mixed practice, mistake book, remedial lesson | Remedial texts and contrast pairs |
| Baseline | 55 questions in two timed parts, placement, study plan | Retake or admin reset; real questions |
| Tests | List, exam screen, results, solutions, repeat attempts, screen-leave record | Notice of a new test |
| Progress | Learning gain, mastery, speed, mistakes, scores, days active | Company readiness (R-29) |
| Live class | Join by code or QR, vote, result | Second vote (R-24), polls and leaderboard (R-25), weak Wi-Fi (R-26), follow-up practice and saving votes to progress (R-27) |
| Account | Details, access, join code, light mode, sign out | Edit details, change goal, download data, delete account |

## Staff console (port 13001)

### Trainer

| Page | Built | Pending |
|---|---|---|
| My batches | Batch list; students' roll number, name, joined status, last sign-in | Progress, behind-plan alerts, common mistakes (R-28); screen to change a student's pace (the API exists) |
| Open topics early | With a reason; can be withdrawn | |
| Trainer guides | Not built | A-22 |
| Live session | Open, code and QR, show, timer, answer count, show result, end; projector view with keyboard or clicker | Try on a real projector and clicker; team votes (rest of R-23); R-24 to R-27 |
| Tests | Five kinds, preview, publish, schedule, attempts, archive | Editing section topics; editing a schedule (withdraw and add again) |
| Batch results | Ranks, topic heat map, question analysis, Excel | Programme-level reports (R-28) |

### Content author and reviewer

| Page | Built | Pending |
|---|---|---|
| Home | Counts by state | |
| Content and editor | Questions (practice or test), mistakes, concept notes, formulas, examples, rights per item | Maths and pictures in questions; shared passage or table sets; contrast questions |
| Mistake library | Codes, descriptions, remedial lessons | Contrast questions |
| Import | Excel questions with skipped-rows report | |
| Review queue (reviewer) | Approve, send back, reject; never your own; reference-only refused | Source page beside each item (A-20) |
| Reported problems (reviewer) | Three reports hide a question | |
| Source library, Question statistics | Not built | A-20, A-21, A-25; R-30, A-24 |

### Programme coordinator

Only a home page listing what is planned. Success measures, comparisons and exports are not built (R-29, A-23).

### Admin

| Page | Built | Pending |
|---|---|---|
| Overview | Key counts, getting started | |
| Colleges, Batches, Join codes | Colleges, branches, student lists, bulk upload, trainers, codes (create, pause, delete) | |
| People | Staff accounts, bulk upload, reset password, disable, delete | |
| Enquiries | List | Marking them handled |
| Audit log | Account and college changes | Roadmap, settings, content and test changes |
| Roadmap, Mastery and speed, Company patterns | Edit all three | A visual check by the owner |
| Tests, Batch results | Built, including all students | Not checked on screen as admin |
| Not in the menu | | Open topics early and live sessions (APIs allow admin) |

## For all roles

Not built: backups and retention (A-26), monitoring (A-27), load tests (R-26, R-32), payments (outside release 1). To remove: old duplicate public and student screens in the staff console (`web/src/pages/`).
