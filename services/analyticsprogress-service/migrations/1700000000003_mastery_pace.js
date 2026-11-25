/* R-03 / R-04: what the mastery engine and the pace stages need on top of the first schema. Additive only.
 *  - answer_log remembers the pace stage and the question level (1 easy, 2 medium, 3 hard) of every answer.
 *    Older rows were all answered at Steady pace on level-1 questions, which the defaults say.
 *  - topic_progress remembers when a topic was mastered (retention reviews count from that day).
 *  - retention_checks holds the reviews passed on day 7 and day 21.
 *  - topic_pace is each student's pace stage per topic; pace_changes is the history (automatic moves and trainer overrides). */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE answer_log ADD COLUMN pace  text NOT NULL DEFAULT 'steady' CHECK (pace IN ('learning','steady','test','exam_ready'));
    ALTER TABLE answer_log ADD COLUMN level int  NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 3);
    CREATE INDEX answer_log_session_idx ON answer_log (user_id, topic_slug, session_id);

    ALTER TABLE topic_progress ADD COLUMN mastered_at timestamptz;
    UPDATE topic_progress SET mastered_at = updated_at WHERE status IN ('mastered','retained');

    CREATE TABLE retention_checks (
      user_id     uuid NOT NULL,
      topic_slug  text NOT NULL,
      review_day  int  NOT NULL,
      session_id  uuid,
      passed_at   timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, topic_slug, review_day)
    );

    CREATE TABLE topic_pace (
      user_id     uuid NOT NULL,
      topic_slug  text NOT NULL,
      stage       text NOT NULL DEFAULT 'learning' CHECK (stage IN ('learning','steady','test','exam_ready')),
      stage_since timestamptz NOT NULL DEFAULT now(),
      updated_at  timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, topic_slug)
    );

    CREATE TABLE pace_changes (
      id         bigserial PRIMARY KEY,
      user_id    uuid NOT NULL,
      topic_slug text NOT NULL,
      from_stage text NOT NULL,
      to_stage   text NOT NULL,
      kind       text NOT NULL CHECK (kind IN ('auto','trainer')),
      changed_by uuid,
      reason     text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX pace_changes_user_topic_idx ON pace_changes (user_id, topic_slug, id DESC);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS pace_changes, topic_pace, retention_checks;
    ALTER TABLE topic_progress DROP COLUMN IF EXISTS mastered_at;
    DROP INDEX IF EXISTS answer_log_session_idx;
    ALTER TABLE answer_log DROP COLUMN IF EXISTS level, DROP COLUMN IF EXISTS pace;
  `);
};
