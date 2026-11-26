/* Spec 7.4: Foundations topics have no seconds per question ("Drill"); they have a fluency target (7.3) instead.
   target_seconds NULL means Drill. Services that need a number get the app default (45) from the learner endpoints. */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE topics ALTER COLUMN target_seconds DROP NOT NULL;
    ALTER TABLE topics ADD COLUMN fluency_target text;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    UPDATE topics SET target_seconds = 45 WHERE target_seconds IS NULL;
    ALTER TABLE topics ALTER COLUMN target_seconds SET NOT NULL;
    ALTER TABLE topics DROP COLUMN IF EXISTS fluency_target;
  `);
};
