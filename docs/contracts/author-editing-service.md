# author-editing-service contract: content studio (A-13..A-19)

Called through the gateway as `/api/author-editing/<path>`; only `content_author`, `content_reviewer` and `admin` (checked by the gateway and the service).

## Items
Five kinds: **question**, **misconception** (the mistake library), and the lesson kinds **concept_note**, **formula_card** (one formula each) and **solved_example** (spec section 18). Each lesson item has an `order` (its place among items of its kind in the topic).
Statuses: `draft → in_review → approved`, with `sent_back` (back to the writer) and `rejected` (final). Fields: topic (a roadmap topic id), version, data, flags, rights (`owned`, `licensed`, `reference_only`), source title and page, origin (`manual`, `excel`, `sample`).

## Rules
- **Nobody approves their own work** (RA-02): not the writer, and not whoever submitted it. A reviewer may edit an item in review and then approve it.
- Drafts may be unfinished. **Submitting and approving check completeness**: question text; 4 or 5 distinct options; one correct answer; every wrong option names an **approved** mistake or is a **careless slip** (MC-02); a worked solution. A misconception needs code, name, description, example and remedial lesson (MC-01). A **concept note** needs a heading and 20 to 1,500 characters of text; a recall question and its answer come together; a diagram must be a real PNG, JPEG or WebP of at most 300 KB (checked by its content; SVG is refused) with a description in words (LN-06). A **formula** needs the formula (LaTeX, braces matched), its meaning and an example. A **solved example** needs the problem, at least two steps and the step students fill in; the short answer, why-question and shortcut are optional. Failures: `422 ITEM_INVALID` with `errors: [{ field, message }]`.
- Warnings (`flags`, shown first in the review queue): no hint, correct option much longer than the others, no wrong option names a mistake, same wording already in the topic, and for imports anything that still needs fixing.
- **Reference-only** material cannot be approved (`422 REFERENCE_ONLY`), so it never reaches students (RA-03).
- Approved content is not edited: **New version** (`revise`) makes version n+1 a draft; students keep version n until n+1 is approved. Whoever starts a new version is its writer.
- A reviewer can **withdraw** content from students; a mistake that shown questions name cannot be withdrawn (`409 MISTAKE_IN_USE`). A mistake's code is fixed once approved.
- Every action is written to `item_history` (who, when, which version, note, data). The record stays when a draft is deleted.

## Publishing (A-19)
On approval the service publishes **inside the same transaction**: a question goes to quizpractice (`PUT /internal/questions/:itemId`), a mistake's name, description, example and remedial lesson to `PUT /internal/mistake-codes/:code` (all approved mistakes are also sent again when the service starts), a lesson item to content-service (`PUT /internal/lesson-items/:itemId`). If practice cannot be reached the approval is not kept (`503 PUBLISH_FAILED`). Earlier versions of a question are switched off, not changed, so past sessions still show what the student saw. **Assessment-pool** questions are stored but kept out of practice and sent to assessment-service (`PUT /internal/questions/:itemId`) for tests. An option without its own explanation shows the mistake's description to the student.

## Calls
| Call | What |
|---|---|
| `GET /items?type=&status=&topic=&mine=&search=&page=` | List |
| `GET /items/:id` | Item, history, `actions` this person may take, `approveRefusal`, `problems` still blocking it |
| `POST /items` `{ type, topicSlug, data, rights?, sourceTitle?, sourcePage? }` | New draft |
| `PUT /items/:id` | Change (writer while draft or sent back; reviewer while in review) |
| `POST /items/:id/submit \| approve \| send-back \| reject \| revise \| withdraw` | Workflow; `send-back`, `reject` and `withdraw` need a `note` |
| `DELETE /items/:id` | A draft that was never published |
| `GET /review-queue` (reviewer, admin) | In review: flagged first, then oldest |
| `GET /library` | Approved mistakes `{ code, title, description, topicSlug }` |
| `GET /stats`, `GET /history` | Home counts; change log across content (reviewer, admin) |
| `GET /import/template`, `POST /import` (multipart `file`, `rights?`, `sourceTitle?`) | Excel question bank |

## Reported problems (R-15, RA-04)
Practice sends reports to `POST /internal/reports` (internal key). One open report per student and question; a second one updates it.
- **3 different students** with an open report hide the question. A studio question is unpublished and, if it was approved, returns to the review queue flagged `REPORTED` (history: `reported`). A sample question is switched off.
- Reviewers and admins (console **Reported problems**):

| Call | What |
|---|---|
| `GET /reports` | Open reports grouped by question: hidden ones first, then the most reported |
| `POST /reports/:questionId/resolve` `{ action: dismiss \| switch_off }` | `dismiss` closes the reports (a hidden sample comes back); `switch_off` retires a sample. A hidden studio question is decided on the item instead (`409 DECIDE_ON_ITEM`), as is withdrawing a studio question |

Approving, rejecting or withdrawing an item closes its reports. `GET /stats` includes `reportedQuestions`.
**To confirm with CCC:** the figure of 3. Students are not told what was decided.

## Excel import (EX-10)
Columns: `section, topic, difficulty, question, option_a…option_e, answer, misconception_a…misconception_e, solution, hint, shortcut, data_set_id, exam_tag`; data blocks on a sheet named `DataSets` (`data_set_id, data`; this second-sheet layout is our assumption). `topic` is a code (`Q9`), id or name; `difficulty` Easy/Medium/Hard (blank = Easy); a wrong option's misconception is a code, or `careless`.
Required: topic, question, option_a to option_d, answer. Rows missing them, with an invalid answer, an unknown topic or data set, or repeating existing wording are **skipped and listed by row number**. The rest enter the review queue; anything still incomplete (for example an unknown mistake code) is flagged and blocks approval until fixed. At most 2,000 rows and 10 MB.

## Not built yet
Maths notation and images inside **questions** (lessons have both); source library and licence end dates (A-20); question templates (A-21); AI drafting (A-25); contrast questions on mistakes; reports from lesson items and tests, or by trainers; question statistics.

## Tests
`npm run test:unit` (rules and Excel reader; runs inside the service container) and `npm run test:e2e` (the whole flow through the gateway with temporary author and reviewer accounts, including a student practising the result; cleans up). Problem reports are tested by `quizpractice-service/e2e/reports.e2e.js`.
