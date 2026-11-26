import { describe, expect, it } from 'vitest';
import { sameAnswer, clockText, timerState, firstUnanswered, dayText, mergeAnswers, stillWaiting, reviewSummary, secondsLeft, layoutRoadmap, edgePath, RoadmapView, joinCodeKey, ageOn, maskMobile, normaliseJoinCode, normaliseMobile, weekStartIST, hoursHint, normaliseEmail, maskEmail } from './index';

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
