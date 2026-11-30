# Architecture

## 1. System

```mermaid
flowchart TB
  subgraph Devices
    ST["Student phone or computer"]
    SF["Staff computer and projector"]
    GU["Guardian phone"]
  end
  subgraph Public["Docker network: public"]
    WEB["web: Next.js student app :13000"]
    ADM["web-admin: nginx + React console :13001"]
    GW["api-gateway :18080<br/>sign-in, roles, rate limits"]
  end
  subgraph Private["Docker network: private (internal, no host or internet access)"]
    A["auth :4001"]
    C["content :4002"]
    E["author-editing :4003"]
    Q["quizpractice :4004"]
    S["assessment :4005"]
    L["live-classroom :4006"]
    P["analyticsprogress :4007"]
  end
  ST -->|"pages, /v1 with cookies"| WEB
  GU -->|"/g/token"| WEB
  SF -->|"pages, /api with bearer token"| ADM
  WEB -->|/v1| GW
  ADM -->|/api| GW
  GW --> A & C & E & Q & S & L & P
  A --- ADB[(auth_db)]
  C --- CDB[(content_db)]
  E --- EDB[(author_editing_db)]
  Q --- QDB[(quizpractice_db)]
  S --- SDB[(assessment_db)]
  L --- LDB[(live_classroom_db)]
  P --- PDB[(analyticsprogress_db)]
```

The gateway port is also published, so it can be called directly.

### How services use each other
Direct HTTP calls on `/internal/...` with a shared key. There is no message queue.

```mermaid
flowchart LR
  E["author-editing"] -->|publish questions| Q["quizpractice"]
  E -->|publish assessment questions| S["assessment"]
  E -->|publish lesson items| C["content"]
  Q -->|report a problem| E
  Q -->|topic, settings| C
  Q -->|pace, locks, finished sessions| P["analyticsprogress"]
  P -->|topics, settings| C
  P -->|batch scope| A["auth"]
  P -->|baseline and scores| S
  P -->|review summary| Q
  S -->|topics, patterns| C
  S -->|batches, names| A
  L["live-classroom"] -->|question bank| Q
  L -->|batch scope, names| A
  L -->|topics| C
  C -->|batch for settings| A
```

## 2. Frontend architecture

### Student app (`frontend/apps/web`, Next.js App Router)
| Route group | Frame | Pages |
|---|---|---|
| `(public)` | Public header and footer | Home, For everyone, Institutions, Help, Privacy, Terms |
| `(app)` | App menus | Home, Learn, Roadmap, Practice, Review, Tests, Drills, Progress, Baseline, Account, Offline |
| `(test)` | Exam frame, no menus | Baseline and staff test runner |
| `(drill)`, `(live)` | Focused frames | Drill run, live class |
| `signin`, `join`, `g/[token]` | Joining | Sign in, join steps, guardian |

```mermaid
flowchart LR
  MW["middleware.ts<br/>refreshes sign-in, redirects"] --> PG["Server pages<br/>lib/server-api.ts"]
  PG --> CL["Client components<br/>PracticeRunner, TestRunner,<br/>DrillRunner, LiveRoom, LessonView"]
  CL --> API["lib/api.ts<br/>refresh once and retry"]
  CL --> OUT["lib/outbox.ts<br/>queue and saved packs<br/>(localStorage)"]
  SW["public/sw.js<br/>cached pages and lessons"] -.-> PG
  API --> PX["app/v1/[...path]/route.ts<br/>same-origin proxy"]
  PG --> GW[Gateway]
  PX --> GW
  SH["packages/shared<br/>types, wording, pure rules"] -.-> PG
  SH -.-> CL
```

State is held in server-rendered pages and component state; there is no global state library.

### Staff console (`web`, React + Vite)
- `shell/ConsoleShell.tsx` draws the frame; `shell/registry.ts` picks the module by role.
- `modules/admin`, `modules/trainer` (live, tests, results, topic opening), `modules/content`, `modules/coordinator`. Each declares its menu and routes.
- `lib/api.ts` holds tokens in `localStorage` and refreshes once on 401.
- `pages/` holds staff sign-in and profile, plus **old learner and public screens that should be removed**.

## 3. Backend architecture

### Gateway (`gateway/src`)
| File | Job |
|---|---|
| `index.js` | Health, `/v1`, authentication, proxy per service |
| `config.js` | Service list, public routes, role rules |
| `middleware/auth.js` | Verifies the token, blocks `/internal`, sets `x-user-*` |
| `limits.js` | Per-person and per-address rate limits |
| `v1/index.js` | The student app's API: cookies, consent check, calls to services, reply shaping |

### A service
```mermaid
flowchart LR
  R["Route (src/routes or topic files)"] --> V["Zod validation"]
  V --> RU["Pure rules (src/lib)"]
  RU --> DB["pg pool and transactions"]
  R --> IC["Calls to other services (/internal)"]
  M["migrations/ run at start"] --> DB
```

| Service | Owns | Notable design |
|---|---|---|
| auth | People, colleges, batches, codes, consent, audit | Hashed rotating refresh tokens; one-time codes |
| content | Roadmap, lessons, settings, patterns | Settings resolve app → company → batch → student; map checked for loops |
| author-editing | Content studio | State machine; authors cannot approve their own work |
| quizpractice | Practice, mistake book, drills | Answers saved one at a time under a per-student lock; offline packs |
| assessment | Baseline, tests, results | Server clock, one device, 30-second sweep for expired parts |
| live-classroom | Sessions and votes | Phones get "version changed" and read state; one instance only |
| analyticsprogress | Mastery, pace, reviews, plan, progress | Rules as pure functions driven by settings |

### Realtime
```mermaid
sequenceDiagram
  participant T as Trainer console
  participant L as live-classroom
  participant P as Phones
  P->>L: open event stream
  T->>L: show / close / reveal
  L-->>P: {"v": n}
  P->>L: read session
  L-->>P: what this student may see
  P->>L: vote
```

## 4. Offline design

| Piece | Behaviour |
|---|---|
| Service worker | Network first; falls back to saved lessons, Home, saved practice list and a running test page. Built files served from cache |
| Saved practice | A "pack" with questions **and answer keys** is stored on the phone so it can mark answers (a recorded choice) |
| Outbox | Answers, finishes, drills and lesson progress queue per student and send oldest first |
| Tests | Answers are held and accepted late only under server rules (up to 10 minutes) |
| Shared phone | Queue and saves are per student; sign-out clears them |
| Light mode | Pictures left out and fetched only on request |

## 5. Deployment architecture

### Today: one machine with Docker Compose
| File | Contains |
|---|---|
| `docker-compose.yml` | Two networks: `public`, and `private` marked internal |
| `compose/platform.yml` | auth, content, author-editing and databases |
| `compose/learning.yml` | quizpractice, assessment, live-classroom, analyticsprogress and databases |
| `compose/apps.yml` | web, web-admin, api-gateway |

17 containers, 7 named volumes. Published ports: 13000, 13001, 18080. `scripts/setup.sh` builds, starts, waits for health and seeds dummy data. Migrations run when a service starts. About 0.75 GB of memory was in use while idle.

### Suggested production shape (not built)
```mermaid
flowchart TB
  U[Users] --> LB["HTTPS load balancer<br/>no buffering of event streams"]
  LB --> W[Student app, 2+]
  LB --> AD[Console, static]
  W --> G[Gateway, 2+]
  AD --> G
  G --> SV[Services]
  SV --> PG[("Managed PostgreSQL<br/>backups, restore tests")]
  G --> RD[("Shared limit store")]
  SV --> N["SMS and email provider"]
  SV --> MON["Logs, metrics, alerts"]
```

Before it: shared rate-limit counts and live-class notices (Redis or PostgreSQL notify), real secrets, `OTP_DEV_MODE=false`, `COOKIE_SECURE=true`, public addresses in the URL settings, the gateway port closed to the internet, and reproducible image builds.
