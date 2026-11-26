// Roadmap rules, no database needed:  node test/roadmap.unit.js
const { validateRoadmap, resolveRef } = require('../src/lib/roadmap');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x).slice(0, 300)}`); };
const t = (slug, code, week, position, prerequisites = [], trackCode = code[0]) => ({ slug, code, name: slug.toUpperCase(), trackCode, week, position, targetSeconds: 45, prerequisites });
const codes = (r) => r.errors.map((e) => e.code);

let r = validateRoadmap([t('a', 'Q1', 1, 1), t('b', 'Q2', 2, 1, ['a']), t('c', 'Q3', 2, 2, ['a', 'b'])]);
check('a clean roadmap has no errors or warnings', r.errors.length === 0 && r.warnings.length === 0, r);

r = validateRoadmap([t('a', 'Q1', 1, 1, ['b']), t('b', 'Q2', 1, 2, ['a'])]);
check('a two-topic loop is found and named', codes(r).includes('LOOP') && /A.*B|B.*A/.test(r.errors.find((e) => e.code === 'LOOP').message), r);

r = validateRoadmap([t('a', 'Q1', 1, 1, ['c']), t('b', 'Q2', 2, 1, ['a']), t('c', 'Q3', 3, 1, ['b'])]);
check('a three-topic loop is found once', codes(r).filter((c) => c === 'LOOP').length === 1, r);

r = validateRoadmap([t('a', 'Q1', 1, 1, ['a'])]);
check('a topic cannot need itself', codes(r).includes('SELF_PREREQUISITE') && !codes(r).includes('LOOP'), r);

r = validateRoadmap([t('a', 'Q1', 5, 1), t('b', 'Q2', 2, 1, ['a'])]);
check('a topic before its prerequisite is refused', codes(r).includes('PREREQUISITE_TOO_LATE'), r);

r = validateRoadmap([t('a', 'Q1', 2, 2), t('b', 'Q2', 2, 1, ['a'])]);
check('same week, wrong order is only a warning', r.errors.length === 0 && r.warnings.some((w) => w.code === 'SAME_WEEK_ORDER'), r);

r = validateRoadmap([t('a', 'Q1', 1, 1, ['zzz'])]);
check('unknown prerequisite is refused', codes(r).includes('UNKNOWN_PREREQUISITE'), r);

r = validateRoadmap([t('a', 'Q1', 1, 1), t('b', 'Q1', 1, 2)]);
check('duplicate code is refused', codes(r).includes('DUPLICATE_CODE'), r);

r = validateRoadmap([t('a', 'Q1', 20, 1)]);
check('week beyond the longest programme is refused', codes(r).includes('WEEK_TOO_LATE'), r);

r = validateRoadmap([t('a', 'Q1', 1, 1, [], 'X')], { trackCodes: ['F', 'Q'] });
check('unknown track is refused', codes(r).includes('UNKNOWN_TRACK'), r);

r = validateRoadmap([t('a', 'Q1', 1, 1, [], 'L')]);
check('code letter not matching track is a warning', r.errors.length === 0 && r.warnings.some((w) => w.code === 'CODE_TRACK_MISMATCH'), r);

const list = [t('percentages', 'Q3', 1, 1)];
check('references resolve by code (any case) or id', resolveRef('q3', list) === 'percentages' && resolveRef('percentages', list) === 'percentages' && resolveRef('Q9', list) === null);

// ---- The specification data itself (section 7.4) ----
const { ROADMAP_ROWS, FLUENCY_TARGETS, SAMPLE_TO_CODE } = require('../src/seed/roadmap-spec');
const spec = ROADMAP_ROWS.map(([code, name, needs, week, secs], i) => ({ slug: code.toLowerCase(), code, name, trackCode: code[0], week, position: i + 1, targetSeconds: secs, prerequisites: needs.map((n) => n.toLowerCase()) }));
r = validateRoadmap(spec, { trackCodes: ['F', 'Q', 'L', 'N', 'V', 'D'] });
check('spec roadmap: 78 topics, no errors, no warnings', spec.length === 78 && r.errors.length === 0 && r.warnings.length === 0, r);
const perTrack = (c) => spec.filter((t) => t.trackCode === c).length;
check('spec roadmap: track sizes F10 Q30 L15 N5 V11 D7', ['F', 'Q', 'L', 'N', 'V', 'D'].map(perTrack).join() === '10,30,15,5,11,7', ['F', 'Q', 'L', 'N', 'V', 'D'].map(perTrack));
check('spec roadmap: codes are unique and every code exists once', new Set(spec.map((t) => t.code)).size === 78);
check('spec roadmap: Foundations are drills, every other topic has seconds', spec.filter((t) => t.trackCode === 'F').every((t) => t.targetSeconds === null) && spec.filter((t) => t.trackCode !== 'F').every((t) => Number.isInteger(t.targetSeconds)));
check('spec roadmap: every Foundations topic has a fluency target', Object.keys(FLUENCY_TARGETS).length === 10);
const by = Object.fromEntries(spec.map((t) => [t.code, t]));
check('spot checks against the table (Q9, L13, D1, V11)', by.Q9.prerequisites.join() === 'f4' && by.Q9.week === 4 && by.Q9.targetSeconds === 45
  && by.L13.prerequisites.join() === 'l12,q9,q17' && by.L13.week === 11 && by.D1.prerequisites.join() === 'f8,q5,q8,q9' && by.V11.targetSeconds === 75, [by.Q9, by.L13, by.D1, by.V11]);
check('every sample topic mapping points at a real spec code', Object.values(SAMPLE_TO_CODE).every((c) => by[c]));

console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
