# Project overview

## What it is
**NEBRIQO** is an aptitude learning and practice app by CCC (Hyderabad). Release 1 is for **college students** preparing for campus placements. A student takes a baseline test, gets a week-by-week roadmap over 78 topics, studies short lessons, practises with feedback that names the mistake, reviews after gaps, drills for speed, sits tests and votes in live classes. Staff use a separate console to run classes, make tests, write and review content and administer colleges.

**State:** the main flows work and are tested. It is **not ready for real students**: sample content, no SMS or email provider, several modules not built, and security problems that must be fixed first ([audit](10-TECHNICAL-AUDIT.md)).

## Size
| | |
|---|---|
| Applications | Student app, staff console, API gateway |
| Backend services | 7, each with its own PostgreSQL database |
| Containers | 17 |
| API routes | 71 student routes on the gateway; 241 service routes (health checks included) |
| Database | 62 tables, 52 migrations |
| Code | About 27,000 lines of product code and migrations, about 4,700 of server tests |
| Screens captured | 152 |

## Technology stack
| Layer | Technology |
|---|---|
| Student app | Next.js 15.5, React 19.1, TypeScript 5.9, Tailwind CSS 4, KaTeX, own service worker |
| Shared package | TypeScript with Zod 3, tested with Vitest |
| Staff console | React 18.3, Vite 5.4, React Router 6, TypeScript, served by nginx 1.27 |
| API gateway | Node.js 22, Express 4, http-proxy-middleware, express-rate-limit, Helmet, jsonwebtoken |
| Services | Node.js 22, Express 4, `pg`, Zod, node-pg-migrate |
| Libraries by use | bcryptjs (passwords), ExcelJS and csv-parse (spreadsheets), Multer (uploads), qrcode (live class) |
| Database | PostgreSQL 17 |
| Realtime | Server-sent events |
| Delivery | Docker Compose; GitHub Actions for checks |

## Users and roles
| Role | Signs in with | Does |
|---|---|---|
| Student | Mobile or college-email code | Learns, practises, takes tests, joins classes |
| Parent or guardian | Link and code (no account) | Agrees to or withdraws consent for under-18s |
| Trainer | Email and password | Own batches: live classes, tests, results, early topic opening |
| Content author | Email and password | Writes questions, mistakes and lessons; imports Excel |
| Content reviewer | Email and password | Approves content (never their own), handles reports |
| Programme coordinator | Email and password | Pages planned; home only today |
| Administrator | Email and password | Colleges, batches, codes, people, roadmap, settings, patterns, audit |

## Modules
| Module | State |
|---|---|
| Accounts, colleges, batches, join codes, consent | Working (fix the old sign-up first) |
| Roadmap, settings, company patterns | Working |
| Lessons | Working; content for 4 topics |
| Practice, mistake book, spaced review, drills | Working; sample content |
| Baseline, placement, study plan, daily plan | Working |
| Staff tests and batch results | Working |
| Live classroom and projector | Working for single votes |
| Content studio | Working |
| Progress | Working |
| Offline use | Working in headless Chrome; real phones untried |
| Coordinator reporting, dashboards, guides, question statistics | Not built |

Details: [06-MODULES.md](06-MODULES.md).

## Real-world use
| Situation | How the app serves it |
|---|---|
| A college starts a placement batch | Admin uploads the roll list, creates a batch and join code, assigns a trainer |
| A student does not know where to start | Baseline places them by area; strong areas become short reviews |
| A student keeps repeating one error | The wrong option names the mistake; three repeats open remedial work |
| Weak or no connection in a hostel | Lessons and the day's practice are saved; answers send later |
| A trainer wants to know if the room understood | Live vote on the projector, result shown when ready |
| Rehearsing a recruiter's test | Company-pattern mock with section timers and negative marking |
| Finding what to re-teach | Topic heat map and question analysis per batch |
| A learner under 18 | Nothing is meant to be kept until a guardian agrees (gap on `/api`, see audit) |
