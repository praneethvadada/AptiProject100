# Starting an AI assistant on this project

Open the project folder in Claude Code (or another coding assistant), then paste the prompt below. If you have the specification PDF and the wireframes folder, give the assistant their paths where shown.

```text
I am taking over this project from its previous developer. It is the NEBRIQO aptitude learning app for CCC.

Specification PDF: <path to Aptitude_Learning_App_Functional_Specification_CCC.pdf, or "I do not have it">
Wireframes folder: <path to NEBRIQO_Screens_v2, or "I do not have it">

Do this first, and do not change any code yet:
1. Read CLAUDE.md, HANDOVER.md, docs/STATUS.md and Tasks.md. Read the contract files in docs/contracts when a task needs them.
2. Check that Docker and Node 22+ are available, then run ./scripts/setup.sh and ./scripts/test-all.sh. Tell me plainly what passed and what failed.
3. Tell me, in simple words: what the app does today for each role, what is missing, and anything in the documents that does not match the code.
4. Recommend which task from section 9 of HANDOVER.md to do first, say what "done" will mean for it, and list any decision you need from me.

How I want you to work after that:
- One task at a time. Start only when I say so. When it is finished, tell me what you verified and what you did not, then propose the next one.
- Follow the wireframes and the existing UI components. Keep wording plain.
- Write tests, check screens at phone size, and update the contract files and Tasks.md.
- Do not commit or push unless I ask. Ask before deleting any data.
- Never invent requirements. If the specification does not say, tell me your choice and note it under "To confirm with CCC".
```

## For a single task later

```text
Do task <number> from Tasks.md (for example R-23). First read its requirement in the specification, the matching wireframes and the contract files it touches. Tell me your short plan and any question, then build it, test it, check the screens, update the documents, and report what is verified and what is not.
```
