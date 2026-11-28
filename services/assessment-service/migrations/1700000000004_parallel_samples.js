/* A second set of SAMPLE assessment questions (see src/seed/parallel-questions.js), so a final test can be built beside
 * every baseline (R-17). Replaced in use by authored assessment-pool questions. */
const { questions } = require('../src/seed/parallel-questions');
const { sectionOf } = require('../src/lib/blueprint');

exports.up = async (pgm) => {
  for (const q of questions()) {
    await pgm.db.query(
      `INSERT INTO questions (ref, section, topic_code, topic_slug, level, stem, options, correct_key, solution, context, set_id, set_pos)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10::jsonb,$11,$12) ON CONFLICT (ref) DO NOTHING`,
      [q.ref, sectionOf(q.topicCode), q.topicCode, q.topicSlug, q.level, q.stem, JSON.stringify(q.options), q.correctKey, q.solution, q.context ? JSON.stringify(q.context) : null, q.setId, q.setPos]);
  }
};
exports.down = (pgm) => { pgm.sql("DELETE FROM questions WHERE ref LIKE 'P-%'"); };
