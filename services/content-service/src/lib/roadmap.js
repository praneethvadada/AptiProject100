// Roadmap rules (spec 7.4, LP-01). Pure functions: no database, easy to test.
//
// A topic is { slug, code, name, trackCode, week, position, targetSeconds, prerequisites: [slug] }.
// validateRoadmap returns { errors, warnings }. Errors block a save; warnings are shown to the admin.

function validateRoadmap(topics, { maxWeek = 16, trackCodes = null } = {}) {
  const errors = [];
  const warnings = [];
  const err = (code, message, extra = {}) => errors.push({ code, message, ...extra });
  const warn = (code, message, extra = {}) => warnings.push({ code, message, ...extra });

  const bySlug = new Map();
  const byCode = new Map();
  for (const t of topics) {
    if (bySlug.has(t.slug)) err('DUPLICATE_SLUG', `Two topics use the id "${t.slug}".`, { slug: t.slug });
    bySlug.set(t.slug, t);
    if (t.code) {
      if (byCode.has(t.code)) err('DUPLICATE_CODE', `Two topics use the code ${t.code}.`, { slug: t.slug, topicCode: t.code });
      byCode.set(t.code, t);
    }
  }
  const label = (t) => (t.code ? `${t.code} ${t.name}` : t.name);

  for (const t of topics) {
    if (trackCodes && t.trackCode && !trackCodes.includes(t.trackCode)) err('UNKNOWN_TRACK', `${label(t)} is in a track (${t.trackCode}) that does not exist.`, { slug: t.slug });
    if (t.code && t.trackCode && t.code[0] !== t.trackCode) warn('CODE_TRACK_MISMATCH', `${label(t)}: the code starts with ${t.code[0]} but the topic is in track ${t.trackCode}.`, { slug: t.slug });
    if (t.week > maxWeek) err('WEEK_TOO_LATE', `${label(t)} is in week ${t.week}; the longest programme is ${maxWeek} weeks.`, { slug: t.slug });

    const seen = new Set();
    for (const p of t.prerequisites || []) {
      if (seen.has(p)) { err('DUPLICATE_PREREQUISITE', `${label(t)} lists the same prerequisite twice.`, { slug: t.slug, prerequisite: p }); continue; }
      seen.add(p);
      const pt = bySlug.get(p);
      if (p === t.slug) { err('SELF_PREREQUISITE', `${label(t)} cannot be its own prerequisite.`, { slug: t.slug }); continue; }
      if (!pt) { err('UNKNOWN_PREREQUISITE', `${label(t)} needs "${p}", which is not in the roadmap.`, { slug: t.slug, prerequisite: p }); continue; }
      if (pt.week > t.week) err('PREREQUISITE_TOO_LATE', `${label(t)} is in week ${t.week} but its prerequisite ${label(pt)} is in week ${pt.week}.`, { slug: t.slug, prerequisite: p });
      else if (pt.week === t.week && pt.position >= t.position) warn('SAME_WEEK_ORDER', `${label(t)} comes before its prerequisite ${label(pt)} in week ${t.week}.`, { slug: t.slug, prerequisite: p });
    }
  }

  for (const cycle of findCycles(topics, bySlug)) {
    err('LOOP', `These topics depend on each other in a loop: ${cycle.map((s) => label(bySlug.get(s))).join(' → ')}.`, { cycle });
  }
  return { errors, warnings };
}

// One representative cycle per strongly connected group (Tarjan), shown as a closed path.
function findCycles(topics, bySlug) {
  const edges = new Map(topics.map((t) => [t.slug, (t.prerequisites || []).filter((p) => bySlug.has(p) && p !== t.slug)]));
  let index = 0;
  const idx = new Map(), low = new Map(), onStack = new Set(), stack = [], groups = [];
  const visit = (v) => {
    idx.set(v, index); low.set(v, index); index++;
    stack.push(v); onStack.add(v);
    for (const w of edges.get(v)) {
      if (!idx.has(w)) { visit(w); low.set(v, Math.min(low.get(v), low.get(w))); }
      else if (onStack.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
    }
    if (low.get(v) === idx.get(v)) {
      const group = [];
      let w;
      do { w = stack.pop(); onStack.delete(w); group.push(w); } while (w !== v);
      if (group.length > 1) groups.push(group);
    }
  };
  for (const t of topics) if (!idx.has(t.slug)) visit(t.slug);
  return groups.map((g) => {
    const inGroup = new Set(g);
    const path = [g[0]];
    let cur = g[0];
    for (let i = 0; i < g.length; i++) {
      const next = edges.get(cur).find((p) => inGroup.has(p) && (p === g[0] || !path.includes(p)));
      if (!next) break;
      path.push(next);
      if (next === g[0]) break;
      cur = next;
    }
    return path;
  });
}

// Turn the spec's references (a code like "Q3" or an id like "percentages") into slugs.
function resolveRef(ref, topics) {
  const r = String(ref).trim();
  return (topics.find((t) => t.slug === r) || topics.find((t) => t.code && t.code.toLowerCase() === r.toLowerCase()) || {}).slug || null;
}

module.exports = { validateRoadmap, findCycles, resolveRef };
