/* R-20 attempts (AS-03): a scheduled test may allow more than one attempt; each attempt has its own paper. */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE test_openings ADD COLUMN attempts int NOT NULL DEFAULT 1 CHECK (attempts BETWEEN 1 AND 5);
    ALTER TABLE attempts ADD COLUMN attempt_no int NOT NULL DEFAULT 1;
    ALTER TABLE attempts DROP CONSTRAINT attempts_user_id_kind_key;
    ALTER TABLE attempts ADD CONSTRAINT attempts_user_kind_no UNIQUE (user_id, kind, attempt_no);
    ALTER TABLE test_forms ADD COLUMN attempt_no int NOT NULL DEFAULT 1;
    ALTER TABLE test_forms DROP CONSTRAINT test_forms_pkey;
    ALTER TABLE test_forms ADD PRIMARY KEY (test_id, user_id, attempt_no);
  `);
};
exports.down = (pgm) => {
  pgm.sql(`
    DELETE FROM attempts WHERE attempt_no > 1;
    DELETE FROM test_forms WHERE attempt_no > 1;
    ALTER TABLE test_forms DROP CONSTRAINT test_forms_pkey;
    ALTER TABLE test_forms ADD PRIMARY KEY (test_id, user_id);
    ALTER TABLE test_forms DROP COLUMN attempt_no;
    ALTER TABLE attempts DROP CONSTRAINT attempts_user_kind_no;
    ALTER TABLE attempts ADD CONSTRAINT attempts_user_id_kind_key UNIQUE (user_id, kind);
    ALTER TABLE attempts DROP COLUMN attempt_no;
    ALTER TABLE test_openings DROP COLUMN attempts;
  `);
};
