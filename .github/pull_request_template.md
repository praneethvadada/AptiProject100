## What and why
<!-- One feature per PR. Link the task id from Tasks.md, e.g. A-03 -->

Task: <!-- A-xx / R-xx -->

## Checklist (definition of done)
- [ ] Works through the gateway in Docker (`docker compose up --build`)
- [ ] Contract doc updated (`docs/contracts/<service>.md`) if an endpoint changed
- [ ] Migration included (additive, numbered; no edits to applied ones)
- [ ] Tests cover the rules, not only the happy path
- [ ] Seed / dummy data updated if needed
- [ ] Role permission and batch scope checked
- [ ] Works on phone and desktop (if UI)
- [ ] No secrets committed

## Touches the other person's area?
<!-- contracts, _shared, gateway, compose: the other person must review -->
