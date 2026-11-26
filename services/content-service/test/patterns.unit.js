// Company pattern rules, no database needed:  node test/patterns.unit.js
const { present, checkPattern } = require('../src/lib/patterns');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x).slice(0, 300)}`); };
const tracks = ['F', 'Q', 'L', 'N', 'V', 'D'];
const sec = (name, questions, trackCodes = ['Q']) => ({ name, questions, trackCodes });
const codes = (p) => p.map((x) => x.code);

const tcs = present({ code: 'TCS', name: 'TCS', secondsPerQuestion: 75, active: true, notes: null, updatedAt: null },
  [{ position: 1, name: 'Numerical Ability', questions: 8, trackCodes: ['Q', 'D'] }, { position: 2, name: 'Verbal Ability', questions: 6, trackCodes: ['V'] }, { position: 3, name: 'Reasoning Ability', questions: 6, trackCodes: ['L'] }]);
check('totals: TCS is 20 questions and 25 minutes at 75 s', tcs.totalQuestions === 20 && tcs.totalMinutes === 25, tcs);
check('every section carries the pattern\'s seconds per question (the shape the engine reads)', tcs.sections.every((s) => s.secondsPerQuestion === 75) && tcs.company === 'TCS');
check('minutes keep one decimal', present({ code: 'X', name: 'X', secondsPerQuestion: 70, active: true }, [{ position: 1, name: 'A', questions: 7, trackCodes: ['Q'] }]).totalMinutes === 8.2);

check('a normal pattern passes', checkPattern({ sections: [sec('A', 5), sec('B', 5, ['L', 'N'])] }, { trackCodes: tracks }).length === 0);
check('repeated section name refused (any case)', codes(checkPattern({ sections: [sec('Verbal', 5), sec('verbal ', 4)] }, { trackCodes: tracks })).includes('DUPLICATE_SECTION'));
check('a track that does not exist refused', codes(checkPattern({ sections: [sec('A', 5, ['Z'])] }, { trackCodes: tracks })).includes('UNKNOWN_TRACK'));
check('the same track twice refused', codes(checkPattern({ sections: [sec('A', 5, ['Q', 'Q'])] }, { trackCodes: tracks })).includes('DUPLICATE_TRACK'));
check('more than 200 questions refused', codes(checkPattern({ sections: [sec('A', 100), sec('B', 100), sec('C', 1)] }, { trackCodes: tracks })).includes('TOO_MANY_QUESTIONS'));

console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
