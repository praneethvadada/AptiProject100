// R-17 test design (AS-01, AS-02; spec 8.3, 17): what each kind of test looks like, and how every student gets a set of
// equal difficulty. A test is compiled once into slots (section, topic, difficulty); each student's form fills the same
// slots with questions of their own, in their own order. Pure functions.
const B = require('./blueprint');
const E = require('./engine');

const TYPES = ['topic', 'check', 'full_mock', 'company_mock', 'final'];
const CHECK_WEEKS = [4, 7, 10];
const LEVELS = [1, 2, 3];
// The specification gives no figures for these (to confirm with CCC).
const DEFAULTS = { topicQuestions: 10, drillSeconds: 60, checkQuestions: 30, checkMinutes: 35, fullMockFactor: 3 };
const AREAS = [
  { key: 'foundations', name: 'Foundations', tracks: ['F'] }, { key: 'quant', name: 'Quantitative aptitude', tracks: ['Q'] },
  { key: 'logical', name: 'Logical and non-verbal reasoning', tracks: ['L', 'N'] }, { key: 'verbal', name: 'Verbal ability', tracks: ['V'] },
  { key: 'di', name: 'Data interpretation', tracks: ['D'] },
];
const DATA_TRACK = 'D';

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
// Shares `total` out in proportion to the weights, in whole numbers (largest remainder).
function share(total, weights) {
  const all = sum(weights);
  if (!all) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / all);
  const out = exact.map(Math.floor);
  const order = exact.map((e, i) => [e - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const rest = total - sum(out);
  for (let k = 0; k < rest; k++) out[order[k % order.length][1]]++;
  return out;
}

const inRoadmapOrder = (topics) => [...topics].sort((a, b) => a.week - b.week || (a.position ?? 0) - (b.position ?? 0) || a.slug.localeCompare(b.slug));

/**
 * The starting shape of a new test; every part of it can be changed while the test is a draft.
 * input: { type, topicSlug, week, company, version, questions }. topics: the roadmap. patterns: company patterns. bank: questions.
 * Returns { title, sections, timing, minutes, meta } or { error: { field, message } }.
 */
function draftFor(input, { topics, patterns = [], bank = [] }) {
  const fail = (field, message) => ({ error: { field, message } });
  const ordered = inRoadmapOrder(topics);
  const slugsOf = (tracks) => ordered.filter((t) => tracks.includes(t.trackCode)).map((t) => t.slug);
  const section = (name, slugs, questions, minutes = null) => ({ name, topics: slugs, questions, minutes, levels: null });

  if (input.type === 'topic') {
    const t = topics.find((x) => x.slug === input.topicSlug);
    if (!t) return fail('topicSlug', 'Choose a topic.');
    const questions = input.questions ?? DEFAULTS.topicQuestions;
    const seconds = t.drill || !t.targetSeconds ? DEFAULTS.drillSeconds : t.targetSeconds;
    return { title: `Topic test: ${t.name}`, sections: [section(t.name, [t.slug], questions)], timing: 'total', minutes: Math.ceil((questions * seconds) / 60), meta: { topicSlug: t.slug } };
  }

  if (input.type === 'check') {
    if (!CHECK_WEEKS.includes(input.week)) return fail('week', `Progress checks are in weeks ${CHECK_WEEKS.join(', ')}.`);
    // Spec 8.3: the topics taught so far. Only areas with questions for those topics get a section.
    const asked = new Set(bank.map((q) => q.topicSlug));
    const covered = ordered.filter((t) => t.week <= input.week);
    const areas = AREAS.map((a) => ({ ...a, mine: covered.filter((t) => a.tracks.includes(t.trackCode)) })).filter((a) => a.mine.some((t) => asked.has(t.slug)));
    if (!areas.length) return fail('week', 'There are no assessment questions yet for the topics taught by then.');
    const questions = input.questions ?? DEFAULTS.checkQuestions;
    const counts = share(questions, areas.map((a) => a.mine.length));
    return { title: `Progress check, week ${input.week}`, sections: areas.map((a, i) => section(a.name, a.mine.map((t) => t.slug), counts[i])).filter((s) => s.questions),
      timing: 'total', minutes: Math.max(1, Math.round((questions * DEFAULTS.checkMinutes) / DEFAULTS.checkQuestions)), meta: { week: input.week } };
  }

  if (input.type === 'full_mock') {
    const sections = AREAS.map((a) => section(B.SECTIONS[a.key].name, slugsOf(a.tracks), B.SECTIONS[a.key].count, B.SECTIONS[a.key].minutes));
    return { title: 'Full mock test', sections, timing: 'sections', minutes: sum(sections.map((s) => s.minutes)), meta: {} };
  }

  if (input.type === 'company_mock') {
    const p = patterns.find((x) => x.code === input.company);
    if (!p) return fail('company', 'Choose a company pattern.');
    const version = input.version ?? 'classroom';
    // Spec 17 gives the classroom counts only; the full version is that many times over until the administrator says otherwise.
    const factor = version === 'full' ? DEFAULTS.fullMockFactor : 1;
    const sections = p.sections.map((s) => section(s.name, slugsOf(s.trackCodes), s.questions * factor, Math.ceil((s.questions * factor * p.secondsPerQuestion) / 60)));
    return { title: `${p.name} mock (${version} version)`, sections, timing: 'sections', minutes: sum(sections.map((s) => s.minutes)),
      meta: { company: p.code, version, secondsPerQuestion: p.secondsPerQuestion } };
  }

  if (input.type === 'final') {
    // Spec 8.3: a parallel form of the baseline, so it takes its shape from each student's own baseline.
    const s = B.summary();
    return { title: 'Final test', sections: [], timing: 'sections', minutes: sum(s.parts.map((p) => p.minutes)), meta: { parallelOf: 'baseline' } };
  }
  return fail('type', 'Unknown kind of test.');
}

// What is wrong with a draft's shape: [{ field, message }].
function problemsIn(test, topicSlugs) {
  const out = [];
  const add = (field, message) => out.push({ field, message });
  if (test.type === 'final') return out;
  if (!test.sections.length) add('sections', 'A test needs at least one section.');
  const names = new Set();
  test.sections.forEach((s, i) => {
    const at = `sections.${i}`;
    if (names.has(s.name.trim().toLowerCase())) add(`${at}.name`, `Two sections are called "${s.name}".`);
    names.add(s.name.trim().toLowerCase());
    if (!s.topics.length) add(`${at}.topics`, `${s.name}: choose at least one topic.`);
    const unknown = s.topics.filter((t) => !topicSlugs.has(t));
    if (unknown.length) add(`${at}.topics`, `${s.name}: ${unknown.join(', ')} is not a roadmap topic.`);
    if (s.levels && sum(LEVELS.map((l) => s.levels[l] ?? 0)) !== s.questions) add(`${at}.levels`, `${s.name}: the numbers of easy, medium and hard questions must add up to ${s.questions}.`);
    if (test.timing === 'sections' && !s.minutes) add(`${at}.minutes`, `${s.name}: give the section a time, or time the test as a whole.`);
  });
  if (sum(test.sections.map((s) => s.questions)) > 200) add('sections', 'A test has at most 200 questions.');
  if (test.timing === 'total' && !test.minutes) add('minutes', 'Give the test a time.');
  return out;
}

// ---- the question bank, as singles and as sets (questions sharing a passage or table, asked together) ----
function index(bank) {
  const singles = bank.filter((q) => !q.setId);
  const bySet = new Map();
  for (const q of bank) if (q.setId) bySet.set(q.setId, [...(bySet.get(q.setId) ?? []), q]);
  const sets = [...bySet.entries()].map(([id, list]) => {
    const questions = [...list].sort((a, b) => a.setPos - b.setPos);
    return { id, questions, topicSlug: questions[0].topicSlug, section: questions[0].section, level: Math.round(sum(questions.map((q) => q.level)) / questions.length) };
  });
  return { singles, sets };
}

/**
 * Turns the sections into slots every student's form must fill: { section, topic, level } or { section, topic, level, size }
 * for a set. Questions are reserved as slots are made, so a form can always be filled without repeating one.
 * Topics are spread as evenly as the bank allows. A section with `levels` gets exactly those; otherwise any level.
 * Returns { slots, gaps: [{ section, name, level, missing }] }.
 */
function compile(sections, bank) {
  const { singles, sets } = index(bank);
  const free = new Map();                           // "topic|level" -> singles not yet reserved
  for (const q of singles) free.set(`${q.topicSlug}|${q.level}`, (free.get(`${q.topicSlug}|${q.level}`) ?? 0) + 1);
  const usedSets = new Set();
  const slots = [], gaps = [];

  sections.forEach((s, i) => {
    const used = new Map(s.topics.map((t) => [t, 0]));
    const setsHere = () => sets.filter((x) => !usedSets.has(x.id) && used.has(x.topicSlug));
    const takeSet = (set, want) => {
      const size = Math.min(want, set.questions.length);
      usedSets.add(set.id); used.set(set.topicSlug, used.get(set.topicSlug) + size);
      slots.push({ section: i, topic: set.topicSlug, level: set.level, size });
      return size;
    };
    // Takes up to `want` questions at the given levels; returns how many are still wanted.
    const fill = (levels, want) => {
      while (want > 0) {
        // The topic asked least so far; among those, the one with most to choose from (more variety between students).
        const options = s.topics.flatMap((t) => levels.map((l) => ({ t, l, n: free.get(`${t}|${l}`) ?? 0 }))).filter((o) => o.n > 0)
          .sort((a, b) => used.get(a.t) - used.get(b.t) || b.n - a.n);
        if (options.length) {
          const { t, l } = options[0];
          free.set(`${t}|${l}`, free.get(`${t}|${l}`) - 1); used.set(t, used.get(t) + 1);
          slots.push({ section: i, topic: t, level: l }); want--;
          continue;
        }
        const set = setsHere().find((x) => levels.includes(x.level));
        if (!set) break;
        want -= takeSet(set, want);
      }
      return want;
    };

    // A section mixing data interpretation with other tracks (as company patterns do) opens with a short data set.
    const levelsWanted = s.levels ? LEVELS.filter((l) => s.levels[l]) : LEVELS;
    let setTaken = 0, setLevel = null;
    const tracks = new Set(bank.filter((q) => used.has(q.topicSlug)).map((q) => String(q.topicCode)[0]));
    if (tracks.has(DATA_TRACK) && tracks.size > 1) {
      const set = setsHere().find((x) => levelsWanted.includes(x.level));
      if (set) { setLevel = set.level; setTaken = takeSet(set, Math.min(s.questions, s.levels?.[set.level] ?? s.questions, Math.max(2, Math.round(s.questions / 4)))); }
    }
    if (s.levels) {
      for (const l of levelsWanted) {
        const missing = fill([l], s.levels[l] - (l === setLevel ? setTaken : 0));
        if (missing > 0) gaps.push({ section: i, name: s.name, level: l, missing });
      }
    } else {
      // Medium first when it is on offer, then the rest, in proportion to what the bank holds.
      const onOffer = LEVELS.map((l) => s.topics.reduce((n, t) => n + (free.get(`${t}|${l}`) ?? 0), 0) + sum(setsHere().filter((x) => x.level === l).map((x) => x.questions.length)));
      const counts = share(Math.max(0, s.questions - setTaken), onOffer);
      let missing = s.questions - setTaken - sum(counts);
      LEVELS.forEach((l, k) => { missing += fill([l], counts[k]); });
      missing = fill(LEVELS, missing);
      if (missing > 0) gaps.push({ section: i, name: s.name, level: null, missing });
    }
  });
  return { slots, gaps };
}

// ---- one student's form ----
const shuffle = (list, random) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Questions this student has not seen come first, authored ones before samples; otherwise by chance.
function choose(list, seen, random) {
  const rank = (x) => { const qs = x.questions ?? [x]; return (qs.some((q) => seen.has(q.id)) ? 2 : 0) + (qs.some((q) => q.source === 'sample') ? 1 : 0); };
  const best = Math.min(...list.map(rank));
  const pool = list.filter((x) => rank(x) === best);
  return pool[Math.floor(random() * pool.length)];
}

/**
 * Fills a compiled test's slots for one student. If a slot's topic has run out since the test was published (a question
 * withdrawn), another topic of the same section at the same level stands in. Question order is shuffled within each section;
 * a set stays together and in order.
 * Returns { sections: [{ name, minutes, questionIds }], missing: [slot] }.
 */
function formFor(test, bank, { seen = new Set(), random = Math.random } = {}) {
  const { singles, sets } = index(bank);
  const taken = new Set(), missing = [];
  const units = test.sections.map(() => []);
  // Sets first: a single must never take the place a set needs.
  for (const slot of [...test.slots].sort((a, b) => (b.size ? 1 : 0) - (a.size ? 1 : 0))) {
    const section = test.sections[slot.section];
    const topicsFirst = [[slot.topic], section.topics];
    let unit = null;
    for (const topics of topicsFirst) {
      const fits = slot.size
        ? sets.filter((s) => topics.includes(s.topicSlug) && s.level === slot.level && s.questions.length >= slot.size && !s.questions.some((q) => taken.has(q.id)))
        : singles.filter((q) => topics.includes(q.topicSlug) && q.level === slot.level && !taken.has(q.id));
      if (fits.length) { const x = choose(fits, seen, random); unit = x.questions ? x.questions.slice(0, slot.size) : [x]; break; }
    }
    if (!unit) { missing.push(slot); continue; }
    unit.forEach((q) => taken.add(q.id));
    units[slot.section].push(unit);
  }
  return { sections: test.sections.map((s, i) => ({ name: s.name, minutes: test.timing === 'sections' ? s.minutes : null, questionIds: shuffle(units[i], random).flat().map((q) => q.id) })), missing };
}

/**
 * The final test for one student (BT-06): the same parts, sections, times and difficulty as their baseline, with other
 * questions. Each question is matched by topic and level; failing the topic, by section and level.
 * parts: [{ stage, secondsAllowed, questions: [{ id, section, topicCode, level, setId }] }] as the student was asked them.
 */
function parallelForm(parts, bank, { seen = new Set(), random = Math.random } = {}) {
  const { singles, sets } = index(bank);
  const taken = new Set(parts.flatMap((p) => p.questions.map((q) => q.id)));        // never a baseline question again
  const usedSets = new Set(parts.flatMap((p) => p.questions.map((q) => q.setId)).filter(Boolean));
  const missing = [];
  const sections = parts.map((p) => {
    const byArea = new Map(p.questions.map((q) => [q.section, []]));               // areas keep the baseline's order
    const put = (area, unit) => { unit.forEach((x) => taken.add(x.id)); byArea.get(area).push(unit); };
    const singlesLike = (q, test) => singles.filter((x) => !taken.has(x.id) && x.level === q.level && test(x));
    // Questions of the same topic first, for all of them, so that a stand-in never takes one another question needs.
    const unmatched = [];
    for (const q of p.questions.filter((x) => !x.setId)) {
      const fits = singlesLike(q, (x) => x.topicCode === q.topicCode);
      if (fits.length) put(q.section, [choose(fits, seen, random)]); else unmatched.push(q);
    }
    for (const q of unmatched) {
      const fits = singlesLike(q, (x) => x.section === q.section);
      if (fits.length) put(q.section, [choose(fits, seen, random)]);
      else missing.push({ stage: p.stage, section: q.section, level: q.level, topic: q.topicCode });
    }
    for (const setId of new Set(p.questions.map((q) => q.setId).filter(Boolean))) {
      const asked = p.questions.filter((q) => q.setId === setId), { section: area, level } = asked[0];
      const fits = sets.filter((x) => x.section === area && x.questions.length >= asked.length && !usedSets.has(x.id) && !x.questions.some((y) => taken.has(y.id)));
      const same = fits.filter((x) => x.level === level);
      if (!fits.length) { missing.push({ stage: p.stage, section: area, level, set: asked.length }); continue; }
      const chosen = choose(same.length ? same : fits, seen, random);
      usedSets.add(chosen.id); put(area, chosen.questions.slice(0, asked.length));
    }
    return { name: B.stageOf(p.stage).title, minutes: Math.round((p.secondsAllowed / 60) * 100) / 100, questionIds: [...byArea.values()].flatMap((units) => shuffle(units, random).flat().map((x) => x.id)) };
  });
  return { sections, missing };
}

// A repeatable run of numbers, so that checking the bank gives the same answer each time.
const seeded = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/**
 * Can every baseline be given a parallel form? Tries many possible baselines (every mix of medium and hard second
 * parts is possible) and returns what is missing, each kind once.
 */
function finalGaps(bank, runs = 64) {
  const random = seeded(17), found = new Map();
  const byId = new Map(bank.map((q) => [q.id, q]));
  const areas = Object.keys(B.SECTIONS);
  for (let i = 0; i < runs; i++) {
    // Runs 0 and 1: all medium, all hard; then random mixes of strong areas.
    const strong = i === 0 ? [] : i === 1 ? areas : areas.filter(() => random() < 0.5);
    const one = E.pickStage(1, bank, { random });
    const two = E.pickStage(2, bank, { strong, used: one.ids, random });
    if (one.missing.length || two.missing.length) return [{ baseline: true, missing: [...one.missing, ...two.missing] }];
    const parts = [one, two].map((p, n) => ({ stage: n + 1, secondsAllowed: B.secondsFor(B.stageOf(n + 1)), questions: p.ids.map((id) => byId.get(id)) }));
    for (const m of parallelForm(parts, bank, { random }).missing) found.set(JSON.stringify(m), m);
  }
  return [...found.values()];
}

module.exports = { TYPES, CHECK_WEEKS, LEVELS, DEFAULTS, AREAS, share, draftFor, problemsIn, compile, formFor, parallelForm, finalGaps };
