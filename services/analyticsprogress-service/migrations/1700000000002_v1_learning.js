/* Learner state used by the nebriqo web app's lessons: where you are in each lesson, which topics you started
 * this week (free plan allowance), bookmarks with notes, and "tell me when it is ready" requests. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE v1_lesson_progress (
      user_id uuid NOT NULL, topic_id text NOT NULL,
      last_chunk_order int NOT NULL DEFAULT 0, completed_at timestamptz,
      PRIMARY KEY (user_id, topic_id)
    );
    CREATE TABLE v1_topic_starts (
      user_id uuid NOT NULL, topic_id text NOT NULL, started_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, topic_id)
    );
    CREATE INDEX v1_topic_starts_week_idx ON v1_topic_starts (user_id, started_at);
    CREATE TABLE v1_bookmarks (
      user_id uuid NOT NULL, topic_id text NOT NULL, part_order int NOT NULL, note text,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, topic_id, part_order)
    );
    CREATE TABLE v1_notify (
      user_id uuid NOT NULL, topic_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, topic_id)
    );
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS v1_notify, v1_bookmarks, v1_topic_starts, v1_lesson_progress CASCADE;'); };
