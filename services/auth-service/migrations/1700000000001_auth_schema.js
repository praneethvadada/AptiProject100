/* Auth schema: roles, colleges -> branches -> master students (admin-owned master data),
 * users (all logins) and refresh tokens.
 *
 * Roles live in a table so new roles can be added later with a one-line INSERT migration.
 * Roll numbers are stored trimmed + UPPERCASE; emails trimmed + lowercase. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE roles (
      key             text PRIMARY KEY,
      label           text    NOT NULL,
      self_signup     boolean NOT NULL DEFAULT false,  -- may sign up on their own
      admin_creatable boolean NOT NULL DEFAULT true    -- admin may create accounts with this role
    );
    INSERT INTO roles (key, label, self_signup, admin_creatable) VALUES
      ('admin',               'Admin',                false, false),
      ('content_author',      'Content Author',       false, true),
      ('content_reviewer',    'Content Reviewer',     false, true),
      ('programme_coordinator','Programme Coordinator',false, true),
      ('trainer',             'Trainer',              false, true),
      ('student',             'Student',              true,  false);

    CREATE TABLE colleges (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name       text NOT NULL,
      code       text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX colleges_name_uniq ON colleges (lower(name));

    CREATE TABLE branches (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      college_id uuid NOT NULL REFERENCES colleges(id) ON DELETE RESTRICT,
      name       text NOT NULL,
      code       text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT branches_id_college_uniq UNIQUE (id, college_id)
    );
    CREATE UNIQUE INDEX branches_college_name_uniq ON branches (college_id, lower(name));

    -- Master data owned by the admin. A student signs up by claiming one of these rows.
    CREATE TABLE master_students (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      college_id  uuid NOT NULL,
      branch_id   uuid NOT NULL,
      roll_number text NOT NULL,
      full_name   text,
      email       text,
      phone       text,
      created_at  timestamptz NOT NULL DEFAULT now(),
      updated_at  timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT master_students_college_roll_uniq UNIQUE (college_id, roll_number),
      -- the branch must belong to the same college
      CONSTRAINT master_students_branch_fk FOREIGN KEY (branch_id, college_id)
        REFERENCES branches (id, college_id) ON DELETE RESTRICT
    );
    CREATE INDEX master_students_branch_idx ON master_students (branch_id);

    CREATE TABLE users (
      id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      role                 text NOT NULL REFERENCES roles(key),
      email                text,
      password_hash        text NOT NULL,
      full_name            text NOT NULL,
      phone                text,
      status               text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
      must_change_password boolean NOT NULL DEFAULT false,
      master_student_id    uuid REFERENCES master_students(id) ON DELETE CASCADE,
      created_by           uuid,
      last_login_at        timestamptz,
      created_at           timestamptz NOT NULL DEFAULT now(),
      updated_at           timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT users_student_needs_master CHECK (role <> 'student' OR master_student_id IS NOT NULL),
      CONSTRAINT users_master_student_uniq UNIQUE (master_student_id)
    );
    CREATE UNIQUE INDEX users_email_uniq ON users (email) WHERE email IS NOT NULL;
    CREATE INDEX users_role_idx ON users (role);

    CREATE TABLE refresh_tokens (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash text NOT NULL UNIQUE,
      expires_at timestamptz NOT NULL,
      revoked_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS refresh_tokens, users, master_students, branches, colleges, roles CASCADE;
  `);
};
