// Rules for taking a staff test (R-18; AS-04, AS-05; wireframes L15, L15-S1..S4): the window, the clock of each part,
// which saved answers count, and the marks. Pure functions; times are milliseconds by the server's clock.
const { SAVE_GRACE_MS, LATE_SYNC_MS } = require('./engine');

const TRANSIT_MS = 15_000;            // an answer given in time may take this long to arrive and still count
const SECTION_GAP_MS = 60_000;        // a timed section starts when the phone asks for it, at the latest this long after the last one ended

/**
 * Where a student stands with a test's windows. openings: [{ opensAt, closesAt|null, attempts }] meant for them.
 * Returns { state: 'open' | 'upcoming' | 'missed' | 'none', opensAt, closesAt, attempts }. Of several open windows the
 * one that closes last is used. `attempts` is how many the student may make in all: the most any of those windows allows.
 */
function availability(openings, now) {
  const last = (o) => o.closesAt ?? Infinity;
  const open = openings.filter((o) => o.opensAt <= now && now < last(o)).sort((a, b) => last(b) - last(a))[0];
  const most = (list) => Math.max(1, ...list.map((o) => o.attempts ?? 1));
  if (open) return { state: 'open', opensAt: open.opensAt, closesAt: open.closesAt, attempts: most(openings.filter((o) => o.opensAt <= now && now < last(o))) };
  const next = openings.filter((o) => o.opensAt > now).sort((a, b) => a.opensAt - b.opensAt)[0];
  if (next) return { state: 'upcoming', opensAt: next.opensAt, closesAt: next.closesAt, attempts: next.attempts ?? 1 };
  const past = [...openings].sort((a, b) => last(b) - last(a))[0];
  return past ? { state: 'missed', opensAt: past.opensAt, closesAt: past.closesAt, attempts: most(openings) } : { state: 'none', opensAt: null, closesAt: null, attempts: 1 };
}

/** The parts of an attempt: one per section when each is timed, otherwise one holding every section. */
function partsFor(test, form) {
  if (test.timing === 'sections') return form.sections.map((s, i) => ({ stage: i + 1, title: s.name, seconds: Math.round(s.minutes * 60), questionIds: s.questionIds }));
  return [{ stage: 1, title: test.title, seconds: test.minutes * 60, questionIds: form.sections.flatMap((s) => s.questionIds) }];
}

/** When a part started at `startAt` ends: after its time, or when the window closes if that comes first. */
const deadline = (startAt, seconds, closesAt) => Math.max(startAt, Math.min(startAt + seconds * 1000, closesAt ?? Infinity));

/** Seconds a student starting now would really have, section by section. */
function secondsIfStartedNow(parts, now, closesAt) {
  const whole = parts.reduce((n, p) => n + p.seconds, 0);
  return closesAt === null ? whole : Math.min(whole, Math.max(0, Math.floor((closesAt - now) / 1000)));
}

/**
 * When the part after one that ended at `endedAt` should start, or null for "not yet": at once if the student's phone is
 * asking, otherwise after a short gap, so that a moment without a connection does not eat the next section's time.
 */
const nextStart = (endedAt, now, asking) => (asking ? now : now >= endedAt + SECTION_GAP_MS ? endedAt + SECTION_GAP_MS : null);

/**
 * May this saved answer be kept? It must have been given before the part ended. Sent later, it counts only if it was
 * still on its way (a few seconds), or the phone had not been heard from since before the end (it had no connection)
 * and sends it within ten minutes. part: { deadlineAt, submittedHow }; heardAt: the last time the phone was heard from.
 * Returns 'ok', 'submitted' or 'time_up'.
 */
function judge(part, change, now, heardAt) {
  if (part.submittedHow === 'student') return 'submitted';
  if (!part.submittedHow && now <= part.deadlineAt) return 'ok';
  if (change.at > part.deadlineAt) return 'time_up';
  if (now <= part.deadlineAt + TRANSIT_MS) return 'ok';
  return heardAt <= part.deadlineAt + SAVE_GRACE_MS && now <= part.deadlineAt + LATE_SYNC_MS ? 'ok' : 'time_up';
}

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * One mark for a right answer, `negative` of a mark off for a wrong one, nothing for none.
 * sections: [{ name, questionIds }]; questions: Map id -> { correctKey, topicSlug, level }; answers: Map id -> { optionKey, seconds }.
 */
function mark(sections, questions, answers, negative) {
  const items = [];
  const rows = sections.map((s, i) => {
    const t = { name: s.name, total: s.questionIds.length, correct: 0, wrong: 0, unanswered: 0, seconds: 0 };
    for (const id of s.questionIds) {
      const q = questions.get(id), a = answers.get(id);
      const answered = !!a?.optionKey, correct = answered && a.optionKey === q.correctKey, seconds = a?.seconds ?? 0;
      t[correct ? 'correct' : answered ? 'wrong' : 'unanswered']++; t.seconds += seconds;
      items.push({ section: i, questionId: id, topicSlug: q.topicSlug, level: q.level, answered, correct, seconds });
    }
    return { ...t, marks: round2(t.correct - negative * t.wrong) };
  });
  const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  const total = sum('total'), marks = round2(sum('correct') - negative * sum('wrong'));
  return {
    score: { marks, outOf: total, correct: sum('correct'), wrong: sum('wrong'), unanswered: sum('unanswered'), percent: total ? Math.round((Math.max(0, marks) / total) * 100) : 0 },
    negative, sections: rows, items,
  };
}

module.exports = { TRANSIT_MS, SECTION_GAP_MS, availability, partsFor, deadline, secondsIfStartedNow, nextStart, judge, mark };
