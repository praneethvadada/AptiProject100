/* A-19: lesson items published from the content studio (concept notes, formula cards, solved examples).
   A topic with at least one published concept note shows this lesson; otherwise the older sample chunks (if any) are shown. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE lesson_items (
      external_id text PRIMARY KEY,                 -- the studio item's id
      kind        text NOT NULL CHECK (kind IN ('concept_note', 'formula_card', 'solved_example')),
      topic_slug  text NOT NULL REFERENCES topics(slug) ON DELETE CASCADE,
      version     int  NOT NULL,
      position    int  NOT NULL,
      data        jsonb NOT NULL,
      updated_at  timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX lesson_items_topic ON lesson_items (topic_slug, kind, position);
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS lesson_items;'); };
