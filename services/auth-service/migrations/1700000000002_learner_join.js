/* Learner accounts (mobile / email OTP), join codes, guardian consent, enquiries.
 * Additive: the admin/staff password model and the roll-number signup keep working. */
exports.up = (pgm) => {
  pgm.sql(`
    INSERT INTO roles (key, label, self_signup, admin_creatable) VALUES ('learner', 'Learner', true, false);

    ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;      -- OTP-only accounts have no password
    ALTER TABLE users DROP CONSTRAINT users_student_needs_master;
    ALTER TABLE users
      ADD COLUMN mobile          text,
      ADD COLUMN dob             date,
      ADD COLUMN segment         text CHECK (segment IN ('school','college','graduate','competitive')),
      ADD COLUMN goal            text,
      ADD COLUMN exam_date       date,
      ADD COLUMN hours_per_week  int,
      ADD COLUMN guardian_mobile text,
      ADD COLUMN consent_status  text NOT NULL DEFAULT 'not_required'
        CHECK (consent_status IN ('not_required','pending','granted','declined'));
    CREATE UNIQUE INDEX users_mobile_uniq ON users (mobile) WHERE mobile IS NOT NULL;

    -- One-time codes for mobile or email (sign in, join, guardian agreement)
    CREATE TABLE otp_codes (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      channel     text NOT NULL CHECK (channel IN ('mobile','email')),
      target      text NOT NULL,
      code_hash   text NOT NULL,
      expires_at  timestamptz NOT NULL,
      attempts    int NOT NULL DEFAULT 0,
      consumed_at timestamptz,
      created_at  timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX otp_codes_target_idx ON otp_codes (channel, target, created_at DESC);

    -- Codes handed out by a school / college / programme. Optionally tied to the admin's master roll list.
    CREATE TABLE join_codes (
      id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code                  text NOT NULL,
      label                 text NOT NULL,                     -- e.g. "Campus Vijayawada, PO-2027 Section B"
      programme             text,
      college_id            uuid REFERENCES colleges(id) ON DELETE SET NULL,
      branch_id             uuid REFERENCES branches(id) ON DELETE SET NULL,
      valid_until           date,
      capacity              int CHECK (capacity IS NULL OR capacity > 0),
      requires_registration boolean NOT NULL DEFAULT false,    -- learner must be on the master list
      goal_segment          text CHECK (goal_segment IN ('school','college','graduate','competitive')),
      goal_name             text,
      active                boolean NOT NULL DEFAULT true,
      created_at            timestamptz NOT NULL DEFAULT now(),
      updated_at            timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX join_codes_code_uniq ON join_codes (upper(code));

    CREATE TABLE memberships (
      id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id             uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      join_code_id        uuid NOT NULL REFERENCES join_codes(id) ON DELETE CASCADE,
      registration_number text,
      joined_at           timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT memberships_user_code_uniq UNIQUE (user_id, join_code_id)
    );

    CREATE TABLE guardian_consents (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      learner_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      guardian_mobile text NOT NULL,
      token_hash      text NOT NULL UNIQUE,
      status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','granted','declined','superseded')),
      expires_at      timestamptz NOT NULL,
      responded_at    timestamptz,
      created_at      timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX guardian_consents_learner_idx ON guardian_consents (learner_id, created_at DESC);

    CREATE TABLE enquiries (
      id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name         text NOT NULL,
      organisation text NOT NULL,
      mobile       text NOT NULL,
      learners     text,
      message      text,
      created_at   timestamptz NOT NULL DEFAULT now()
    );
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS enquiries, guardian_consents, memberships, join_codes, otp_codes CASCADE;
    DROP INDEX IF EXISTS users_mobile_uniq;
    ALTER TABLE users DROP COLUMN mobile, DROP COLUMN dob, DROP COLUMN segment, DROP COLUMN goal,
      DROP COLUMN exam_date, DROP COLUMN hours_per_week, DROP COLUMN guardian_mobile, DROP COLUMN consent_status;
    DELETE FROM users WHERE role = 'learner';
    DELETE FROM roles WHERE key = 'learner';
  `);
};
