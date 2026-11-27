/* R-21 (AS-08): the times a student left the test screen or full screen, as the student's phone reported them. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE attempt_events (
      attempt_id  uuid NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
      event_id    uuid NOT NULL,                       -- made on the phone, so sending it twice changes nothing
      kind        text NOT NULL CHECK (kind IN ('left', 'fullscreen_exit')),
      at          timestamptz NOT NULL,
      seconds     int  NOT NULL DEFAULT 0,             -- how long away, once the student is back
      PRIMARY KEY (attempt_id, event_id)
    );
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS attempt_events;'); };
