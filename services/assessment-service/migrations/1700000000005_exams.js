/* R-18 taking tests (AS-04, AS-05): when a published test is open and to whom, and attempts at staff tests (they share
 * the baseline's tables: kind 'test:<id>', one part per timed section or one for the whole test). */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE test_openings (
      id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      test_id      uuid NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
      batch_id     uuid,                                -- null: every student
      opens_at     timestamptz NOT NULL DEFAULT now(),
      closes_at    timestamptz,                         -- null: stays open
      created_by   uuid NOT NULL,
      created_at   timestamptz NOT NULL DEFAULT now(),
      withdrawn_at timestamptz,
      CHECK (closes_at IS NULL OR closes_at > opens_at)
    );
    CREATE INDEX test_openings_test ON test_openings (test_id) WHERE withdrawn_at IS NULL;

    ALTER TABLE attempts ADD COLUMN test_id uuid REFERENCES tests(id) ON DELETE CASCADE;
    ALTER TABLE attempts ADD COLUMN closes_at timestamptz;   -- when the window this attempt was started in closes
    CREATE INDEX attempts_test ON attempts (test_id) WHERE test_id IS NOT NULL;
  `);
};
exports.down = (pgm) => {
  pgm.sql(`
    DELETE FROM attempts WHERE test_id IS NOT NULL;
    ALTER TABLE attempts DROP COLUMN test_id, DROP COLUMN closes_at;
    DROP TABLE IF EXISTS test_openings;
  `);
};
