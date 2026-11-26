/* R-07: the student's placement and plan (BT-03, LP-04/05), and which topics were mastered by testing out. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE plans (
      user_id          uuid PRIMARY KEY,
      built_at         timestamptz NOT NULL DEFAULT now(),
      start_date       date NOT NULL,                -- Monday of week 1, unless the batch has its own start date
      skip_foundations boolean NOT NULL DEFAULT false,
      baseline_at      timestamptz,
      placement        jsonb NOT NULL,               -- areas and clusters, as decided from the baseline
      modes            jsonb NOT NULL                -- topic -> test_out | quick_review | full
    );
    ALTER TABLE topic_progress ADD COLUMN tested_out_at timestamptz;
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS plans; ALTER TABLE topic_progress DROP COLUMN IF EXISTS tested_out_at;'); };
