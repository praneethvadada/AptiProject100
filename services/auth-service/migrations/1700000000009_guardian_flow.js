/* The under-18 step in the student app: what a learner entered waits here until a guardian agrees, and a guardian can
   withdraw an agreement they gave. */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE users ADD COLUMN pending_join jsonb;      -- the join code and "About you" answers, only while waiting
    ALTER TABLE users DROP CONSTRAINT users_consent_status_check;
    ALTER TABLE users ADD CONSTRAINT users_consent_status_check CHECK (consent_status IN ('not_required','pending','granted','declined','withdrawn'));
    ALTER TABLE guardian_consents DROP CONSTRAINT guardian_consents_status_check;
    ALTER TABLE guardian_consents ADD CONSTRAINT guardian_consents_status_check CHECK (status IN ('pending','granted','declined','superseded','withdrawn'));
    CREATE INDEX guardian_consents_number_idx ON guardian_consents (guardian_mobile, created_at DESC);
  `);
};
exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS guardian_consents_number_idx;
    UPDATE users SET consent_status = 'declined' WHERE consent_status = 'withdrawn';
    UPDATE guardian_consents SET status = 'declined' WHERE status = 'withdrawn';
    ALTER TABLE users DROP CONSTRAINT users_consent_status_check;
    ALTER TABLE users ADD CONSTRAINT users_consent_status_check CHECK (consent_status IN ('not_required','pending','granted','declined'));
    ALTER TABLE guardian_consents DROP CONSTRAINT guardian_consents_status_check;
    ALTER TABLE guardian_consents ADD CONSTRAINT guardian_consents_status_check CHECK (status IN ('pending','granted','declined','superseded'));
    ALTER TABLE users DROP COLUMN pending_join;
  `);
};
