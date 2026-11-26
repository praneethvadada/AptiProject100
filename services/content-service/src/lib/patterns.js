// Company pattern rules (A-12, spec section 17). Pure functions: no database, easy to test.

// Shape a stored pattern the way screens and other services read it.
function present(p, sections) {
  const secs = sections.map((s) => ({ position: s.position, name: s.name, questions: s.questions, trackCodes: s.trackCodes, secondsPerQuestion: p.secondsPerQuestion }));
  const totalQuestions = secs.reduce((n, s) => n + s.questions, 0);
  return { code: p.code, name: p.name, company: p.name, secondsPerQuestion: p.secondsPerQuestion, active: p.active, notes: p.notes ?? null,
    sections: secs, totalQuestions, totalMinutes: Math.round((totalQuestions * p.secondsPerQuestion) / 6) / 10, updatedAt: p.updatedAt };
}

// Checks what the field types cannot: names that repeat and tracks that do not exist.
// Returns a list of { field, code, message } (empty = fine).
function checkPattern(p, { trackCodes }) {
  const problems = [];
  const add = (field, code, message) => problems.push({ field, code, message });
  const names = new Set();
  p.sections.forEach((s, i) => {
    const key = s.name.trim().toLowerCase();
    if (names.has(key)) add(`sections.${i}.name`, 'DUPLICATE_SECTION', `Two sections are called "${s.name}".`);
    names.add(key);
    const unknown = s.trackCodes.filter((t) => !trackCodes.includes(t));
    if (unknown.length) add(`sections.${i}.trackCodes`, 'UNKNOWN_TRACK', `${s.name}: ${unknown.join(', ')} is not a track.`);
    if (new Set(s.trackCodes).size !== s.trackCodes.length) add(`sections.${i}.trackCodes`, 'DUPLICATE_TRACK', `${s.name}: a track is listed twice.`);
  });
  const total = p.sections.reduce((n, s) => n + s.questions, 0);
  if (total > 200) add('sections', 'TOO_MANY_QUESTIONS', `The test has ${total} questions; the most allowed is 200.`);
  return problems;
}

module.exports = { present, checkPattern };
