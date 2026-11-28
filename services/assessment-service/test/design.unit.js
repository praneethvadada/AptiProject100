// Test design rules (R-17): node test/design.unit.js
const B = require('../src/lib/blueprint');
const E = require('../src/lib/engine');
const D = require('../src/lib/design');
const baseline = require('../src/seed/baseline-questions');
const parallel = require('../src/seed/parallel-questions');

let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 700)}`); };
const asBank = (qs) => qs.map((q) => ({ ...q, id: q.ref, section: B.sectionOf(q.topicCode), source: 'sample' }));
const first = asBank(baseline.questions()), second = asBank(parallel.questions()), bank = [...first, ...second];
const byId = new Map(bank.map((q) => [q.id, q]));
const seq = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const tally = (xs) => Object.entries(xs.reduce((c, x) => ({ ...c, [x]: (c[x] ?? 0) + 1 }), {})).sort().join('|');

// ---- the second set of samples ----
check('no two samples share a reference or wording', new Set(bank.map((q) => q.ref)).size === bank.length && new Set(bank.map((q) => q.stem + JSON.stringify([q.context, q.options.map((o) => o.text).sort()]))).size === bank.length);
check('every new sample has a topic, four different options, one right answer and a solution', second.every((q) => q.topicSlug && new Set(q.options.map((o) => o.text)).size === 4 && q.options.some((o) => o.key === q.correctKey) && q.solution), second.filter((q) => !q.topicSlug).map((q) => q.ref));
const right = (q) => q.options.find((o) => o.key === q.correctKey).text;
const bare = (s) => String(s).replace(/,/g, '');
const wrong = second.filter((q) => q.check && !bare(right(q)).startsWith(bare(q.check())));
check(`recomputed answers agree (${second.filter((q) => q.check).length} numeric questions)`, wrong.length === 0, wrong.map((q) => [q.ref, String(q.check()), right(q)]));
check('right answers are spread over A to D', Math.min(...['A', 'B', 'C', 'D'].map((k) => second.filter((q) => q.correctKey === k).length)) > second.length / 6);

// ---- the final test is a parallel form (BT-06) ----
check('the samples can give every baseline a parallel form', D.finalGaps(bank).length === 0, D.finalGaps(bank).slice(0, 6));
check('the first samples alone cannot, and what is missing is named', D.finalGaps(first).length > 0 && D.finalGaps(first).every((m) => m.section && m.level));
const problems = [];
for (let i = 1; i <= 200; i++) {
  const random = seq(i * 7919);
  const strong = Object.keys(B.SECTIONS).filter(() => random() < 0.5);
  const one = E.pickStage(1, bank, { random }), two = E.pickStage(2, bank, { strong, used: one.ids, random });
  const parts = [one, two].map((p, n) => ({ stage: n + 1, secondsAllowed: B.secondsFor(B.stageOf(n + 1)), questions: p.ids.map((id) => byId.get(id)) }));
  const f = D.parallelForm(parts, bank, { random });
  const had = new Set([...one.ids, ...two.ids]);
  f.sections.forEach((s, n) => {
    const asked = parts[n].questions, got = s.questionIds.map((id) => byId.get(id));
    if (tally(got.map((q) => `${q.section}:${q.level}`)) !== tally(asked.map((q) => `${q.section}:${q.level}`))) problems.push([i, n, 'difficulty', tally(got.map((q) => `${q.section}:${q.level}`))]);
    if (tally(got.map((q) => q.topicCode)) !== tally(asked.map((q) => q.topicCode))) problems.push([i, n, 'topics', tally(got.map((q) => q.topicCode)), tally(asked.map((q) => q.topicCode))]);
    if (got.map((q) => q.section).filter((x, k, a) => x !== a[k - 1]).join() !== asked.map((q) => q.section).filter((x, k, a) => x !== a[k - 1]).join()) problems.push([i, n, 'section order']);
    for (const set of new Set(got.map((q) => q.setId).filter(Boolean))) {
      const at = got.map((q, k) => (q.setId === set ? k : -1)).filter((k) => k >= 0);
      if (at.at(-1) - at[0] !== at.length - 1 || got.slice(at[0], at.at(-1) + 1).some((q, k) => k && q.setPos < got[at[0] + k - 1].setPos)) problems.push([i, n, 'set split']);
    }
    if (got.some((q) => had.has(q.id))) problems.push([i, n, 'repeats a baseline question']);
  });
  if (f.missing.length || new Set(f.sections.flatMap((s) => s.questionIds)).size !== 55 || f.sections.map((s) => s.minutes).join() !== '26,32') problems.push([i, 'shape', f.missing]);
}
check('200 baselines: same parts, times, sections, topics and difficulty, never the same question', problems.length === 0, problems.slice(0, 4));

// ---- shapes of the other tests (AS-01) ----
const WEEK = { F: 1, Q: 5, L: 6, N: 8, V: 4, D: 9 };
const topics = Object.entries(baseline.SLUGS).map(([code, slug], i) => ({ slug, code, name: slug, trackCode: code[0], week: WEEK[code[0]] + (Number(code.slice(1)) > 15 ? 4 : 0), position: i, targetSeconds: code[0] === 'F' ? null : 60, drill: code[0] === 'F' }));
const slugs = new Set(topics.map((t) => t.slug));
const patterns = [{ code: 'TCS', name: 'TCS', secondsPerQuestion: 75, sections: [{ name: 'Numerical Ability', questions: 8, trackCodes: ['Q', 'D'] }, { name: 'Verbal Ability', questions: 6, trackCodes: ['V'] }, { name: 'Reasoning Ability', questions: 6, trackCodes: ['L'] }] }];
const ctx = { topics, patterns, bank };
check('sharing out keeps the total', D.share(30, [10, 30, 20, 11, 7]).join() === '4,11,8,4,3' && D.share(5, [1, 1, 1]).join() === '2,2,1' && D.share(3, [0, 0]).join() === '0,0');
const topic = D.draftFor({ type: 'topic', topicSlug: 'percentages' }, ctx);
check('a topic test: 10 questions, a time from the topic’s target', topic.sections[0].questions === 10 && topic.minutes === 10 && topic.timing === 'total', topic);
check('a drill topic is allowed a minute a question', D.draftFor({ type: 'topic', topicSlug: 'fractions', questions: 4 }, ctx).minutes === 4);
check('an unknown topic is refused', D.draftFor({ type: 'topic', topicSlug: 'nothing' }, ctx).error?.field === 'topicSlug');
const four = D.draftFor({ type: 'check', week: 4 }, ctx), ten = D.draftFor({ type: 'check', week: 10 }, ctx);
const weekOf = new Map(topics.map((t) => [t.slug, t.week]));
check('a progress check covers only what was taught by then, 30 questions in 35 minutes', four.sections.reduce((n, s) => n + s.questions, 0) === 30 && four.minutes === 35 && four.sections.every((s) => s.topics.every((t) => weekOf.get(t) <= 4)), four);
check('a later check covers more', ten.sections.length > four.sections.length && ten.sections.flatMap((s) => s.topics).length > four.sections.flatMap((s) => s.topics).length);
check('checks are in weeks 4, 7 and 10 only', D.draftFor({ type: 'check', week: 5 }, ctx).error?.field === 'week');
const full = D.draftFor({ type: 'full_mock' }, ctx);
check('a full mock: the five areas, timed section by section', full.timing === 'sections' && full.sections.map((s) => `${s.questions}/${s.minutes}`).join(' ') === '15/12 15/18 10/12 10/8 5/8' && full.minutes === 58, full);
const tcs = D.draftFor({ type: 'company_mock', company: 'TCS' }, ctx), tcsFull = D.draftFor({ type: 'company_mock', company: 'TCS', version: 'full' }, ctx);
check('a company mock follows the pattern: sections, counts and 75 seconds a question', tcs.sections.map((s) => `${s.name}:${s.questions}/${s.minutes}`).join() === 'Numerical Ability:8/10,Verbal Ability:6/8,Reasoning Ability:6/8' && tcs.minutes === 26, tcs);
check('its tracks decide the topics', tcs.sections[0].topics.every((t) => 'QD'.includes(topics.find((x) => x.slug === t).trackCode)) && tcs.sections[1].topics.every((t) => topics.find((x) => x.slug === t).trackCode === 'V'));
check('the full version is three times the classroom one', tcsFull.sections.map((s) => s.questions).join() === '24,18,18');
check('an unknown company is refused', D.draftFor({ type: 'company_mock', company: 'NOPE' }, ctx).error?.field === 'company');

const draft = (over) => ({ type: 'full_mock', timing: 'total', minutes: 10, sections: [{ name: 'One', topics: ['percentages'], questions: 4, minutes: null, levels: null }], ...over });
check('a sound draft has no problems', D.problemsIn(draft(), slugs).length === 0);
const bad = D.problemsIn(draft({ timing: 'sections', sections: [{ name: 'One', topics: ['nothing'], questions: 4, minutes: null, levels: { 2: 3 } }, { name: 'one', topics: [], questions: 250, minutes: 1, levels: null }] }), slugs);
check('problems are named: topic, levels, section time, repeated name, no topic, too long', ['sections.0.topics', 'sections.0.levels', 'sections.0.minutes', 'sections.1.name', 'sections.1.topics', 'sections'].every((f) => bad.some((p) => p.field === f)), bad);

// ---- slots, and forms of equal difficulty (AS-02) ----
const compiled = D.compile(tcsFull.sections, bank);
const count = (slots, i) => slots.filter((s) => s.section === i).reduce((n, s) => n + (s.size ?? 1), 0);
check('every section of the full mock can be filled', compiled.gaps.length === 0 && tcsFull.sections.every((s, i) => count(compiled.slots, i) === s.questions), compiled.gaps);
check('a section of mathematics and data opens with a data set', compiled.slots.some((s) => s.section === 0 && s.size >= 2 && s.topic === 'tables'), compiled.slots.filter((s) => s.size));
const spread = tally(D.compile([tcs.sections[2]], bank).slots.map((s) => s.topic)).split('|').map((x) => Number(x.split(',')[1]));
check('topics are spread: no topic twice before the others are asked', Math.max(...spread) === 1, spread);
const exact = D.compile([{ name: 'Q', topics: topics.filter((t) => t.trackCode === 'Q').map((t) => t.slug), questions: 10, levels: { 2: 6, 3: 4 } }], bank);
check('asked-for numbers of each level are kept', exact.gaps.length === 0 && tally(exact.slots.map((s) => s.level)) === '2,6|3,4', exact);
const short = D.compile([{ name: 'Percentages', topics: ['percentages'], questions: 10, levels: null }, { name: 'Easy', topics: ['probability'], questions: 2, levels: { 1: 2 } }], bank);
check('a shortage is reported by section and level', short.gaps.length === 2 && short.gaps[0].missing === 10 - count(short.slots, 0) && short.gaps[1].level === 1 && short.gaps[1].missing === 2, short.gaps);
const twice = D.compile([{ name: 'A', topics: ['probability'], questions: 3, levels: null }, { name: 'B', topics: ['probability'], questions: 3, levels: null }], bank);
check('two sections never count on the same question', twice.slots.length === 4 && twice.gaps.length === 1 && twice.gaps[0].missing === 2, twice);

const test = { sections: tcsFull.sections, slots: compiled.slots, timing: 'sections' };
const forms = Array.from({ length: 100 }, (_, i) => D.formFor(test, bank, { random: seq(i * 104729 + 1) }));
const shape = (f) => f.sections.map((s) => tally(s.questionIds.map((id) => `${byId.get(id).topicSlug}:${byId.get(id).level}`))).join(' / ');
const levelShape = (f) => f.sections.map((s) => tally(s.questionIds.map((id) => byId.get(id).level))).join(' / ');
check('100 students: every form complete, no question twice', forms.every((f) => !f.missing.length && new Set(f.sections.flatMap((s) => s.questionIds)).size === 60));
check('each with the same topics and difficulty in every section', new Set(forms.map(levelShape)).size === 1 && new Set(forms.map(shape)).size === 1, [...new Set(forms.map(levelShape))]);
check('but their own questions and order', new Set(forms.map((f) => f.sections.map((s) => s.questionIds.join()).join())).size === 100 && new Set(forms.map((f) => [...f.sections[0].questionIds].sort().join())).size > 20);
check('a data set stays together and in order', forms.every((f) => { const ids = f.sections[0].questionIds, at = ids.map((id, k) => (byId.get(id).setId ? k : -1)).filter((k) => k >= 0); return at.length >= 2 && at.at(-1) - at[0] === at.length - 1 && at.every((k, n) => !n || byId.get(ids[k]).setPos > byId.get(ids[k - 1]).setPos); }));
check('section times are kept', forms[0].sections.map((s) => s.minutes).join() === tcsFull.sections.map((s) => s.minutes).join());
const one = { sections: [{ name: 'P', topics: ['percentages', 'averages'], questions: 1 }], slots: [{ section: 0, topic: 'percentages', level: 2 }], timing: 'total' };
const mine = bank.filter((q) => q.topicSlug === 'percentages' && q.level === 2);
check('a question not seen before comes first', Array.from({ length: 20 }, (_, i) => D.formFor(one, bank, { seen: new Set([mine[0].id]), random: seq(i + 3) }).sections[0].questionIds[0]).every((id) => id === mine[1].id), mine.map((q) => q.id));
const authored = { ...mine[0], id: 'authored-1', source: 'authored' };
check('an authored question is used before a sample', D.formFor(one, [...bank, authored]).sections[0].questionIds[0] === 'authored-1');
const gone = bank.filter((q) => !(q.topicSlug === 'percentages' && q.level === 2));
const stand = D.formFor(one, gone);
check('if a topic has run out, the section’s other topic stands in at the same level', !stand.missing.length && byId.get(stand.sections[0].questionIds[0]).topicSlug === 'averages' && byId.get(stand.sections[0].questionIds[0]).level === 2);
check('and if nothing fits, it says so', D.formFor(one, bank.filter((q) => q.level !== 2)).missing.length === 1);

if (fails) process.exit(1);
console.log('All passed');
