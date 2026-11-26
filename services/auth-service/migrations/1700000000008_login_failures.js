/* Wrong passwords, so an account being guessed is paused for a while (see src/lib/loginGuard.js). Rows older than a day are removed. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE login_failures (
      id      bigserial PRIMARY KEY,
      account text NOT NULL,          -- the email, or college id and roll number, exactly as typed (lower case), whether or not it exists
      address text NOT NULL,          -- the visitor's address, as checked by the gateway
      at      timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX login_failures_account ON login_failures (account, at);
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS login_failures;'); };
