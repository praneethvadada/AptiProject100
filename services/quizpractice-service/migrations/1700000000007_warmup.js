/* R-08: the daily warm-up is one more kind of practice session. */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE practice_sessions DROP CONSTRAINT practice_sessions_kind_check;
    ALTER TABLE practice_sessions ADD CONSTRAINT practice_sessions_kind_check CHECK (kind IN ('topic', 'review', 'mistakes', 'contrast', 'warmup'));
  `);
};
exports.down = (pgm) => {
  pgm.sql(`
    DELETE FROM practice_sessions WHERE kind = 'warmup';
    ALTER TABLE practice_sessions DROP CONSTRAINT practice_sessions_kind_check;
    ALTER TABLE practice_sessions ADD CONSTRAINT practice_sessions_kind_check CHECK (kind IN ('topic', 'review', 'mistakes', 'contrast'));
  `);
};
