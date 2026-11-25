/* Batches: the teaching group inside a college (spec: group students by college and batch; trainers see only their batches).
 * A branch stays an attribute of a student; a batch may mix branches. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE batches (
      id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      college_id     uuid NOT NULL REFERENCES colleges(id) ON DELETE RESTRICT,
      name           text NOT NULL,
      code           text,
      programme_weeks int NOT NULL DEFAULT 12 CHECK (programme_weeks IN (6, 8, 12, 16)),
      hours_per_week numeric(4,1) NOT NULL DEFAULT 6 CHECK (hours_per_week > 0 AND hours_per_week <= 40),
      starts_on      date,
      ends_on        date,
      settings       jsonb NOT NULL DEFAULT '{}',          -- batch-level overrides (target times, pace) arrive with the settings service
      active         boolean NOT NULL DEFAULT true,
      created_at     timestamptz NOT NULL DEFAULT now(),
      updated_at     timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT batches_dates_ok CHECK (starts_on IS NULL OR ends_on IS NULL OR ends_on >= starts_on)
    );
    CREATE UNIQUE INDEX batches_college_name_uniq ON batches (college_id, lower(name));

    ALTER TABLE join_codes      ADD COLUMN batch_id uuid REFERENCES batches(id) ON DELETE SET NULL;
    ALTER TABLE master_students ADD COLUMN batch_id uuid REFERENCES batches(id) ON DELETE SET NULL;
    ALTER TABLE users           ADD COLUMN batch_id uuid REFERENCES batches(id) ON DELETE SET NULL;
    CREATE INDEX users_batch_idx ON users (batch_id) WHERE batch_id IS NOT NULL;
    CREATE INDEX master_students_batch_idx ON master_students (batch_id) WHERE batch_id IS NOT NULL;

    CREATE TABLE batch_trainers (
      batch_id    uuid NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      user_id     uuid NOT NULL REFERENCES users(id)   ON DELETE CASCADE,
      assigned_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (batch_id, user_id)
    );
    CREATE INDEX batch_trainers_user_idx ON batch_trainers (user_id);
  `);
};
exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS batch_trainers;
    ALTER TABLE users DROP COLUMN batch_id;
    ALTER TABLE master_students DROP COLUMN batch_id;
    ALTER TABLE join_codes DROP COLUMN batch_id;
    DROP TABLE IF EXISTS batches;
  `);
};
