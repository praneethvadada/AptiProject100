// Batch result rules (R-21): node test/batch.unit.js
const B = require('../src/lib/batch');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x)}`); };

const s = (name, status, marks, percent) => ({ name, status, marks, percent });
const rows = [s('Dev', 'finished', 5, 50), s('Asha', 'not_taken'), s('Bala', 'finished', 8, 80), s('Chitra', 'finished', 5, 50), s('Esha', 'running'), s('Farid', 'finished', -1, 0)];
const r = B.rank(rows);
check('ranked by marks; equal marks share a rank and the next one skips', r.map((x) => `${x.name}:${x.rank}`).join() === 'Bala:1,Chitra:2,Dev:2,Farid:4,Esha:null,Asha:null', r);
const sum = B.summary(rows);
check('the summary counts everyone and averages the finished', sum.students === 6 && sum.finished === 4 && sum.running === 1 && sum.notTaken === 1 && sum.average === 45 && sum.median === 50 && sum.highest === 80 && sum.lowest === 0, sum);
check('with no one finished there are no figures', B.summary([s('A', 'not_taken')]).average === null && B.summary([]).highest === null);

const a = (userId, questionId, topicSlug, optionKey, seconds = 30) => ({ userId, questionId, topicSlug, optionKey, correct: optionKey === 'A', seconds });
const answers = [
  ...['u1', 'u2', 'u3', 'u4', 'u5'].map((u, i) => a(u, 'q1', 'ratio', i === 0 ? 'A' : 'B', 10 * (i + 1))),
  a('u1', 'q2', 'averages', 'A'), a('u2', 'q2', 'averages', 'A'), a('u3', 'q2', 'averages', null, 0),
  a('u4', 'q3', 'averages', 'C'),
];
const map = B.heatMap(answers);
check('topics: the batch’s share right, weakest first', map.topics.map((t) => `${t.slug}:${t.correct}/${t.total}:${t.percent}`).join() === 'ratio:1/5:20,averages:2/4:50', map.topics);
check('and each student’s own, topic by topic', map.byStudent.get('u1').ratio.join('/') === '1/1' && map.byStudent.get('u3').averages.join('/') === '0/1' && !map.byStudent.get('u5').averages);
const Q = new Map(['q1', 'q2', 'q3'].map((id) => [id, { stem: id, topicSlug: 'x', level: 2, correctKey: 'A', options: ['A', 'B', 'C', 'D'].map((key) => ({ key, text: key })) }]));
const q = B.questionStats(answers, Q);
check('questions: the least often right first', q.map((x) => `${x.id}:${x.percent}`).join() === 'q3:0,q1:20,q2:67', q);
const q1 = q.find((x) => x.id === 'q1');
check('how many chose each option, and the typical time of those who answered', q1.options.map((o) => o.count).join() === '1,4,0,0' && q1.medianSeconds === 30 && q.find((x) => x.id === 'q2').answered === 2, q1);
check('a question most get wrong, preferring one wrong option, is flagged', q1.flags.join() === 'hard,wrong_preferred', q1.flags);
check('with too few students nothing is flagged', q.find((x) => x.id === 'q3').flags.length === 0);

if (fails) process.exit(1);
console.log('All passed');
