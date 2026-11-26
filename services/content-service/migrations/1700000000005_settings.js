/* A-11 Settings: mastery, review, unlock, pace and target times, editable at four levels
   (app -> company -> batch -> student, the most specific wins). The app level starts from the specification's defaults
   (src/lib/settings.js); only changes are stored here, one row per changed value. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE settings_overrides (
      level      text NOT NULL CHECK (level IN ('app', 'company', 'batch', 'student')),
      scope_id   text NOT NULL DEFAULT '',          -- '' for app; a company code; a batch id; a student id
      key        text NOT NULL,                     -- e.g. pace.multipliers.steady, target.percentages, company
      value      jsonb NOT NULL,
      updated_by text,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (level, scope_id, key),
      CHECK ((level = 'app') = (scope_id = ''))
    );
    CREATE INDEX settings_overrides_scope ON settings_overrides (level, scope_id);

    CREATE TABLE settings_history (
      id         bigserial PRIMARY KEY,
      at         timestamptz NOT NULL DEFAULT now(),
      by_user    text,
      level      text NOT NULL,
      scope_id   text NOT NULL DEFAULT '',
      key        text NOT NULL,
      old_value  jsonb,                             -- null = it was not changed before (the inherited value applied)
      new_value  jsonb                              -- null = the change was removed (back to the inherited value)
    );
    CREATE INDEX settings_history_at ON settings_history (at DESC);
  `);
};

exports.down = (pgm) => {
  pgm.sql('DROP TABLE IF EXISTS settings_history, settings_overrides;');
};
