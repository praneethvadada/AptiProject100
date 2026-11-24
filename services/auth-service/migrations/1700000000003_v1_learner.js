/* Support for the nebriqo web app's /v1 API (served by the gateway):
 * accounts are created when a code is verified and finished later in "About you". */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE users ALTER COLUMN full_name DROP NOT NULL;      -- a new learner has no name until "About you"
    ALTER TABLE users
      ADD COLUMN onboarded_at     timestamptz,
      ADD COLUMN class_or_year    text,
      ADD COLUMN institution_text text;
    ALTER TABLE join_codes ADD COLUMN grace_days int NOT NULL DEFAULT 7;   -- extra days after a place ends
    ALTER TABLE memberships ADD COLUMN notice_seen boolean NOT NULL DEFAULT false;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE memberships DROP COLUMN notice_seen;
    ALTER TABLE join_codes DROP COLUMN grace_days;
    ALTER TABLE users DROP COLUMN onboarded_at, DROP COLUMN class_or_year, DROP COLUMN institution_text;
  `);
};
