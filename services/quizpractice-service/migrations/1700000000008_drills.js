/* R-14 speed drills (SP-05): each run with the questions it was made of and how it went. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE drill_runs (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id     uuid NOT NULL,
      kind        text NOT NULL CHECK (kind IN ('sprint', 'calculation', 'shortcut', 'recognition')),
      skill       text NOT NULL,
      items       jsonb NOT NULL,            -- the questions with their answers
      started_at  timestamptz NOT NULL DEFAULT now(),
      finished_at timestamptz,
      correct     int  NOT NULL DEFAULT 0,   -- 0 for an unfinished fixed set, so it never becomes a personal best
      answered    int  NOT NULL DEFAULT 0,
      seconds     int  NOT NULL DEFAULT 0,
      result      jsonb
    );
    CREATE INDEX drill_runs_user ON drill_runs (user_id, kind, skill, finished_at DESC);
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS drill_runs;'); };
