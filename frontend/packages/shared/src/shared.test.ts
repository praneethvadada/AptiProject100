import { describe, expect, it } from 'vitest';
import { consentPoints, firstNameOf, lateJoinText, voteResultText, voteStillOpen, type LiveState, newId, eventsStillWaiting, focusText, durationText, solutionsText, openingView, type TestView, nextBatch, negativeText, windowText, lateText, lateAnswersText, addOp, dayPack, lightMode, markOnPhone, sendOutcome, sendWaiting, sentText, waitingText, withWaiting, type OutboxOp, sameAnswer, clockText, timerState, firstUnanswered, dayText, itemText, missionText, listText, speedSentence, bestText, areaSpeedText, mergeAnswers, stillWaiting, reviewSummary, secondsLeft, layoutRoadmap, edgePath, RoadmapView, joinCodeKey, ageOn, maskMobile, normaliseJoinCode, normaliseMobile, weekStartIST, hoursHint, normaliseEmail, maskEmail } from './index';

describe('mobile numbers', () => {
  it('accepts common ways of typing a number', () => {
    for (const s of ['9848012345', '+91 98480 12345', '098480-12345', '919848012345']) expect(normaliseMobile(s)).toBe('+919848012345');
  });
  it('rejects numbers that cannot be Indian mobiles', () => {
    for (const s of ['12345', '5848012345', '98480123456']) expect(normaliseMobile(s)).toBeNull();
  });
  it('masks as learners see it', () => expect(maskMobile('+919848012345')).toBe('98480 •• 345'));
});

describe('email', () => {
  it('normalises and masks', () => {
    expect(normaliseEmail(' Ananya.Rao@Gmail.com ')).toBe('ananya.rao@gmail.com');
    expect(normaliseEmail('not-an-email')).toBeNull();
    expect(maskEmail('ananya.rao@gmail.com')).toBe('an••••@gmail.com');
  });
});

describe('join codes', () => {
  it('forgives case and missing dashes', () => {
    expect(normaliseJoinCode('neb-vja-27b')).toBe('NEB-VJA-27B');
    expect(normaliseJoinCode(' NEB VJA 27B ')).toBe('NEB-VJA-27B');
    expect(joinCodeKey('neb-apsm-01')).toBe('NEBAPSM01');
  });
});

describe('dates', () => {
  it('works out age on a given day', () => {
    expect(ageOn(new Date('2009-12-08'), new Date('2026-12-07'))).toBe(16);
    expect(ageOn(new Date('2008-12-07'), new Date('2026-12-07'))).toBe(18);
    expect(ageOn(new Date('2008-12-08'), new Date('2026-12-07'))).toBe(17);
  });
  it('finds Monday in India time', () => {
    // Sunday 6 Dec 2026, 23:00 IST is still in the week starting Monday 30 Nov
    expect(weekStartIST(new Date('2026-12-06T17:30:00Z')).toISOString()).toBe('2026-11-29T18:30:00.000Z');
    // Monday 7 Dec 2026 00:30 IST starts a new week
    expect(weekStartIST(new Date('2026-12-06T19:00:00Z')).toISOString()).toBe('2026-12-06T18:30:00.000Z');
  });
  it('explains hours a week in daily minutes', () => expect(hoursHint(5)).toBe('About 60 minutes a day on 5 days. You can change this any time.'));
});

describe('roadmap map layout', () => {
  const t = (id: string, trackCode: string, week: number, position = 1) => ({ id, trackCode, week, position });
  const topics = [t('f1', 'F', 1), t('f2', 'F', 1, 2), t('q1', 'Q', 3), t('q2', 'Q', 3, 2), t('q3', 'Q', 3, 3), t('l1', 'L', 2), t('l2', 'L', 5)];
  const L = layoutRoadmap(topics, ['F', 'Q', 'L', 'N']);

  it('puts weeks in rows, top to bottom, and skips weeks with nothing in them', () => {
    expect(L.rows.map((r) => r.week)).toEqual([1, 2, 3, 5]);
    expect(L.rows.map((r) => r.y)).toEqual([...L.rows.map((r) => r.y)].sort((a, b) => a - b));
    expect(L.pos.q1!.y).toBe(L.rows[2]!.y);
  });
  it('gives each track a lane as wide as its busiest week, in track order, leaving out empty tracks', () => {
    expect(L.lanes.map((l) => l.code)).toEqual(['F', 'Q', 'L']);
    const [f, q, l] = L.lanes;
    expect(q!.width).toBeGreaterThan(f!.width);
    expect(q!.x).toBeGreaterThan(f!.x + f!.width);
    expect(l!.x).toBeGreaterThan(q!.x + q!.width);
  });
  it('never puts two topics in the same place', () => {
    const seen = new Set(Object.values(L.pos).map((p) => `${p.x},${p.y}`));
    expect(seen.size).toBe(topics.length);
  });
  it('lays topics of one week side by side, in their order', () => {
    expect(L.pos.q1!.x).toBeLessThan(L.pos.q2!.x);
    expect(L.pos.q2!.x).toBeLessThan(L.pos.q3!.x);
    expect(L.pos.q1!.y).toBe(L.pos.q3!.y);
  });
  it('is wide and tall enough to hold every topic', () => {
    for (const p of Object.values(L.pos)) {
      expect(p.x + L.opts.nodeW).toBeLessThanOrEqual(L.width);
      expect(p.y + L.opts.nodeH).toBeLessThanOrEqual(L.height);
    }
  });
  it('draws a line down for a later week and across for the same week', () => {
    expect(edgePath(L.pos.f1!, L.pos.q1!, L.opts)).toMatch(/^M [\d.]+ [\d.]+ C /);
    expect(edgePath(L.pos.q1!, L.pos.q2!, L.opts)).toMatch(/^M [\d.]+ [\d.]+ L /);
  });
  it('an empty roadmap does not break it', () => {
    const e = layoutRoadmap([], ['F']);
    expect(e.lanes).toEqual([]);
    expect(e.width).toBeGreaterThan(0);
  });
});

describe('roadmap data contract', () => {
  it('accepts a topic as the gateway sends it', () => {
    const ok = RoadmapView.safeParse({
      requiredLevel: 'practised', tracks: [{ code: 'Q', name: 'Quantitative aptitude', total: 30, practised: 0 }], phases: [{ position: 1, name: 'Foundations', fromWeek: 1, toWeek: 2 }],
      summary: { total: 1, notStarted: 0, locked: 1, learning: 0, practised: 0, mastered: 0, retained: 0 },
      topics: [{ id: 'percentages', code: 'Q9', name: 'Percentages', track: 'Quantitative aptitude', trackCode: 'Q', week: 4, position: 3, targetSeconds: 45, fluencyTarget: null, lessonStatus: 'published', status: 'not_started',
        locked: true, lock: { needs: [{ id: 'fractions', code: 'F4', name: 'Fractions', status: 'not_started' }], openedEarly: null }, prerequisites: ['fractions'], opens: [], questionCount: 12 }],
    });
    expect(ok.success).toBe(true);
  });
  it('refuses a level that does not exist', () => {
    expect(RoadmapView.safeParse({ requiredLevel: 'practised', tracks: [], phases: [], summary: {}, topics: [{ status: 'expert' }] }).success).toBe(false);
  });
});

describe('practice timer', () => {
  it('writes minutes and seconds', () => { expect(clockText(0)).toBe('0:00'); expect(clockText(65)).toBe('1:05'); expect(clockText(-7)).toBe('0:07'); });
  it('has no countdown on the Learning stage', () => { expect(timerState(500, null)).toEqual({ text: 'No timer: take your time', over: false }); });
  it('counts down and then says how far over', () => {
    expect(timerState(10, 68)).toEqual({ text: '0:58 left', over: false });
    expect(timerState(68, 68)).toEqual({ text: '0:00 left', over: false });
    expect(timerState(80, 68)).toEqual({ text: '0:12 over time', over: true });
  });
  it('resumes at the first question without an answer', () => {
    expect(firstUnanswered(['a', 'b', 'c'], [{ questionId: 'a' }])).toBe(1);
    expect(firstUnanswered(['a', 'b'], [{ questionId: 'b' }])).toBe(0);
    expect(firstUnanswered(['a'], [{ questionId: 'a' }])).toBe(-1);
  });
});

describe('a test running on a phone', () => {
  const c = (questionId: string, optionKey: 'A' | 'B' | null, at: number, flagged = false, seconds = 10) => ({ questionId, optionKey, flagged, seconds, at });
  it('shows waiting answers over the saved ones, keeping the longer time', () => {
    const saved = [{ questionId: 'q1', optionKey: 'A' as const, flagged: false, seconds: 40 }];
    expect(mergeAnswers(saved, { q1: c('q1', 'B', 5), q2: c('q2', 'A', 6) })).toEqual({ q1: { questionId: 'q1', optionKey: 'B', flagged: false, seconds: 40 }, q2: { questionId: 'q2', optionKey: 'A', flagged: false, seconds: 10 } });
  });
  it('forgets only what the server has heard about and has not changed since', () => {
    const sent = [c('q1', 'A', 1), c('q2', 'A', 2), c('q3', 'A', 3)];
    const now = { q1: c('q1', 'A', 1), q2: c('q2', 'B', 9), q3: c('q3', 'A', 3), q4: c('q4', 'A', 4) };
    expect(Object.keys(stillWaiting(now, sent, { saved: ['q1', 'q2'], rejected: [{ questionId: 'q3', reason: 'time_up' }] }))).toEqual(['q2', 'q4']);
  });
  it('sums up before submitting', () => {
    const qs = [{ id: 'a', no: 1 }, { id: 'b', no: 2 }, { id: 'c', no: 3 }];
    expect(reviewSummary(qs, { a: { questionId: 'a', optionKey: 'A', flagged: true, seconds: 1 }, b: { questionId: 'b', optionKey: null, flagged: false, seconds: 3 } })).toEqual({ answered: 1, total: 3, unanswered: [2, 3], flagged: [1] });
  });
  it('counts down by the server clock and stops at nothing', () => {
    expect(secondsLeft('2026-11-26T10:00:00.000Z', Date.parse('2026-11-26T09:59:00.400Z'))).toBe(60);
    expect(secondsLeft('2026-11-26T10:00:00.000Z', Date.parse('2026-11-26T10:05:00.000Z'))).toBe(0);
  });
});

describe('today’s plan in words', () => {
  const day = {
    date: '2026-11-26', minutes: { daily: 50, warmup: 8, review: 12, newLearning: 30 }, week: 4, totalWeeks: 12, streak: 9, remedial: null, done: 1, total: 4,
    topic: { id: 'percentages', code: 'Q9', name: 'Percentages', status: 'learning' as const, pace: 'Steady', timed: true },
    warmup: { focus: [{ id: 'a', code: 'F2', name: 'Tables, squares and cubes' }, { id: 'b', code: 'F4', name: 'Fractions' }] },
    items: [{ id: 'warmup' as const, minutes: 8, done: true }, { id: 'learn' as const, minutes: 15, done: false, fromPart: 3, toPart: 4, parts: 6 },
      { id: 'practise' as const, minutes: 15, done: false, questions: 10 }, { id: 'mistakes' as const, minutes: 12, done: false, due: 2 }],
  };
  it('names each item as on the wireframe', () => {
    expect(day.items.map((i) => itemText(i, day))).toEqual(['Warm-up: Tables, squares and cubes; Fractions', 'Learn: Percentages, parts 3 and 4', 'Practise: Percentages, 10 questions', 'Mistake book: 2 questions due']);
  });
  it('sums up the new learning and the time left', () => {
    expect(missionText(day)).toBe('Two lesson parts, then 10 questions at Steady pace. About 42 minutes for what is left today.');
    expect(missionText({ ...day, topic: { ...day.topic, timed: false }, items: [day.items[2]!] })).toBe('10 questions with no timer. About 15 minutes for what is left today.');
  });
});

describe('drills and speed in words', () => {
  const topic = (flag: 'accurate_slow' | 'fast_careless' | null, ratio: number, accuracyPercent: number, name: string) => ({ topic: { id: 'x', code: 'Q9', name }, answers: 10, accuracyPercent, medianSeconds: 63, targetSeconds: 45, ratio, flag, enough: true });
  it('says the two patterns as on the wireframe', () => {
    expect(speedSentence(topic('accurate_slow', 1.4, 90, 'Percentages'))).toBe('Accurate but slow in Percentages: 1.4 times the target. Speed drills will help.');
    expect(speedSentence(topic('fast_careless', 0.5, 48, 'Number series'))).toBe('Fast but careless in Number series: well under target time but 48% correct. Slow down a little and check each step.');
    expect(speedSentence(topic(null, 1, 90, 'Ratio'))).toBeNull();
  });
  it('puts an area’s speed in a few words, as in the table view', () => {
    expect([{ state: 'on_target' as const }, { state: 'slow' as const, ratio: 1.4 }, { state: 'careless' as const, accuracyPercent: 48 }, { state: 'not_started' as const }, { state: 'too_early' as const }].map(areaSpeedText))
      .toEqual(['On target', '1.4 × target', 'Fast, 48% correct', 'No answers yet', 'Too few answers']);
  });
  it('lists what was missed', () => {
    expect([listText(['23²']), listText(['23²', '27²']), listText(['a', 'b', 'c']), listText(['1', '2', '3', '4', '5', '6', '7'])]).toEqual(['23²', '23² and 27²', 'a, b and c', '1, 2, 3, 4, 5 and 2 more']);
  });
  it('tells a personal best, or what to beat', () => {
    const r = { correct: 26, answered: 28, total: null, newBest: true, previousBest: { correct: 24, seconds: 60 } };
    expect(bestText(r, 'Squares 1 to 30', true)).toBe('A new personal best on Squares 1 to 30. Your last best was 24.');
    expect(bestText({ ...r, newBest: false }, 'Squares', true)).toBe('Your best on Squares is 24.');
    expect(bestText({ ...r, previousBest: null }, 'Squares', true)).toBe('Your first personal best on Squares.');
    expect(bestText({ ...r, total: 20, answered: 10, newBest: false }, 'Calculation drill', false)).toBe('You stopped early, so this does not count as a personal best.');
    expect(bestText({ correct: 18, answered: 20, total: 20, newBest: true, previousBest: { correct: 18, seconds: 100 } }, 'Calculation drill', false)).toBe('A new personal best on Calculation drill. Your last best was 18 in 100 seconds.');
  });
});

describe('review dates', () => {
  it('are said in words, next to today', () => {
    const today = '2026-11-30';
    expect(['2026-11-30', '2026-12-01', '2026-12-03', '2026-11-29', '2026-11-27'].map((d) => dayText(d, today))).toEqual(['today', 'tomorrow', 'in 3 days', 'yesterday', '3 days ago']);
  });
});

describe('answers typed by a student', () => {
  it('forgive spacing, commas, case, signs and a final stop', () => {
    expect(sameAnswer(' 2,500 + 100 + 1 ', '2500+100+1')).toBe(true);
    expect(sameAnswer('2500 − 100.', '2500 - 100')).toBe(true);
    expect(sameAnswer('37.5%', '37.5')).toBe(true);
    expect(sameAnswer('Twelve', '12|twelve')).toBe(true);
  });
  it('do not accept something else or nothing', () => {
    expect(sameAnswer('', '12')).toBe(false);
    expect(sameAnswer('13', '12')).toBe(false);
    expect(sameAnswer('1.2', '12')).toBe(false);
  });
});

describe('work held on the phone (R-16)', () => {
  const meta = (id: string, userId = 'u1') => ({ id, userId, at: '2026-11-26T10:00:00.000Z' });
  const answer = (id: string, sessionId: string, questionId: string, userId = 'u1'): OutboxOp =>
    ({ ...meta(id, userId), type: 'answer', sessionId, body: { questionId, optionKey: 'B', sure: true, seconds: 20, answeredAt: '2026-11-26T10:00:00.000Z' } });
  const finish = (id: string, sessionId: string): OutboxOp => ({ ...meta(id), type: 'finish', sessionId });

  it('keeps one answer per question and one finish per session', () => {
    let q = [answer('1', 's1', 'q1')];
    q = addOp(q, answer('2', 's1', 'q1'));
    q = addOp(q, answer('3', 's1', 'q2'));
    q = addOp(q, finish('4', 's1'));
    q = addOp(q, finish('5', 's1'));
    expect(q.map((o) => o.id)).toEqual(['1', '3', '4']);
  });
  it('merges the lesson places of one topic into the furthest one', () => {
    const place = (id: string, chunkOrder: number, completed?: boolean): OutboxOp => ({ ...meta(id), type: 'progress', topicId: 't', body: { chunkOrder, completed } });
    const q = addOp(addOp([place('1', 3, true)], place('2', 1)), answer('3', 's1', 'q1'));
    expect(q[0]).toMatchObject({ id: '2', body: { chunkOrder: 3, completed: true } });
    expect(q).toHaveLength(2);
  });
  it('reads what a reply means', () => {
    expect([sendOutcome(200), sendOutcome(0), sendOutcome(409, 'already_answered'), sendOutcome(503, 'progress_unavailable'), sendOutcome(429), sendOutcome(401), sendOutcome(409, 'session_completed'), sendOutcome(404)])
      .toEqual(['sent', 'offline', 'sent', 'retry', 'retry', 'retry', 'refused', 'refused']);
  });
  it('sends in order, holds back only the group that must be retried, and stops when offline', async () => {
    const ops = [answer('1', 's1', 'q1'), answer('2', 's2', 'q1'), finish('3', 's1'), finish('4', 's2'), answer('5', 's3', 'q1', 'someone-else')];
    const tried: string[] = [], gone: string[] = [];
    const done = await sendWaiting(ops, 'u1', async (o) => { tried.push(o.id); return o.id === '1' ? 'retry' : 'sent'; }, (o) => gone.push(o.id));
    expect(tried).toEqual(['1', '2', '4']);            // s1 waits as a whole; another student's work is never sent
    expect(gone).toEqual(['2', '4']);
    expect(done.offline).toBe(false);
    const off = await sendWaiting(ops, 'u1', async () => 'offline', () => { throw new Error('nothing is settled offline'); });
    expect(off).toMatchObject({ offline: true, sent: [] });
  });
  it('drops what will never be accepted and says so', async () => {
    const done = await sendWaiting([answer('1', 's1', 'q1')], 'u1', async () => 'refused', () => {});
    expect(done.refused).toHaveLength(1);
  });
  it('says how much is waiting, and that it has gone', () => {
    const three = [answer('1', 's1', 'q1'), answer('2', 's1', 'q2'), answer('3', 's1', 'q3'), finish('4', 's1')];
    expect(waitingText(three)).toBe('3 answers are waiting to send.');
    expect(waitingText([three[0]!])).toBe('1 answer is waiting to send.');
    expect(waitingText([three[3]!])).toBe('Your work is waiting to send.');
    expect(waitingText([])).toBeNull();
    expect(sentText(three)).toBe('Back online. 3 answers sent.');
  });
  it('marks an answer on the phone as the server would', () => {
    const key = { correctKey: 'A' as const, solution: 'Because.', shortcut: null, mistakes: { B: { code: 'X', title: 'The mix-up', why: 'You swapped them.' } } };
    expect(markOnPhone(key, 'B', 50, 45, 4, 10)).toMatchObject({ correct: false, correctKey: 'A', chosenKey: 'B', mistake: { title: 'The mix-up' }, overTime: true, answered: 4, total: 10, remedials: [] });
    expect(markOnPhone(key, 'A', 500, null, 1, 10)).toMatchObject({ correct: true, mistake: null, overTime: false });
    expect(markOnPhone(key, 'C', 1, 45, 1, 10).mistake).toBeNull();
  });
  it('counts waiting answers as answered when a session is opened again', () => {
    const session = { session: { id: 's1' }, answers: [{ questionId: 'q1', optionKey: 'A', correct: true, sure: true, seconds: 5 }] } as never;
    const merged = withWaiting(session, [answer('1', 's1', 'q1'), answer('2', 's1', 'q2'), answer('3', 's2', 'q3')], () => false);
    expect((merged as { answers: { questionId: string; correct: boolean }[] }).answers.map((a) => [a.questionId, a.correct])).toEqual([['q1', true], ['q2', false]]);
  });
  it('picks what to put on the phone from today’s plan', () => {
    const item = (id: string, extra = {}) => ({ id, minutes: 5, done: false, ...extra });
    const day = { topic: { id: 'percentages', name: 'Percentages' }, items: [item('warmup', { done: true }), item('learn', { fromPart: 1, toPart: 2, parts: 4 }), item('practise', { questions: 15 }), item('review', { topics: 0 }), item('mistakes', { due: 0 })] } as never;
    expect(dayPack(day)).toEqual({ lesson: { id: 'percentages', name: 'Percentages' }, sessions: [
      { id: 'practise', name: 'Practise: Percentages', request: { topicId: 'percentages', count: 10 } },
      { id: 'review', name: 'Review', request: { kind: 'review' } }] });
  });
  it('turns light mode on by choice, or by itself on a slow connection', () => {
    expect([lightMode('on'), lightMode('off', { effectiveType: '2g' }), lightMode('auto', { effectiveType: '3g' }), lightMode('auto', { saveData: true, effectiveType: '4g' }), lightMode('auto', { effectiveType: '4g' }), lightMode('auto', null)])
      .toEqual(['chosen', 'off', 'slow', 'slow', 'off', 'off']);
  });
});

describe('taking a test (R-18)', () => {
  const held = (questionId: string, stage: number, no: number) => ({ questionId, stage, no, optionKey: 'A' as const, flagged: false, seconds: 5, at: 100 });
  it('sends the earliest part first, without the notes kept for the phone', () => {
    expect(nextBatch({})).toBeNull();
    const batch = nextBatch({ c: held('c', 2, 1), a: held('a', 1, 3), b: held('b', 1, 4) })!;
    expect(batch.stage).toBe(1);
    expect(batch.changes).toEqual([{ questionId: 'a', optionKey: 'A', flagged: false, seconds: 5, at: 100 }, { questionId: 'b', optionKey: 'A', flagged: false, seconds: 5, at: 100 }]);
  });
  it('opens with everything the phone has seen, even from an older copy of the page', () => {
    const a = (questionId: string, optionKey: 'A' | 'B') => ({ questionId, optionKey, flagged: false, seconds: 5 });
    const view = (stage: number, answers: ReturnType<typeof a>[], id = 't') => ({ id, part: { stage, answers } }) as unknown as TestView;
    const got = openingView(view(1, [a('q1', 'A')]), view(1, [a('q1', 'B'), a('q2', 'A')]));
    expect(got.part!.answers.map((x) => `${x.questionId}:${x.optionKey}`)).toEqual(['q1:B', 'q2:A']);
    expect(openingView(view(1, []), view(2, [a('q9', 'A')])).part!.stage).toBe(2);
    expect(openingView(view(3, []), view(2, [a('q9', 'A')])).part).toMatchObject({ stage: 3, answers: [] });
    expect(openingView(view(1, []), view(1, [a('q1', 'A')], 'another')).part!.answers).toEqual([]);
    expect(openingView(view(1, [a('q1', 'A')]), null).part!.answers).toHaveLength(1);
  });
  it('keeps screen events until the server has them as they now stand', () => {
    const e = (id: string, seconds: number) => ({ id, kind: 'left' as const, at: 1, seconds });
    expect(eventsStillWaiting([e('a', 0), e('b', 7), e('c', 0)], [e('a', 0), e('b', 0)])).toEqual([e('b', 7), e('c', 0)]);
  });
  it('tells the student what was recorded', () => {
    expect(focusText({ leaves: 0, awaySeconds: 0, fullscreenExits: 0 })).toBeNull();
    expect(focusText({ leaves: 1, awaySeconds: 0, fullscreenExits: 0 })).toBe('You left the test screen 1 time.');
    expect(focusText({ leaves: 2, awaySeconds: 80, fullscreenExits: 1 })).toBe('You left the test screen 2 times (1 min 20 s away) and left full screen 1 time.');
  });
  it('writes lengths of time shortly', () => {
    expect([0, 45, 60, 80, 600, 754].map(durationText)).toEqual(['0 s', '45 s', '1 min', '1 min 20 s', '10 min', '13 min']);
  });
  it('says when solutions open, or why they do not', () => {
    const now = '2026-12-07T04:00:00.000Z';
    expect(solutionsText({ open: false, opensAt: '2026-12-07T05:40:00.000Z', reason: 'window' }, now)).toBe('Solutions open at 11:10 am, ten minutes after the test closes for everyone.');
    expect(solutionsText({ open: false, opensAt: '2026-12-08T05:40:00.000Z', reason: 'window' }, now)).toContain('Tue, 8 Dec, 11:10 am');
    expect(solutionsText({ open: false, opensAt: null, reason: 'topic_test' }, now)).toContain('not shown for topic tests');
    expect(solutionsText({ open: false, opensAt: null, reason: 'no_closing_time' }, now)).toContain('no closing time');
    expect(solutionsText({ open: false, opensAt: null, reason: 'still_writing' }, now)).toContain('everyone has finished');
    expect(solutionsText({ open: true, opensAt: null, reason: 'open' }, now)).toContain('are open');
  });
  it('says the mark rule in words', () => {
    expect(negativeText(0)).toBe('No marks are taken off for wrong answers.');
    expect(negativeText(0.25)).toContain('takes off ¼ mark');
    expect(negativeText(0.333)).toContain('⅓');
    expect(negativeText(0.1)).toContain('0.1 mark');
  });
  it('says when a test can be taken', () => {
    const now = '2026-12-07T04:00:00.000Z';   // 9:30 am in India
    expect(windowText('2026-12-07T04:30:00.000Z', '2026-12-07T05:30:00.000Z', now)).toBe('Opens Mon, 7 Dec, 10:00 am · Closes 11:00 am');
    expect(windowText('2026-12-07T03:00:00.000Z', '2026-12-07T05:30:00.000Z', now)).toBe('Open until 11:00 am');
    expect(windowText(null, '2026-12-09T05:30:00.000Z', now)).toBe('Open until Wed, 9 Dec, 11:00 am');
    expect(windowText(null, null, now)).toBe('Open now');
    expect(windowText(null, '2026-12-07T03:00:00.000Z', now)).toBe('Closed 8:30 am');
  });
  it('explains a late start and answers that came too late', () => {
    expect(lateText({ seconds: 34 * 60, fullSeconds: 58 * 60 }, '2026-12-07T05:30:00.000Z')).toEqual({ title: 'You have 34 minutes', text: 'The window closes at 11:00 am, so your time ends then, not 58 minutes from now.' });
    expect(lateAnswersText([])).toBeNull();
    expect(lateAnswersText([9])).toBe('Question 9 was answered after the time ended, so it is not counted. Everything saved in time counts.');
    expect(lateAnswersText([9, 4, 9, 12])).toContain('Questions 4, 9 and 12 were');
  });
});

describe('ids made on the phone', () => {
  const form = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  it('are well formed with or without randomUUID (plain http has none)', () => {
    expect(newId()).toMatch(form);
    expect(newId({ getRandomValues: (a) => a.fill(255) })).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    expect(newId({})).toMatch(form);
    expect(new Set(Array.from({ length: 50 }, () => newId({}))).size).toBe(50);
  });
});

describe('live classroom', () => {
  const q = { no: 3, stem: 's', options: [], closesAt: null, myVote: 'B' as const, correctKey: 'B' as const };
  it('says when someone joined late', () => {
    expect(lateJoinText({ during: 3, missed: 2 })).toEqual({ title: 'You joined during question 3', text: 'You missed 2 questions.' });
    expect(lateJoinText({ during: null, missed: 1 })).toEqual({ title: 'You joined after the class began', text: 'You missed one question.' });
  });
  it('says how the student’s own vote went', () => {
    expect(voteResultText(q)).toEqual({ text: 'Your vote: B, correct.', right: true });
    expect(voteResultText({ ...q, myVote: 'A' })).toEqual({ text: 'Your vote: A. The answer is B.', right: false });
    expect(voteResultText({ ...q, myVote: null }).text).toContain('did not vote');
  });
  it('keeps sending a vote only while its question takes votes', () => {
    const s = { status: 'open', stage: 'voting', question: q } as unknown as LiveState;
    expect(voteStillOpen(s, 3)).toBe(true);
    expect(voteStillOpen(s, 2)).toBe(false);
    expect(voteStillOpen({ ...s, stage: 'closed' }, 3)).toBe(false);
    expect(voteStillOpen({ ...s, status: 'ended' }, 3)).toBe(false);
  });
});

describe('asking a guardian', () => {
  it('names the college only when it is known, and uses the first name', () => {
    expect(firstNameOf('  Kavya Reddy ')).toBe('Kavya');
    const known = consentPoints({ learnerName: 'Kavya Reddy', institution: 'Campus Vijayawada' });
    expect(known.map((p) => p.title)).toEqual(['What we keep', 'Why', 'Who sees it', 'How long', 'Your choice']);
    expect(known[2]!.text).toContain('trainers and programme administrators at Campus Vijayawada');
    expect(consentPoints({ learnerName: 'Kavya', institution: null })[2]!.text).not.toContain('trainers');
  });
});

