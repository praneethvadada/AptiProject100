/* R-13 spaced review: when each mastered topic comes back. A failed review also marks when the topic dropped, so only sessions
   after that count towards mastering it again. Topics already mastered are scheduled from today. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE topic_reviews (
      user_id        uuid NOT NULL,
      topic_slug     text NOT NULL,
      step           int  NOT NULL DEFAULT 0,
      due_on         date NOT NULL,
      last_review_on date,
      last_passed    boolean,
      reviews_done   int  NOT NULL DEFAULT 0,
      created_at     timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, topic_slug)
    );
    CREATE INDEX topic_reviews_due ON topic_reviews (user_id, due_on);
    ALTER TABLE topic_progress ADD COLUMN demoted_at timestamptz;
    INSERT INTO topic_reviews (user_id, topic_slug, step, due_on)
      SELECT user_id, topic_slug, 0, (now() AT TIME ZONE 'Asia/Kolkata')::date FROM topic_progress WHERE status IN ('mastered', 'retained');
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS topic_reviews; ALTER TABLE topic_progress DROP COLUMN IF EXISTS demoted_at;'); };
