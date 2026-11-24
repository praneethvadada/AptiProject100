/* Learner progress: status of each topic, every practice answer, daily activity and the streak. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE topic_progress (
      user_id               uuid NOT NULL,
      topic_slug            text NOT NULL,
      status                text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started','learning','practised','mastered','retained')),
      lesson_chunks_viewed  int  NOT NULL DEFAULT 0,
      lesson_completed      boolean NOT NULL DEFAULT false,
      answers_total         int  NOT NULL DEFAULT 0,
      answers_correct       int  NOT NULL DEFAULT 0,
      updated_at            timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, topic_slug)
    );

    CREATE TABLE answer_log (
      id            bigserial PRIMARY KEY,
      user_id       uuid NOT NULL,
      topic_slug    text NOT NULL,
      session_id    uuid NOT NULL,
      question_no   int  NOT NULL,
      correct       boolean NOT NULL,
      sure          boolean NOT NULL,
      seconds       int  NOT NULL,
      mistake_code  text,
      mistake_title text,
      created_at    timestamptz NOT NULL DEFAULT now(),
      UNIQUE (session_id, question_no)
    );
    CREATE INDEX answer_log_user_topic_idx ON answer_log (user_id, topic_slug, id DESC);

    -- What the learner did on each (IST) day: drives "done" ticks in today's plan.
    CREATE TABLE activity (
      user_id    uuid NOT NULL,
      day        date NOT NULL,
      kind       text NOT NULL CHECK (kind IN ('lesson','practice')),
      topic_slug text NOT NULL,
      n          int  NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, day, kind, topic_slug)
    );

    CREATE TABLE streaks (
      user_id uuid PRIMARY KEY,
      current int  NOT NULL DEFAULT 0,
      longest int  NOT NULL DEFAULT 0,
      last_day date
    );
  `);
};

exports.down = (pgm) => {
  pgm.sql('DROP TABLE IF EXISTS streaks, activity, answer_log, topic_progress CASCADE;');
};
