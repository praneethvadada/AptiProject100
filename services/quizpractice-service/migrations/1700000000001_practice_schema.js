/* Practice: mistake codes, questions (options may name the mistake behind them), sessions and answers.
 * Seeded with SAMPLE questions (see src/seed/questions.js). */
const { MISTAKES, QUESTIONS } = require('../src/seed/questions');
const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE mistake_codes (code text PRIMARY KEY, title text NOT NULL);
    CREATE TABLE questions (
      id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      topic_slug text NOT NULL,
      stem       text NOT NULL,
      options    jsonb NOT NULL,       -- [{ key, text, mistake, why }]
      correct_key text NOT NULL,
      shortcut   text,
      level      int  NOT NULL DEFAULT 1,
      active     boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX questions_topic_idx ON questions (topic_slug) WHERE active;

    CREATE TABLE practice_sessions (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id       uuid NOT NULL,
      topic_slug    text NOT NULL,
      pace          text NOT NULL DEFAULT 'steady',
      target_seconds int NOT NULL,
      limit_seconds int NOT NULL,
      question_ids  uuid[] NOT NULL,
      started_at    timestamptz NOT NULL DEFAULT now(),
      completed_at  timestamptz,
      result        jsonb
    );
    CREATE INDEX practice_sessions_user_idx ON practice_sessions (user_id, started_at DESC);

    CREATE TABLE session_answers (
      session_id  uuid NOT NULL REFERENCES practice_sessions(id) ON DELETE CASCADE,
      question_id uuid NOT NULL REFERENCES questions(id),
      question_no int  NOT NULL,
      option_key  text NOT NULL,
      correct     boolean NOT NULL,
      sure        boolean NOT NULL,
      seconds     int NOT NULL,
      mistake_code text,
      created_at  timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (session_id, question_id)
    );
  `);

  pgm.sql(`INSERT INTO mistake_codes (code, title) VALUES ${Object.entries(MISTAKES).map(([c, t]) => `(${q(c)}, ${q(t)})`).join(', ')};`);

  const KEYS = ['A', 'B', 'C', 'D'];
  const rows = [];
  for (const [slug, list] of Object.entries(QUESTIONS)) {
    list.forEach(([stem, correct, wrong, shortcut], i) => {
      // Spread the correct answer over A-D deterministically so it is not always A.
      const all = [{ text: correct, correct: true }, ...wrong.map((w) => ({ ...w, correct: false }))];
      const at = (i * 3 + slug.length) % 4;
      const ordered = [];
      let w = 1;
      for (let p = 0; p < 4; p++) ordered.push(p === at ? all[0] : all[w++]);
      const options = ordered.map((x, p) => ({ key: KEYS[p], text: x.text, mistake: x.code || null, why: x.why || null }));
      const key = KEYS[at];
      rows.push(`(${q(slug)}, ${q(stem)}, ${q(JSON.stringify(options))}::jsonb, ${q(key)}, ${q(shortcut)})`);
    });
  }
  pgm.sql(`INSERT INTO questions (topic_slug, stem, options, correct_key, shortcut) VALUES ${rows.join(',\n')};`);
};

exports.down = (pgm) => {
  pgm.sql('DROP TABLE IF EXISTS session_answers, practice_sessions, questions, mistake_codes CASCADE;');
};
