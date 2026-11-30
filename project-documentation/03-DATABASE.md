# Database

Read from the running PostgreSQL 17 databases of a fresh setup (throwaway copy), not from the migration files alone. Each service owns one database; no service reads another’s tables.

| Database | Tables | Applied migrations |
|---|---|---|
| auth_db | 15 | 10 |
| content_db | 10 | 8 |
| author_editing_db | 3 | 6 |
| quizpractice_db | 7 | 9 |
| assessment_db | 8 | 8 |
| live_classroom_db | 4 | 2 |
| analyticsprogress_db | 15 | 9 |
| **Total** | **62** | **52** |

## Links between databases

These are identifiers copied across services. PostgreSQL cannot enforce them: deleting a user in auth leaves rows elsewhere.

```mermaid
flowchart LR
  AUTH[(auth: users, batches)]
  CONTENT[(content: topics, settings)]
  STUDIO[(author-editing: content_items)]
  QUIZ[(quizpractice)]
  ASSESS[(assessment)]
  LIVE[(live-classroom)]
  PROG[(analyticsprogress)]
  AUTH -- user_id --> QUIZ
  AUTH -- user_id --> ASSESS
  AUTH -- "user_id, batch_id" --> LIVE
  AUTH -- "user_id, batch_id" --> PROG
  AUTH -- "batch_id" --> ASSESS
  CONTENT -- topic_slug --> QUIZ
  CONTENT -- topic_slug --> ASSESS
  CONTENT -- topic_slug --> PROG
  CONTENT -- topic_slug --> STUDIO
  STUDIO -- "approved questions (external_id)" --> QUIZ
  STUDIO -- "assessment questions (external_id)" --> ASSESS
  STUDIO -- "lesson items (external_id)" --> CONTENT
  QUIZ -- "question copies" --> LIVE
  QUIZ -- "finished sessions" --> PROG
```

## auth_db

```mermaid
erDiagram
  audit_log {
    bigint id PK
    timestamptz at
    uuid actor_id
    text actor_name
    text actor_role
    text action
    text entity_type
    text entity_id
    text method
    text path
    integer status
    jsonb details
  }
  batch_trainers {
    uuid batch_id PK, FK
    uuid user_id PK, FK
    timestamptz assigned_at
  }
  batches {
    uuid id PK
    uuid college_id FK
    text name
    text code
    integer programme_weeks
    numeric_4_1 hours_per_week
    date starts_on
    date ends_on
    jsonb settings
    boolean active
    timestamptz created_at
    timestamptz updated_at
  }
  branches {
    uuid id PK
    uuid college_id FK
    text name
    text code
    timestamptz created_at
    timestamptz updated_at
  }
  colleges {
    uuid id PK
    text name
    text code
    timestamptz created_at
    timestamptz updated_at
    text email_domains
  }
  enquiries {
    uuid id PK
    text name
    text organisation
    text mobile
    text learners
    text message
    timestamptz created_at
  }
  guardian_consents {
    uuid id PK
    uuid learner_id FK
    text guardian_mobile
    text token_hash
    text status
    timestamptz expires_at
    timestamptz responded_at
    timestamptz created_at
  }
  join_codes {
    uuid id PK
    text code
    text label
    text programme
    uuid college_id FK
    uuid branch_id FK
    date valid_until
    integer capacity
    boolean requires_registration
    text goal_segment
    text goal_name
    boolean active
    timestamptz created_at
    timestamptz updated_at
    integer grace_days
    uuid batch_id FK
  }
  login_failures {
    bigint id PK
    text account
    text address
    timestamptz at
  }
  master_students {
    uuid id PK
    uuid college_id FK
    uuid branch_id FK
    text roll_number
    text full_name
    text email
    text phone
    timestamptz created_at
    timestamptz updated_at
    uuid batch_id FK
  }
  memberships {
    uuid id PK
    uuid user_id FK
    uuid join_code_id FK
    text registration_number
    timestamptz joined_at
    boolean notice_seen
  }
  otp_codes {
    uuid id PK
    text channel
    text target
    text code_hash
    timestamptz expires_at
    integer attempts
    timestamptz consumed_at
    timestamptz created_at
  }
  refresh_tokens {
    uuid id PK
    uuid user_id FK
    text token_hash
    timestamptz expires_at
    timestamptz revoked_at
    timestamptz created_at
  }
  roles {
    text key PK
    text label
    boolean self_signup
    boolean admin_creatable
  }
  users {
    uuid id PK
    text role FK
    text email
    text password_hash
    text full_name
    text phone
    text status
    boolean must_change_password
    uuid master_student_id FK
    uuid created_by
    timestamptz last_login_at
    timestamptz created_at
    timestamptz updated_at
    text mobile
    date dob
    text segment
    text goal
    date exam_date
    integer hours_per_week
    text guardian_mobile
    text consent_status
    timestamptz onboarded_at
    text class_or_year
    text institution_text
    uuid batch_id FK
    jsonb pending_join
  }
  batches ||--o{ batch_trainers : "batch_id"
  users ||--o{ batch_trainers : "user_id"
  colleges ||--o{ batches : "college_id"
  colleges ||--o{ branches : "college_id"
  users ||--o{ guardian_consents : "learner_id"
  batches ||--o{ join_codes : "batch_id"
  branches ||--o{ join_codes : "branch_id"
  colleges ||--o{ join_codes : "college_id"
  batches ||--o{ master_students : "batch_id"
  branches ||--o{ master_students : "branch_id, college_id"
  join_codes ||--o{ memberships : "join_code_id"
  users ||--o{ memberships : "user_id"
  users ||--o{ refresh_tokens : "user_id"
  batches ||--o{ users : "batch_id"
  master_students ||--o{ users : "master_student_id"
  roles ||--o{ users : "role"
```

| Table | Holds | Columns | Foreign keys |
|---|---|---|---|
| `audit_log` | Admin changes in auth-service | id, at, actor_id, actor_name, actor_role, action, entity_type, entity_id, method, path, status, details | - |
| `batch_trainers` | Which trainers teach which batch | batch_id, user_id, assigned_at | batch_id → batches; user_id → users |
| `batches` | Teaching groups: programme weeks, hours, dates | id, college_id, name, code, programme_weeks, hours_per_week, starts_on, ends_on, settings, active, created_at, updated_at | college_id → colleges |
| `branches` | Branches or sections of a college | id, college_id, name, code, created_at, updated_at | college_id → colleges |
| `colleges` | Institutions, with allowed email domains | id, name, code, created_at, updated_at, email_domains | - |
| `enquiries` | Institution enquiry form | id, name, organisation, mobile, learners, message, created_at | - |
| `guardian_consents` | Requests to a guardian (hashed link token) | id, learner_id, guardian_mobile, token_hash, status, expires_at, responded_at, created_at | learner_id → users |
| `join_codes` | Codes that give a place: capacity, validity, batch | id, code, label, programme, college_id, branch_id, valid_until, capacity, requires_registration, goal_segment, goal_name, active, created_at, updated_at, grace_days, batch_id | batch_id → batches; branch_id → branches; college_id → colleges |
| `login_failures` | Wrong password attempts for lockout | id, account, address, at | - |
| `master_students` | College roll list a student is matched against | id, college_id, branch_id, roll_number, full_name, email, phone, created_at, updated_at, batch_id | batch_id → batches; branch_id, college_id → branches |
| `memberships` | A user’s place taken with a join code | id, user_id, join_code_id, registration_number, joined_at, notice_seen | join_code_id → join_codes; user_id → users |
| `otp_codes` | Hashed one-time codes with attempts and expiry | id, channel, target, code_hash, expires_at, attempts, consumed_at, created_at | - |
| `refresh_tokens` | Hashed refresh tokens, rotated on use | id, user_id, token_hash, expires_at, revoked_at, created_at | user_id → users |
| `roles` | The six roles and who may create them | key, label, self_signup, admin_creatable | - |
| `users` | Every person: role, contact, status, goal, consent state | id, role, email, password_hash, full_name, phone, status, must_change_password, master_student_id, created_by, last_login_at, created_at, updated_at, mobile, dob, segment, goal, exam_date, hours_per_week, guardian_mobile, consent_status, onboarded_at, class_or_year, institution_text, batch_id, pending_join | batch_id → batches; master_student_id → master_students; role → roles |

## content_db

```mermaid
erDiagram
  company_pattern_sections {
    text company_code PK, FK
    integer position PK
    text name
    integer questions
    text track_codes
  }
  company_patterns {
    text code PK
    text name
    integer seconds_per_question
    boolean active
    text notes
    integer position
    timestamptz updated_at
  }
  lesson_chunks {
    text topic_slug PK, FK
    integer position PK
    text key
    text title
    jsonb blocks
  }
  lesson_items {
    text external_id PK
    text kind
    text topic_slug FK
    integer version
    integer position
    jsonb data
    timestamptz updated_at
  }
  roadmap_phases {
    integer position PK
    text name
    integer from_week
    integer to_week
  }
  settings_history {
    bigint id PK
    timestamptz at
    text by_user
    text level
    text scope_id
    text key
    jsonb old_value
    jsonb new_value
  }
  settings_overrides {
    text level PK
    text scope_id PK
    text key PK
    jsonb value
    text updated_by
    timestamptz updated_at
  }
  topic_prereqs {
    text topic_slug PK, FK
    text prereq_slug PK, FK
  }
  topics {
    text slug PK
    text name
    text subject
    integer week
    integer position
    integer target_seconds
    text status
    jsonb outline
    timestamptz created_at
    text code
    text track_code FK
    timestamptz updated_at
    text fluency_target
  }
  tracks {
    text code PK
    text name
    integer position
  }
  company_patterns ||--o{ company_pattern_sections : "company_code"
  topics ||--o{ lesson_chunks : "topic_slug"
  topics ||--o{ lesson_items : "topic_slug"
  topics ||--o{ topic_prereqs : "prereq_slug"
  topics ||--o{ topic_prereqs : "topic_slug"
  tracks ||--o{ topics : "track_code"
```

| Table | Holds | Columns | Foreign keys |
|---|---|---|---|
| `company_pattern_sections` | Sections of each pattern | company_code, position, name, questions, track_codes | company_code → company_patterns |
| `company_patterns` | Recruiter test patterns | code, name, seconds_per_question, active, notes, position, updated_at | - |
| `lesson_chunks` | Built-in lesson parts | topic_slug, position, key, title, blocks | topic_slug → topics |
| `lesson_items` | Lesson items published from the studio | external_id, kind, topic_slug, version, position, data, updated_at | topic_slug → topics |
| `roadmap_phases` | Week ranges of the programme | position, name, from_week, to_week | - |
| `settings_history` | Who changed which setting | id, at, by_user, level, scope_id, key, old_value, new_value | - |
| `settings_overrides` | Settings at app, company, batch or student level | level, scope_id, key, value, updated_by, updated_at | - |
| `topic_prereqs` | Which topic needs which | topic_slug, prereq_slug | prereq_slug → topics; topic_slug → topics |
| `topics` | The 78 roadmap topics | slug, name, subject, week, position, target_seconds, status, outline, created_at, code, track_code, updated_at, fluency_target | track_code → tracks |
| `tracks` | Six subject tracks | code, name, position | - |

## author_editing_db

```mermaid
erDiagram
  content_items {
    uuid id PK
    text type
    text topic_slug
    text status
    integer version
    jsonb data
    jsonb flags
    text rights
    text source_title
    text source_page
    text origin
    text created_by
    text created_by_role
    text updated_by
    text submitted_by
    timestamptz submitted_at
    text reviewed_by
    timestamptz reviewed_at
    text review_note
    integer published_version
    jsonb published_data
    timestamptz published_at
    timestamptz created_at
    timestamptz updated_at
  }
  item_history {
    bigint id PK
    uuid item_id
    timestamptz at
    text by_user
    text by_role
    text action
    integer version
    text note
    jsonb data
  }
  question_reports {
    bigint id PK
    uuid question_id
    uuid external_id
    text topic_slug
    text stem
    jsonb options
    text correct_key
    text reporter_id
    text reason
    text note
    timestamptz created_at
    boolean pulled
    text status
    text resolution
    text resolved_by
    timestamptz resolved_at
  }
```

| Table | Holds | Columns | Foreign keys |
|---|---|---|---|
| `content_items` | Draft to approved questions, mistakes and lesson items | id, type, topic_slug, status, version, data, flags, rights, source_title, source_page, origin, created_by, created_by_role, updated_by, submitted_by, submitted_at, reviewed_by, reviewed_at, review_note, published_version, published_data, published_at, created_at, updated_at | - |
| `item_history` | Every action on an item | id, item_id, at, by_user, by_role, action, version, note, data | - |
| `question_reports` | Problems students report | id, question_id, external_id, topic_slug, stem, options, correct_key, reporter_id, reason, note, created_at, pulled, status, resolution, resolved_by, resolved_at | - |

## quizpractice_db

```mermaid
erDiagram
  drill_runs {
    uuid id PK
    uuid user_id
    text kind
    text skill
    jsonb items
    timestamptz started_at
    timestamptz finished_at
    integer correct
    integer answered
    integer seconds
    jsonb result
  }
  mistake_book {
    uuid user_id PK
    uuid question_id PK, FK
    text topic_slug
    text mistake_code
    integer times_wrong
    integer step
    date due_on
    timestamptz last_wrong_at
    timestamptz cleared_at
  }
  mistake_codes {
    text code PK
    text title
    text description
    text example
    text remedial
  }
  practice_sessions {
    uuid id PK
    uuid user_id
    text topic_slug
    text pace
    integer target_seconds
    integer limit_seconds
    uuid question_ids
    timestamptz started_at
    timestamptz completed_at
    jsonb result
    text kind
    jsonb plan
  }
  questions {
    uuid id PK
    text topic_slug
    text stem
    jsonb options
    text correct_key
    text shortcut
    integer level
    boolean active
    timestamptz created_at
    text hint
    text solution
    text source
    text external_id
    integer external_version
  }
  remedials {
    uuid id PK
    uuid user_id
    text code
    text topic_slug
    text status
    integer streak
    timestamptz opened_at
    timestamptz cleared_at
  }
  session_answers {
    uuid session_id PK, FK
    uuid question_id PK, FK
    integer question_no
    text option_key
    boolean correct
    boolean sure
    integer seconds
    text mistake_code
    timestamptz created_at
  }
  questions ||--o{ mistake_book : "question_id"
  questions ||--o{ session_answers : "question_id"
  practice_sessions ||--o{ session_answers : "session_id"
```

| Table | Holds | Columns | Foreign keys |
|---|---|---|---|
| `drill_runs` | Speed drill rounds | id, user_id, kind, skill, items, started_at, finished_at, correct, answered, seconds, result | - |
| `mistake_book` | Questions to bring back, with due date | user_id, question_id, topic_slug, mistake_code, times_wrong, step, due_on, last_wrong_at, cleared_at | question_id → questions |
| `mistake_codes` | Named mistakes behind wrong options | code, title, description, example, remedial | - |
| `practice_sessions` | A practice round and its result | id, user_id, topic_slug, pace, target_seconds, limit_seconds, question_ids, started_at, completed_at, result, kind, plan | - |
| `questions` | Practice question pool | id, topic_slug, stem, options, correct_key, shortcut, level, active, created_at, hint, solution, source, external_id, external_version | - |
| `remedials` | Remedial work opened by a repeated mistake | id, user_id, code, topic_slug, status, streak, opened_at, cleared_at | - |
| `session_answers` | One answer with confidence, time and mistake | session_id, question_id, question_no, option_key, correct, sure, seconds, mistake_code, created_at | question_id → questions; session_id → practice_sessions |

## assessment_db

```mermaid
erDiagram
  attempt_answers {
    uuid attempt_id PK, FK
    uuid question_id PK, FK
    integer stage
    text option_key
    boolean flagged
    integer seconds
    bigint client_at
    timestamptz updated_at
  }
  attempt_events {
    uuid attempt_id PK, FK
    uuid event_id PK
    text kind
    timestamptz at
    integer seconds
  }
  attempt_parts {
    uuid attempt_id PK, FK
    integer stage PK
    uuid question_ids
    integer seconds_allowed
    timestamptz started_at
    timestamptz deadline_at
    timestamptz submitted_at
    text submitted_how
  }
  attempts {
    uuid id PK
    uuid user_id
    text kind
    text status
    text device_id
    timestamptz device_seen_at
    timestamptz created_at
    timestamptz finished_at
    jsonb result
    uuid test_id FK
    timestamptz closes_at
    integer attempt_no
  }
  questions {
    uuid id PK
    text ref
    text external_id
    integer external_version
    text section
    text topic_code
    text topic_slug
    integer level
    text stem
    jsonb options
    text correct_key
    text solution
    jsonb context
    text set_id
    integer set_pos
    text source
    boolean active
    timestamptz created_at
  }
  test_forms {
    uuid test_id PK, FK
    uuid user_id PK
    jsonb sections
    timestamptz created_at
    integer attempt_no PK
  }
  test_openings {
    uuid id PK
    uuid test_id FK
    uuid batch_id
    timestamptz opens_at
    timestamptz closes_at
    uuid created_by
    timestamptz created_at
    timestamptz withdrawn_at
    integer attempts
  }
  tests {
    uuid id PK
    text type
    text title
    text status
    text timing
    integer minutes
    numeric_4_3 negative
    jsonb sections
    jsonb slots
    jsonb meta
    uuid created_by
    timestamptz created_at
    timestamptz updated_at
    timestamptz published_at
  }
  attempts ||--o{ attempt_answers : "attempt_id"
  questions ||--o{ attempt_answers : "question_id"
  attempts ||--o{ attempt_events : "attempt_id"
  attempts ||--o{ attempt_parts : "attempt_id"
  tests ||--o{ attempts : "test_id"
  tests ||--o{ test_forms : "test_id"
  tests ||--o{ test_openings : "test_id"
```

| Table | Holds | Columns | Foreign keys |
|---|---|---|---|
| `attempt_answers` | Saved answers | attempt_id, question_id, stage, option_key, flagged, seconds, client_at, updated_at | attempt_id → attempts; question_id → questions |
| `attempt_events` | Screen or full-screen leaving | attempt_id, event_id, kind, at, seconds | attempt_id → attempts |
| `attempt_parts` | Timed parts with server deadlines | attempt_id, stage, question_ids, seconds_allowed, started_at, deadline_at, submitted_at, submitted_how | attempt_id → attempts |
| `attempts` | A student’s sitting | id, user_id, kind, status, device_id, device_seen_at, created_at, finished_at, result, test_id, closes_at, attempt_no | test_id → tests |
| `questions` | Assessment-only question pool | id, ref, external_id, external_version, section, topic_code, topic_slug, level, stem, options, correct_key, solution, context, set_id, set_pos, source, active, created_at | - |
| `test_forms` | Each student’s paper | test_id, user_id, sections, created_at, attempt_no | test_id → tests |
| `test_openings` | Schedule: batch, window, attempts | id, test_id, batch_id, opens_at, closes_at, created_by, created_at, withdrawn_at, attempts | test_id → tests |
| `tests` | Baseline-style and staff tests | id, type, title, status, timing, minutes, negative, sections, slots, meta, created_by, created_at, updated_at, published_at | - |

## live_classroom_db

```mermaid
erDiagram
  participants {
    uuid session_id PK, FK
    uuid user_id PK
    text name
    text roll_number
    timestamptz joined_at
    integer missed
    integer joined_during
    timestamptz seen_at
  }
  session_questions {
    uuid session_id PK, FK
    integer no PK
    uuid question_id
    text topic_slug
    integer level
    text stem
    jsonb options
    text correct_key
    timestamptz shown_at
    timestamptz revealed_at
  }
  sessions {
    uuid id PK
    text code
    uuid batch_id
    text batch_name
    uuid trainer_id
    text trainer_name
    text title
    text status
    text stage
    integer current_no
    timestamptz closes_at
    integer version
    timestamptz trainer_seen_at
    timestamptz created_at
    timestamptz ended_at
  }
  votes {
    uuid session_id PK, FK
    integer no PK, FK
    integer round PK
    uuid user_id PK, FK
    text option_key
    timestamptz answered_at
  }
  sessions ||--o{ participants : "session_id"
  sessions ||--o{ session_questions : "session_id"
  session_questions ||--o{ votes : "session_id, no"
  participants ||--o{ votes : "session_id, user_id"
```

| Table | Holds | Columns | Foreign keys |
|---|---|---|---|
| `participants` | Students who joined | session_id, user_id, name, roll_number, joined_at, missed, joined_during, seen_at | session_id → sessions |
| `session_questions` | Questions copied into the session | session_id, no, question_id, topic_slug, level, stem, options, correct_key, shown_at, revealed_at | session_id → sessions |
| `sessions` | A live class: code, stage, current question | id, code, batch_id, batch_name, trainer_id, trainer_name, title, status, stage, current_no, closes_at, version, trainer_seen_at, created_at, ended_at | - |
| `votes` | One vote per student, question and round | session_id, no, round, user_id, option_key, answered_at | session_id, no → session_questions; session_id, user_id → participants |

## analyticsprogress_db

```mermaid
erDiagram
  activity {
    uuid user_id PK
    date day PK
    text kind PK
    text topic_slug PK
    integer n
  }
  answer_log {
    bigint id PK
    uuid user_id
    text topic_slug
    uuid session_id
    integer question_no
    boolean correct
    boolean sure
    integer seconds
    text mistake_code
    text mistake_title
    timestamptz created_at
    text pace
    integer level
    text session_kind
  }
  daily_plans {
    uuid user_id PK
    date day PK
    text topic_slug
    integer lesson_from
    timestamptz created_at
    text warmup_focus
  }
  pace_changes {
    bigint id PK
    uuid user_id
    text topic_slug
    text from_stage
    text to_stage
    text kind
    uuid changed_by
    text reason
    timestamptz created_at
  }
  plans {
    uuid user_id PK
    timestamptz built_at
    date start_date
    boolean skip_foundations
    timestamptz baseline_at
    jsonb placement
    jsonb modes
  }
  retention_checks {
    uuid user_id PK
    text topic_slug PK
    integer review_day PK
    uuid session_id
    timestamptz passed_at
  }
  streaks {
    uuid user_id PK
    integer current
    integer longest
    date last_day
  }
  topic_openings {
    bigint id PK
    text topic_slug
    text scope
    text scope_id
    text batch_id
    text reason
    text opened_by
    text opened_by_role
    timestamptz opened_at
    timestamptz revoked_at
    text revoked_by
    text revoke_reason
  }
  topic_pace {
    uuid user_id PK
    text topic_slug PK
    text stage
    timestamptz stage_since
    timestamptz updated_at
  }
  topic_progress {
    uuid user_id PK
    text topic_slug PK
    text status
    integer lesson_chunks_viewed
    boolean lesson_completed
    integer answers_total
    integer answers_correct
    timestamptz updated_at
    timestamptz mastered_at
    timestamptz demoted_at
    timestamptz tested_out_at
  }
  topic_reviews {
    uuid user_id PK
    text topic_slug PK
    integer step
    date due_on
    date last_review_on
    boolean last_passed
    integer reviews_done
    timestamptz created_at
  }
  v1_bookmarks {
    uuid user_id PK
    text topic_id PK
    integer part_order PK
    text note
    timestamptz updated_at
  }
  v1_lesson_progress {
    uuid user_id PK
    text topic_id PK
    integer last_chunk_order
    timestamptz completed_at
  }
  v1_notify {
    uuid user_id PK
    text topic_id PK
    timestamptz created_at
  }
  v1_topic_starts {
    uuid user_id PK
    text topic_id PK
    timestamptz started_at
  }
```

| Table | Holds | Columns | Foreign keys |
|---|---|---|---|
| `activity` | Daily activity | user_id, day, kind, topic_slug, n | - |
| `answer_log` | Answers copied from practice | id, user_id, topic_slug, session_id, question_no, correct, sure, seconds, mistake_code, mistake_title, created_at, pace, level, session_kind | - |
| `daily_plans` | Today’s plan | user_id, day, topic_slug, lesson_from, created_at, warmup_focus | - |
| `pace_changes` | Automatic and trainer pace changes | id, user_id, topic_slug, from_stage, to_stage, kind, changed_by, reason, created_at | - |
| `plans` | Placement and study plan | user_id, built_at, start_date, skip_foundations, baseline_at, placement, modes | - |
| `retention_checks` | Reviews passed toward Retained | user_id, topic_slug, review_day, session_id, passed_at | - |
| `streaks` | Streaks | user_id, current, longest, last_day | - |
| `topic_openings` | Topics opened early by staff | id, topic_slug, scope, scope_id, batch_id, reason, opened_by, opened_by_role, opened_at, revoked_at, revoked_by, revoke_reason | - |
| `topic_pace` | Pace stage | user_id, topic_slug, stage, stage_since, updated_at | - |
| `topic_progress` | Level of each student in each topic | user_id, topic_slug, status, lesson_chunks_viewed, lesson_completed, answers_total, answers_correct, updated_at, mastered_at, demoted_at, tested_out_at | - |
| `topic_reviews` | Spaced review schedule | user_id, topic_slug, step, due_on, last_review_on, last_passed, reviews_done, created_at | - |
| `v1_bookmarks` | Bookmarks and notes | user_id, topic_id, part_order, note, updated_at | - |
| `v1_lesson_progress` | Lesson position | user_id, topic_id, last_chunk_order, completed_at | - |
| `v1_notify` | “Tell me when ready” | user_id, topic_id, created_at | - |
| `v1_topic_starts` | Topics started (free plan limit) | user_id, topic_id, started_at | - |

## Observations

- Foreign key columns with no index that starts with them: auth `join_codes` (batch_id, branch_id, college_id), `memberships` (join_code_id); content `topic_prereqs` (prereq_slug), `topics` (track_code); quizpractice `mistake_book` and `session_answers` (question_id); assessment `attempt_answers` (question_id). Harmless at today’s size; check with real data.
- Cross-service rows (user and batch ids) have no clean-up when a person is deleted. This matters for erasure requests (task A-26).
- Full column types, constraints and indexes: `evidence/schema/`.
