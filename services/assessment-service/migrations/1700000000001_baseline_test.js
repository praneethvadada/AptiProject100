/* R-06 baseline test (spec 8, BT-01/02/04): the assessment question pool, one attempt per student in two timed parts,
 * and answers saved one by one so that nothing is lost when a connection drops. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE questions (
      id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      ref              text UNIQUE,                    -- sample questions
      external_id      text,                           -- content studio item
      external_version int,
      section          text NOT NULL,
      topic_code       text NOT NULL,
      topic_slug       text NOT NULL,
      level            int  NOT NULL CHECK (level BETWEEN 1 AND 3),
      stem             text NOT NULL,
      options          jsonb NOT NULL,
      correct_key      text NOT NULL,
      solution         text,
      context          jsonb,                          -- a passage or data table shown above the question
      set_id           text,                           -- questions that must be asked together
      set_pos          int,
      source           text NOT NULL DEFAULT 'sample',
      active           boolean NOT NULL DEFAULT true,
      created_at       timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX questions_external ON questions (external_id, external_version) WHERE external_id IS NOT NULL;

    CREATE TABLE attempts (
      id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id        uuid NOT NULL,
      kind           text NOT NULL DEFAULT 'baseline',
      status         text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'finished')),
      device_id      text,                             -- the one device answers are accepted from
      device_seen_at timestamptz,
      created_at     timestamptz NOT NULL DEFAULT now(),
      finished_at    timestamptz,
      result         jsonb,
      UNIQUE (user_id, kind)                           -- one baseline per student
    );

    CREATE TABLE attempt_parts (
      attempt_id      uuid NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
      stage           int  NOT NULL,
      question_ids    uuid[] NOT NULL,
      seconds_allowed int  NOT NULL,
      started_at      timestamptz NOT NULL DEFAULT now(),
      deadline_at     timestamptz NOT NULL,
      submitted_at    timestamptz,
      submitted_how   text CHECK (submitted_how IN ('student', 'time')),
      PRIMARY KEY (attempt_id, stage)
    );
    CREATE INDEX attempt_parts_open ON attempt_parts (deadline_at) WHERE submitted_how IS NULL;

    CREATE TABLE attempt_answers (
      attempt_id  uuid NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
      question_id uuid NOT NULL REFERENCES questions(id),
      stage       int  NOT NULL,
      option_key  text,
      flagged     boolean NOT NULL DEFAULT false,
      seconds     int  NOT NULL DEFAULT 0,             -- time spent on the question (BT-04)
      client_at   bigint NOT NULL,                     -- when it was done, by the server's clock: a later change wins
      updated_at  timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (attempt_id, question_id)
    );
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS attempt_answers, attempt_parts, attempts, questions;'); };
