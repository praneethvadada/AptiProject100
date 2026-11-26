/* A-09: load the 78 topics of the specification (section 7.4) with prerequisites, weeks and target seconds.
   - Sample topics that are really spec topics keep their id (lessons, questions and progress stay attached) and take the spec's values.
   - The three sample topics with no spec match (and no lesson) are removed.
   - The result is checked with the same rules the admin API uses; the migration stops if the map is not valid. */
const { TOPICS: SAMPLE_TOPICS, defaultOutline } = require('../src/seed/topics');
const { ROADMAP_ROWS, FLUENCY_TARGETS, SAMPLE_TO_CODE, TRACK_OF, slugOf } = require('../src/seed/roadmap-spec');
const { validateRoadmap } = require('../src/lib/roadmap');

exports.up = async (pgm) => {
  const q = (sql, params) => pgm.db.query(sql, params);

  // 1. Remove sample topics that have no counterpart in the specification (never one that has a lesson).
  const drop = SAMPLE_TOPICS.map((t) => t[0]).filter((s) => !SAMPLE_TO_CODE[s]);
  await q('DELETE FROM topics t WHERE t.slug = ANY($1) AND NOT EXISTS (SELECT 1 FROM lesson_chunks c WHERE c.topic_slug = t.slug)', [drop]);

  // 2. Decide each topic's id: matched samples keep theirs, new topics get one from their name.
  const slugByCode = {};
  for (const [slug, code] of Object.entries(SAMPLE_TO_CODE)) slugByCode[code] = slug;
  const taken = new Set((await q('SELECT slug FROM topics')).rows.map((r) => r.slug));
  for (const [code, name] of ROADMAP_ROWS) {
    if (slugByCode[code]) continue;
    let s = slugOf(name);
    if (taken.has(s)) s = `${s}-${code.toLowerCase()}`;
    slugByCode[code] = s;
    taken.add(s);
  }

  // 3. Matched samples: their old prerequisites go, the spec's come in below.
  await q('DELETE FROM topic_prereqs WHERE topic_slug = ANY($1)', [Object.keys(SAMPLE_TO_CODE)]);

  // 4. Add or update every spec topic. Position follows the table order inside each week.
  const perWeek = {};
  for (const [code, name, , week, seconds] of ROADMAP_ROWS) {
    const slug = slugByCode[code];
    const position = (perWeek[week] = (perWeek[week] || 0) + 1);
    const track = TRACK_OF(code);
    const fluency = FLUENCY_TARGETS[code] || null;
    const exists = (await q('SELECT 1 FROM topics WHERE slug = $1', [slug])).rows.length > 0;
    if (exists) {
      await q(
        `UPDATE topics SET code = $2, name = $3, track_code = $4, subject = (SELECT name FROM tracks WHERE code = $4),
           week = $5, position = $6, target_seconds = $7, fluency_target = $8, updated_at = now() WHERE slug = $1`,
        [slug, code, name, track, week, position, seconds, fluency]);
    } else {
      await q(
        `INSERT INTO topics (slug, code, name, subject, track_code, week, position, target_seconds, fluency_target, status, outline)
         VALUES ($1, $2, $3, (SELECT name FROM tracks WHERE code = $4), $4, $5, $6, $7, $8, 'in_preparation', $9::jsonb)`,
        [slug, code, name, track, week, position, seconds, fluency, JSON.stringify(defaultOutline(name))]);
    }
  }
  for (const [code, , needs] of ROADMAP_ROWS) {
    for (const n of needs) await q('INSERT INTO topic_prereqs (topic_slug, prereq_slug) VALUES ($1, $2)', [slugByCode[code], slugByCode[n]]);
  }

  // 5. Same rules as the admin API. Refuse to finish if the map is broken.
  const topics = (await q('SELECT slug, code, name, track_code AS "trackCode", week, position FROM topics')).rows;
  const byslug = new Map(topics.map((t) => [t.slug, { ...t, prerequisites: [] }]));
  for (const r of (await q('SELECT topic_slug, prereq_slug FROM topic_prereqs')).rows) byslug.get(r.topic_slug)?.prerequisites.push(r.prereq_slug);
  const check = validateRoadmap([...byslug.values()], { trackCodes: ['F', 'Q', 'L', 'N', 'V', 'D'] });
  if (check.errors.length) throw new Error(`Roadmap from the specification is not valid: ${check.errors.map((e) => e.message).join(' | ')}`);
  if (check.warnings.length) console.log(`[roadmap] warnings: ${check.warnings.map((w) => w.message).join(' | ')}`);
  const n = (await q('SELECT count(*)::int AS n FROM topics WHERE code IS NOT NULL')).rows[0].n;
  if (n !== 78) throw new Error(`Expected 78 spec topics, found ${n}`);
};

exports.down = async (pgm) => {
  // Removes the topics added from the specification; sample topics stay but lose their codes. Removed sample topics are not restored.
  const mapped = Object.keys(SAMPLE_TO_CODE);
  await pgm.db.query('DELETE FROM topics WHERE code IS NOT NULL AND slug <> ALL($1) AND NOT EXISTS (SELECT 1 FROM lesson_chunks c WHERE c.topic_slug = topics.slug)', [mapped]);
  await pgm.db.query('UPDATE topics SET code = NULL, fluency_target = NULL WHERE slug = ANY($1)', [mapped]);
};
