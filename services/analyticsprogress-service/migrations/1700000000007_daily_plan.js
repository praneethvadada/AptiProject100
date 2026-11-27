/* R-08: the daily plan. Which kind of session each answer came from (warm-up, topic, review, mistakes, contrast),
 * and the new topic chosen for each student's day. */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE answer_log ADD COLUMN session_kind text NOT NULL DEFAULT 'topic';
    CREATE TABLE daily_plans (
      user_id     uuid NOT NULL,
      day         date NOT NULL,             -- India date
      topic_slug  text,
      lesson_from int  NOT NULL DEFAULT 0,   -- lesson parts already read when the day began
      created_at  timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, day)
    );
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS daily_plans; ALTER TABLE answer_log DROP COLUMN IF EXISTS session_kind;'); };
