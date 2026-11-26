// How a lesson is put together from published items (LN-02..06). No database:  node test/lessons.unit.js
const { buildParts, asBlocks } = require('../src/lib/lessons');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x).slice(0, 400)}`); };
const note = (id, position, recall = true, extra = {}) => ({ id, kind: 'concept_note', position, data: { heading: `H${id}`, text: `Text ${id}`, recallQuestion: recall ? `Q${id}?` : '', recallAnswer: recall ? `A${id}` : '', diagram: null, ...extra } });
const formula = (id, position) => ({ id, kind: 'formula_card', position, data: { formula: 'a^2', meaning: `M${id}`, example: 'e' } });
const example = (id, position) => ({ id, kind: 'solved_example', position, data: { problem: `P${id}`, steps: ['s1', 's2'], fadeStep: 1, fadeAnswer: '', whyPrompt: 'Why?', shortcut: '' } });
const kinds = (p) => p.map((x) => x.kind).join(',');

const parts = buildParts('t', [example('e1', 1), formula('f2', 2), note('n3', 3), note('n1', 1), formula('f1', 1), note('n2', 2)]);
check('order: chunks by place, a recall after every two and after the last, formula card, examples', kinds(parts) === 'concept,concept,check,concept,check,formula,example', kinds(parts));
check('chunks follow their place numbers', parts.filter((p) => p.kind === 'concept').map((p) => p.title).join() === 'Hn1,Hn2,Hn3');
check('the first recall asks about both chunks before it, the second about the last', parts[2].recall.map((r) => r.question).join() === 'Qn1?,Qn2?' && parts[4].recall.length === 1 && parts[4].recall[0].answer === 'An3');
check('one formula card holds every formula, in order', parts[5].formulas.map((f) => f.meaning).join() === 'Mf1,Mf2');
check('parts are numbered from zero with unique ids', parts.every((p, i) => p.order === i && p.id === `t-${i}`));
check('a solved example keeps the step to fill in', parts[6].example.fadeStep === 1 && parts[6].example.steps.length === 2 && parts[6].example.fadeAnswer === null && parts[6].title === 'Solved example');
check('chunks without a recall question add no recall step', kinds(buildParts('t', [note('a', 1, false), note('b', 2, false)])) === 'concept,concept');
check('a recall written on the first of a pair is still asked after the pair', kinds(buildParts('t', [note('a', 1, true), note('b', 2, false), note('c', 3, false)])) === 'concept,concept,check,concept');
check('no concept chunk, no lesson', buildParts('t', [formula('f', 1), example('e', 1)]).length === 0);
check('a diagram travels with its description', buildParts('t', [note('a', 1, false, { diagram: { dataUrl: 'data:image/png;base64,AA', alt: 'A square' } })])[0].diagram.alt === 'A square');
check('older screens get blocks for every part', parts.every((p) => asBlocks(p).length >= 1 && asBlocks(p).every((b) => ['p', 'callout', 'formula'].includes(b.type))));
console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
