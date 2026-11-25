# Service contracts

One file per service: `docs/contracts/<service>.md`, written by the **owner of that service** (see `Tasks.md`, section 1).
The other person builds against this file, using fake data that follows it, until the real service lands.

Each file lists: endpoint, who may call it, request, response, errors, one example.
A breaking change means a new version (`/internal/v2/...`) next to the old one, never an edit in place.

Shared agreements (Sprint 0): `roles.md` (roles, permissions, batch scope) and `content-formats.md` (Topic, Chunk, Question, ...).
