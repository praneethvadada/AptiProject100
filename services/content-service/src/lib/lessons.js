// A topic's lesson, built from its published items (spec LN-02..06). Pure functions: no database, easy to test.
//   concept chunks in order, a recall step after every two chunks (and after the last), then the formula card, then the solved examples.
const byPlace = (a, b) => a.position - b.position || a.id.localeCompare(b.id);

// items: [{ id, kind, position, data }] -> parts: [{ id, order, kind, title, body, ...extras }]
function buildParts(topicSlug, items) {
  const of = (kind) => items.filter((i) => i.kind === kind).sort(byPlace);
  const notes = of('concept_note'), formulas = of('formula_card'), examples = of('solved_example');
  if (!notes.length) return [];                              // a lesson needs at least one concept chunk
  const parts = [];
  const add = (p) => parts.push({ id: `${topicSlug}-${parts.length}`, order: parts.length, body: '', formula: null, blank: null, ...p });
  let pending = [];
  notes.forEach((n, i) => {
    const d = n.data;
    add({ kind: 'concept', title: d.heading, body: d.text, diagram: d.diagram ? { src: d.diagram.dataUrl, alt: d.diagram.alt } : null });
    if (d.recallQuestion?.trim()) pending.push({ question: d.recallQuestion, answer: d.recallAnswer });
    if (pending.length && (i % 2 === 1 || i === notes.length - 1)) { add({ kind: 'check', title: 'Recall', recall: pending }); pending = []; }
  });
  if (formulas.length) add({ kind: 'formula', title: 'Formula card', formulas: formulas.map((f) => ({ tex: f.data.formula, meaning: f.data.meaning, example: f.data.example })) });
  examples.forEach((e, i) => {
    const d = e.data;
    add({ kind: 'example', title: examples.length > 1 ? `Solved example ${i + 1}` : 'Solved example',
      example: { problem: d.problem, steps: d.steps, fadeStep: d.fadeStep, fadeAnswer: d.fadeAnswer || null, whyPrompt: d.whyPrompt || null, shortcut: d.shortcut || null } });
  });
  return parts;
}

// The same lesson in the older block format, for screens that still read it.
function asBlocks(part) {
  if (part.kind === 'concept') return [{ type: 'p', text: part.body }];
  if (part.recall) return [{ type: 'callout', lines: part.recall.map((r) => `Recall: ${r.question}`) }];
  if (part.formulas) return [{ type: 'formula', items: part.formulas.map((f) => `${f.meaning}: ${f.tex}`) }];
  const e = part.example;
  return [{ type: 'p', text: e.problem }, { type: 'callout', lines: e.steps }];
}

// Map(topic slug -> parts) for every topic that has a published lesson. Pass a slug to look at one topic only.
async function authoredLessons(db, slug = null) {
  const rows = (await db.query(`SELECT external_id AS id, kind, topic_slug AS "topicSlug", position, data FROM lesson_items ${slug ? 'WHERE topic_slug = $1' : ''}`, slug ? [slug] : [])).rows;
  const byTopic = new Map();
  for (const r of rows) byTopic.set(r.topicSlug, [...(byTopic.get(r.topicSlug) ?? []), r]);
  const out = new Map();
  for (const [topic, items] of byTopic) { const parts = buildParts(topic, items); if (parts.length) out.set(topic, parts); }
  return out;
}

module.exports = { buildParts, asBlocks, authoredLessons };
