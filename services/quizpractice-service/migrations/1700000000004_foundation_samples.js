/* SAMPLE questions for F1-F3, so a new student can practise from the start of the roadmap (see src/seed/foundation-questions.js).
   A topic that already has questions is left alone. */
const { MISTAKES, QUESTIONS } = require('../src/seed/foundation-questions');

exports.up = async (pgm) => {
  const q = (sql, params) => pgm.db.query(sql, params);
  for (const [code, title] of Object.entries(MISTAKES)) await q('INSERT INTO mistake_codes (code, title) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING', [code, title]);

  const KEYS = ['A', 'B', 'C', 'D'];
  for (const [slug, list] of Object.entries(QUESTIONS)) {
    if ((await q('SELECT 1 FROM questions WHERE topic_slug = $1 LIMIT 1', [slug])).rows.length) continue;
    for (const [i, item] of list.entries()) {
      // The correct answer moves around A-D in a fixed pattern, so it is not always in the same place.
      const at = (i * 3 + slug.length) % 4;
      const wrong = [...item.wrong];
      const options = KEYS.map((key, n) => {
        if (n === at) return { key, text: item.correct, mistake: null, why: null };
        const w = wrong.shift();
        return { key, text: w.text, mistake: w.code, why: w.why };
      });
      await q('INSERT INTO questions (topic_slug, stem, options, correct_key, shortcut, hint, solution, level) VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7, $8)',
        [slug, item.stem, JSON.stringify(options), KEYS[at], item.shortcut, item.hint, item.solution, item.level]);
    }
  }
};

exports.down = async (pgm) => {
  await pgm.db.query('DELETE FROM questions q WHERE q.topic_slug = ANY($1) AND NOT EXISTS (SELECT 1 FROM session_answers a WHERE a.question_id = q.id)', [Object.keys(QUESTIONS)]);
};
