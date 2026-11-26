/* R-05 Early open (LP-03): a trainer (or admin) opens a locked topic early for one student or a whole batch, with a reason.
   Nothing is deleted: a withdrawn opening keeps who withdrew it and when. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE topic_openings (
      id              bigserial PRIMARY KEY,
      topic_slug      text NOT NULL,
      scope           text NOT NULL CHECK (scope IN ('student', 'batch')),
      scope_id        text NOT NULL,                 -- a student's user id, or a batch id
      batch_id        text,                          -- the batch it belongs to (a batch's own id, or the student's batch when it was opened); lets a trainer list their batch
      reason          text NOT NULL CHECK (length(btrim(reason)) >= 3),
      opened_by       text NOT NULL,
      opened_by_role  text NOT NULL,
      opened_at       timestamptz NOT NULL DEFAULT now(),
      revoked_at      timestamptz,
      revoked_by      text,
      revoke_reason   text
    );
    -- At most one live opening per topic and student or batch.
    CREATE UNIQUE INDEX topic_openings_live ON topic_openings (topic_slug, scope, scope_id) WHERE revoked_at IS NULL;
    CREATE INDEX topic_openings_batch ON topic_openings (batch_id) WHERE batch_id IS NOT NULL;
    CREATE INDEX topic_openings_scope ON topic_openings (scope, scope_id) WHERE revoked_at IS NULL;
  `);
};

exports.down = (pgm) => {
  pgm.sql('DROP TABLE IF EXISTS topic_openings;');
};
