/* Audit log: who changed what and when. Admin actions are written automatically; content actions will use the same table shape. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE audit_log (
      id          bigserial PRIMARY KEY,
      at          timestamptz NOT NULL DEFAULT now(),
      actor_id    uuid,
      actor_name  text,
      actor_role  text,
      action      text NOT NULL,          -- created, updated, deleted, or the name of the action (reset-password, ...)
      entity_type text,                   -- colleges, batches, users, join-codes, ...
      entity_id   text,
      method      text NOT NULL,
      path        text NOT NULL,
      status      int  NOT NULL,
      details     jsonb NOT NULL DEFAULT '{}'
    );
    CREATE INDEX audit_log_at_idx ON audit_log (at DESC);
    CREATE INDEX audit_log_entity_idx ON audit_log (entity_type, entity_id);
    CREATE INDEX audit_log_actor_idx ON audit_log (actor_id);
  `);
};

exports.down = (pgm) => {
  pgm.dropTable('audit_log');
};
