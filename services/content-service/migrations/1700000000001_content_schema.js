/* Content schema: topics (with prerequisites) and lesson chunks. Seeded with SAMPLE content (see src/seed/topics.js). */
const { TOPICS, LESSONS, OUTLINES, defaultOutline } = require('../src/seed/topics');
const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const json = (v) => `${q(JSON.stringify(v))}::jsonb`;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE topics (
      slug           text PRIMARY KEY,
      name           text NOT NULL,
      subject        text NOT NULL,
      week           int  NOT NULL CHECK (week >= 1),
      position       int  NOT NULL,
      target_seconds int  NOT NULL DEFAULT 45,
      status         text NOT NULL DEFAULT 'in_preparation' CHECK (status IN ('ready','in_preparation')),
      outline        jsonb NOT NULL DEFAULT '[]',
      created_at     timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE topic_prereqs (
      topic_slug  text NOT NULL REFERENCES topics(slug) ON DELETE CASCADE,
      prereq_slug text NOT NULL REFERENCES topics(slug) ON DELETE CASCADE,
      PRIMARY KEY (topic_slug, prereq_slug),
      CHECK (topic_slug <> prereq_slug)
    );
    CREATE TABLE lesson_chunks (
      topic_slug text NOT NULL REFERENCES topics(slug) ON DELETE CASCADE,
      position   int  NOT NULL,
      key        text NOT NULL,
      title      text NOT NULL,
      blocks     jsonb NOT NULL,
      PRIMARY KEY (topic_slug, position)
    );
  `);

  const perWeek = {};
  const rows = TOPICS.map(([slug, name, subject, week]) => {
    perWeek[week] = (perWeek[week] || 0) + 1;
    const ready = !!LESSONS[slug];
    return `(${q(slug)}, ${q(name)}, ${q(subject)}, ${week}, ${perWeek[week]}, 45, ${q(ready ? 'ready' : 'in_preparation')}, ${json(ready ? [] : OUTLINES[slug] || defaultOutline(name))})`;
  });
  pgm.sql(`INSERT INTO topics (slug, name, subject, week, position, target_seconds, status, outline) VALUES ${rows.join(',\n')};`);

  const pre = TOPICS.flatMap(([slug, , , , reqs]) => reqs.map((r) => `(${q(slug)}, ${q(r)})`));
  if (pre.length) pgm.sql(`INSERT INTO topic_prereqs (topic_slug, prereq_slug) VALUES ${pre.join(', ')};`);

  const chunks = Object.entries(LESSONS).flatMap(([slug, list]) =>
    list.map((c, i) => `(${q(slug)}, ${i + 1}, ${q(c.key)}, ${q(c.title)}, ${json(c.blocks)})`));
  pgm.sql(`INSERT INTO lesson_chunks (topic_slug, position, key, title, blocks) VALUES ${chunks.join(',\n')};`);
};

exports.down = (pgm) => {
  pgm.sql('DROP TABLE IF EXISTS lesson_chunks, topic_prereqs, topics CASCADE;');
};
