# Project documentation

Generated 29 November 2026 from commit `8839fea` plus the uncommitted projector-view changes. No existing project file was changed.

**Start with [index.html](index.html)**, the interactive showcase. Open it in a browser; it works without a connection when kept next to `screenshots/`.

| File | Contents |
|---|---|
| [01-PROJECT-OVERVIEW.md](01-PROJECT-OVERVIEW.md) | Purpose, stack, roles, modules, use cases |
| [02-ARCHITECTURE.md](02-ARCHITECTURE.md) | System, frontend, backend, offline and deployment diagrams |
| [03-DATABASE.md](03-DATABASE.md) | ER diagrams and tables, from the running databases |
| [04-API-REFERENCE.md](04-API-REFERENCE.md) | Every route with guard and source line |
| [05-AUTH-AND-ROLES.md](05-AUTH-AND-ROLES.md) | Sign-in flows and permissions |
| [06-MODULES.md](06-MODULES.md) | Each module and its rules |
| [07-USER-JOURNEYS.md](07-USER-JOURNEYS.md) | Journey diagrams |
| [08-SCREENS.md](08-SCREENS.md) | Screenshots with explanations |
| [09-FRONTEND-API-MAP.md](09-FRONTEND-API-MAP.md) | Which file calls which API |
| [10-TECHNICAL-AUDIT.md](10-TECHNICAL-AUDIT.md) | **Internal.** Tests, security, defects, status, debt |
| [11-PRESENTATION.md](11-PRESENTATION.md) | How to present it |
| `screenshots/` | Real captures of the running app |
| `evidence/` | Test counts, probe and load results, database schema |

Diagrams in the Markdown files are Mermaid: they show on GitHub and in editors with Mermaid support.

## Before sharing
- Keep `10-TECHNICAL-AUDIT.md` and `evidence/` inside the team.
- Screenshots follow CCC wireframes and show the CCC logo; check permission before sending them outside.
- Screenshots contain only dummy accounts, numbers and codes from a throwaway database.

## Limits of this documentation
Headless Chrome on one laptop; no real phones, projector, network or message provider. Dependency vulnerabilities were not scanned. Generated route and call lists are found by text search, so calls assembled at run time may be missing.
