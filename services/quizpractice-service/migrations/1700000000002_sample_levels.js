/* R-03: Mastered needs medium/hard answers, but the sample questions were all level 1.
 * Spread the SAMPLE questions over levels 1 (easy), 2 (medium) and 3 (hard) so the rule can be met in a demo.
 * Real levels come from the author (A-16) and are re-measured after 30 attempts (R-30), so this only touches rows still at the default. */
exports.up = (pgm) => {
  pgm.sql(`
    UPDATE questions q SET level = r.lvl
    FROM (SELECT id, ((row_number() OVER (PARTITION BY topic_slug ORDER BY stem)) % 3) + 1 AS lvl FROM questions WHERE level = 1) r
    WHERE q.id = r.id;
  `);
};

exports.down = (pgm) => {
  pgm.sql('UPDATE questions SET level = 1;');
};
