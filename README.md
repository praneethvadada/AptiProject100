# NEBRIQO aptitude app (AptiProject100)

College aptitude learning and practice for CCC. A public API gateway in front of seven private services, each with its own PostgreSQL, plus a student app and a staff console.

**New here? Read [HANDOVER.md](HANDOVER.md).** What is built and pending: [docs/STATUS.md](docs/STATUS.md). Tasks: [Tasks.md](Tasks.md).

## Run

Needs Docker and Node.js 22 or newer.

```bash
./scripts/setup.sh
```

| App | Address |
|---|---|
| Student app (`frontend/`, Next.js) | http://localhost:13000 |
| Staff console (`web/`, React) | http://localhost:13001/staff-login |
| API gateway health | http://localhost:18080/health/services |

```bash
./scripts/test-all.sh
```

## Services

| Service | Folder | Private port | Database | Gateway prefix |
|---|---|---|---|---|
| API gateway (public) | `gateway` | 8080 (host 18080) | none | `/api/...` and `/v1` |
| Auth | `services/auth-service` | 4001 | auth_db | `/api/auth` |
| Content | `services/content-service` | 4002 | content_db | `/api/content` |
| Author editing | `services/author-editing-service` | 4003 | author_editing_db | `/api/author-editing` |
| Quiz practice | `services/quizpractice-service` | 4004 | quizpractice_db | `/api/quizpractice` |
| Assessment | `services/assessment-service` | 4005 | assessment_db | `/api/assessment` |
| Live classroom | `services/live-classroom-service` | 4006 | live_classroom_db | `/api/live-classroom` |
| Analytics and progress | `services/analyticsprogress-service` | 4007 | analyticsprogress_db | `/api/analyticsprogress` |

Only the gateway and the two web apps publish ports. Each service's database migrations run when it starts.

How requests are trusted, the folder map, everyday commands and known traps are in [HANDOVER.md](HANDOVER.md). Each service's calls and rules are in [docs/contracts/](docs/contracts/).
