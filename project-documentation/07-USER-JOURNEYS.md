# User journeys

Each was walked on the running app. Screenshot numbers refer to [08-SCREENS.md](08-SCREENS.md).

## Setting up a college (administrator)
```mermaid
flowchart LR
  A[College and branch] --> B[Upload roll list] --> C[Create batch] --> D[Assign trainer] --> E[Create join code] --> F[Share code with students]
```
Screens c42 to c46, c57, c58. Here the setup script did these through the same API.

## A student's first week
```mermaid
flowchart LR
  J[Join with code] --> H[Home] --> BL[Baseline, 2 parts] --> R[Result and placement] --> P[Build plan] --> T[Today's plan]
  T --> LE[Lesson parts] --> PR[Practice] --> RS[Results] --> MB[Mistake book] --> T
```
Screens s64, s65, s12, s24 to s44.

## Under 18
```mermaid
sequenceDiagram
  participant L as Learner
  participant App
  participant G as Guardian
  L->>App: code, roll number, birth date
  App->>L: ask a guardian
  L->>App: guardian's number
  App->>G: link
  G->>App: read, confirm adult, enter own code, agree
  App->>L: access opens
  G->>App: later, withdraw
  App->>L: access paused
```
Screens s66 to s79.

## A live class
```mermaid
sequenceDiagram
  participant T as Trainer
  participant Pr as Projector
  participant S as Student
  T->>Pr: open session, show code and QR
  S->>T: join with code
  T->>S: show question (Page Down)
  S->>T: vote
  T->>Pr: close voting
  T->>Pr: show result
  Pr-->>S: answer appears on phones
  T->>T: end session
```
Screens c07 to c16, s47 to s50.

## A scheduled test
```mermaid
flowchart LR
  A[Trainer drafts] --> B[Sample paper] --> C[Publish] --> D[Schedule for batch] --> E[Student sees it] --> F[Takes timed sections] --> G[Score and topics to work on]
  G --> H[Solutions after window closes]
  F --> I[Batch ranks, heat map, Excel]
```
Screens c17 to c25, s51 to s56b.

## Content from writer to student
```mermaid
flowchart LR
  W[Author writes] --> V{Checks pass?}
  V -- no --> W
  V -- yes --> Q[Review queue] --> R{Reviewer}
  R -- send back --> W
  R -- approve --> PUB[Published to practice, tests or lessons]
  PUB --> REP[Students report problems] --> Q2[Reviewer resolves]
```
Screens c33 to c40.

## Without a connection
```mermaid
flowchart LR
  A[Online: save lesson and today's practice] --> B[Connection lost] --> C[Open saved items] --> D[Answers marked and queued] --> E[Connection back] --> F[Queue sent]
```
Screens s57 to s63.
