// Taking-a-test rules (R-18): node test/exam.unit.js
const X = require('../src/lib/exam');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x)}`); };
const M = 60_000, now = 1_000 * M;
const o = (from, to) => ({ opensAt: now + from * M, closesAt: to === null ? null : now + to * M });

check('no openings: not for this student', X.availability([], now).state === 'none');
check('inside the window: open', X.availability([o(-5, 30)], now).state === 'open');
check('before it: coming', X.availability([o(5, 30)], now).state === 'upcoming');
check('after it: closed', X.availability([o(-60, -1)], now).state === 'missed' && X.availability([o(-60, 0)], now).state === 'missed');
check('of several open ones the longest is used, and a later one does not hide it', X.availability([o(-5, 10), o(-5, null), o(60, 90)], now).closesAt === null && X.availability([o(-9, -1), o(60, 90)], now).state === 'upcoming');

check('attempts: the most any open window allows', X.availability([{ ...o(-5, 30), attempts: 1 }, { ...o(-5, 10), attempts: 3 }, { ...o(-50, -10), attempts: 5 }], now).attempts === 3);
check('and one when nothing says otherwise', X.availability([o(-5, 30)], now).attempts === 1 && X.availability([], now).attempts === 1 && X.availability([{ ...o(5, 30), attempts: 2 }], now).attempts === 2);

const form = { sections: [{ name: 'A', minutes: 10, questionIds: ['1', '2'] }, { name: 'B', minutes: 26.5, questionIds: ['3'] }] };
const timed = X.partsFor({ timing: 'sections', title: 'T', minutes: 36 }, form), whole = X.partsFor({ timing: 'total', title: 'T', minutes: 30 }, form);
check('timed sections: one part each, with its own time', timed.map((p) => `${p.stage}:${p.title}:${p.seconds}`).join() === '1:A:600,2:B:1590');
check('one clock: a single part with every question in section order', whole.length === 1 && whole[0].seconds === 1800 && whole[0].questionIds.join() === '1,2,3');
check('a part ends after its time, or when the window closes', X.deadline(now, 600, null) === now + 600_000 && X.deadline(now, 600, now + 100_000) === now + 100_000 && X.deadline(now, 600, now - 5) === now);
check('starting late leaves what the window leaves (L15-S3)', X.secondsIfStartedNow(timed, now, now + 20 * M) === 1200 && X.secondsIfStartedNow(timed, now, null) === 2190 && X.secondsIfStartedNow(timed, now, now - 1) === 0);
check('the next section starts when asked, else after a short gap', X.nextStart(now - 1000, now, true) === now && X.nextStart(now - 1000, now, false) === null && X.nextStart(now - 61_000, now, false) === now - 1000);

const part = { deadlineAt: now, submittedHow: null }, ended = { deadlineAt: now, submittedHow: 'time' };
const judge = (p, at, sent, heard) => X.judge(p, { at: now + at }, now + sent, now + heard);
check('while the part runs, an answer is kept', judge(part, -60_000, -59_000, -70_000) === 'ok');
check('given in time and a few seconds on the way: kept', judge(ended, -1000, 5000, 4000) === 'ok');
check('given after the end: not counted (L15-S4)', judge(ended, 3000, 4000, 2000) === 'time_up');
check('held without a connection, sent soon after: kept', judge(ended, -60_000, 4 * M, -90_000) === 'ok');
check('the same, but the phone was in touch after the end: refused', judge(ended, -60_000, 4 * M, 30_000) === 'time_up');
check('sent more than ten minutes late: refused', judge(ended, -60_000, 11 * M, -90_000) === 'time_up');
check('after the student submitted: refused', judge({ deadlineAt: now, submittedHow: 'student' }, -60_000, -30_000, -40_000) === 'submitted');

const qs = new Map(['1', '2', '3'].map((id) => [id, { correctKey: 'A', topicSlug: `t${id}`, level: 2 }]));
const given = new Map([['1', { optionKey: 'A', seconds: 20 }], ['2', { optionKey: 'B', seconds: 30 }], ['3', { optionKey: null, seconds: 5 }]]);
const r = X.mark(form.sections, qs, given, 0.25);
check('a right answer scores 1, a wrong one loses the share, none scores 0', r.score.marks === 0.75 && r.score.outOf === 3 && r.score.correct === 1 && r.score.wrong === 1 && r.score.unanswered === 1 && r.score.percent === 25, r.score);
check('section by section, with time spent', r.sections[0].marks === 0.75 && r.sections[0].seconds === 50 && r.sections[1].unanswered === 1 && r.sections[1].marks === 0, r.sections);
check('thirds are rounded to hundredths', X.mark(form.sections, qs, new Map([['1', { optionKey: 'B' }], ['2', { optionKey: 'B' }]]), 0.333).score.marks === -0.67);
check('marks may fall below zero, the percentage does not', X.mark(form.sections, qs, new Map([['1', { optionKey: 'B' }]]), 1).score.percent === 0);
check('each question is kept for the analysis to come', r.items.length === 3 && r.items[1].topicSlug === 't2' && r.items[1].correct === false && r.items[2].answered === false);

if (fails) process.exit(1);
console.log('All passed');
