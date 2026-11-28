/* R-15 / RA-04: problems students report with a question. Enough reports send it back to review (wireframe L7-S4: three).
 * The question is copied in, so a reviewer sees what the student saw, studio item or sample. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE question_reports (
      id            bigserial PRIMARY KEY,
      question_id   uuid NOT NULL,              -- the question in practice
      external_id   uuid,                       -- the studio item, when it came from the studio
      topic_slug    text NOT NULL,
      stem          text NOT NULL,
      options       jsonb NOT NULL,
      correct_key   text NOT NULL,
      reporter_id   text NOT NULL,
      reason        text NOT NULL CHECK (reason IN ('wrong_answer', 'unclear', 'missing_figure', 'other')),
      note          text,
      created_at    timestamptz NOT NULL DEFAULT now(),
      pulled        boolean NOT NULL DEFAULT false,   -- taken away from students until someone looks
      status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
      resolution    text,
      resolved_by   text,
      resolved_at   timestamptz
    );
    CREATE UNIQUE INDEX question_reports_once ON question_reports (question_id, reporter_id) WHERE status = 'open';
    CREATE INDEX question_reports_open ON question_reports (question_id) WHERE status = 'open';
    CREATE INDEX question_reports_item ON question_reports (external_id) WHERE status = 'open';
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS question_reports;'); };
