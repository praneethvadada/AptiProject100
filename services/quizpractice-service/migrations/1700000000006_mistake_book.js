/* R-12 mistake book (PC-06) and remedial lessons (MC-04), and the new session kinds: mixed review (R-13), my mistakes, contrast set. */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE practice_sessions
      ADD COLUMN kind text NOT NULL DEFAULT 'topic' CHECK (kind IN ('topic', 'review', 'mistakes', 'contrast')),
      ADD COLUMN plan jsonb NOT NULL DEFAULT '{}';     -- per-question time limits, pace stages, review topics, remedial events

    ALTER TABLE mistake_codes ADD COLUMN description text, ADD COLUMN example text, ADD COLUMN remedial text;

    -- Questions answered wrongly, coming back on a spaced schedule until passed at every gap.
    CREATE TABLE mistake_book (
      user_id       uuid NOT NULL,
      question_id   uuid NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      topic_slug    text NOT NULL,
      mistake_code  text,
      times_wrong   int  NOT NULL DEFAULT 1,
      step          int  NOT NULL DEFAULT 0,
      due_on        date NOT NULL,
      last_wrong_at timestamptz NOT NULL DEFAULT now(),
      cleared_at    timestamptz,
      PRIMARY KEY (user_id, question_id)
    );
    CREATE INDEX mistake_book_due ON mistake_book (user_id, due_on) WHERE cleared_at IS NULL;

    -- The same mistake repeated: a remedial lesson and contrast questions until answered right several times in a row.
    CREATE TABLE remedials (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id    uuid NOT NULL,
      code       text NOT NULL,
      topic_slug text NOT NULL,
      status     text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'cleared')),
      streak     int  NOT NULL DEFAULT 0,
      opened_at  timestamptz NOT NULL DEFAULT now(),
      cleared_at timestamptz
    );
    CREATE UNIQUE INDEX remedials_one_open ON remedials (user_id, code) WHERE status = 'open';
    CREATE INDEX session_answers_mistake ON session_answers (mistake_code, created_at) WHERE mistake_code IS NOT NULL;
  `);
};
exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS remedials, mistake_book;
    ALTER TABLE mistake_codes DROP COLUMN IF EXISTS description, DROP COLUMN IF EXISTS example, DROP COLUMN IF EXISTS remedial;
    ALTER TABLE practice_sessions DROP COLUMN IF EXISTS kind, DROP COLUMN IF EXISTS plan;
  `);
};
