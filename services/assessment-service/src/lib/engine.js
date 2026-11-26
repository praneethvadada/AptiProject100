// The test engine's rules, as pure functions: choosing questions, accepting saved answers and scoring.
const B = require('./blueprint');

const SAVE_GRACE_MS = 3000;                 // an answer sent as the time ends still counts
const LATE_SYNC_MS = 10 * 60_000;           // answers given in time but held on a phone without a connection
const DEVICE_STALE_MS = 60_000;             // after this long without a word, another device may take the test over without asking

// ---- choosing questions ----
const pickOne = (list, random) => list[Math.floor(random() * list.length)];
// Authored questions are used before samples; the wanted level before any other.
const best = (list, level) => {
  for (const f of [(q) => q.source !== 'sample' && q.level === level, (q) => q.level === level, (q) => q.source !== 'sample', () => true]) {
    const hit = list.filter(f);
    if (hit.length) return hit;
  }
  return [];
};
const inTopic = (q, topic) => (topic === 'D' ? q.section === 'di' : q.topicCode === topic);

/**
 * Questions for one stage, section by section in blueprint order.
 * bank: [{ id, section, topicCode, level, source, setId, setPos }]; strong: sections to be asked hard questions; used: ids already asked.
 * Returns { ids, missing } where missing lists slots the bank cannot fill.
 */
function pickStage(stageNo, bank, { strong = [], used = [], random = Math.random } = {}) {
  const stage = B.stageOf(stageNo);
  const taken = new Set(used), ids = [], missing = [];
  for (const [section, slots] of Object.entries(stage.slots)) {
    const level = stageNo > 1 && strong.includes(section) ? B.HARD : B.MEDIUM;
    for (const slot of slots) {
      if (typeof slot === 'string') {
        const free = bank.filter((q) => !q.setId && !taken.has(q.id));
        // The topic first; failing that, another question of the same section at that level.
        let from = best(free.filter((q) => q.topicCode === slot), level);
        if (!from.length) from = free.filter((q) => q.section === section && q.level === level);
        if (!from.length) { missing.push({ section, topic: slot }); continue; }
        const q = pickOne(from, random);
        taken.add(q.id); ids.push(q.id);
      } else {
        const sets = new Map();
        for (const q of bank) if (q.setId && !taken.has(q.id) && inTopic(q, slot.topic)) sets.set(q.setId, [...(sets.get(q.setId) ?? []), q]);
        const full = [...sets.values()].filter((l) => l.length >= slot.set);
        if (!full.length) { missing.push({ section, topic: slot.topic, set: slot.set }); continue; }
        const authored = full.filter((l) => l[0].source !== 'sample');
        const chosen = pickOne(authored.length ? authored : full, random).sort((a, b) => a.setPos - b.setPos).slice(0, slot.set);
        for (const q of chosen) { taken.add(q.id); ids.push(q.id); }
      }
    }
  }
  return { ids, missing };
}

// Is there enough in the bank for a whole test, whichever way stage 2 goes?
function bankGaps(bank) {
  const one = pickStage(1, bank, { random: () => 0 });
  const everyStrong = Object.keys(B.SECTIONS);
  return [one, ...[[], everyStrong].map((strong) => pickStage(2, bank, { strong, used: one.ids, random: () => 0 }))].flatMap((r) => r.missing);
}

// Sections answered well enough in stage 1 to be asked deeper questions. questions: [{ id, section }]; correct: Set of ids.
function strongSections(questions, correct) {
  const tally = new Map();
  for (const q of questions) { const t = tally.get(q.section) ?? { n: 0, right: 0 }; t.n++; if (correct.has(q.id)) t.right++; tally.set(q.section, t); }
  return [...tally].filter(([, t]) => t.right / t.n >= B.STRONG).map(([k]) => k);
}

// ---- saving ----
/**
 * May this saved answer be kept? part: { deadlineAt (ms), submittedHow }; change: { at (ms, by the server's clock) };
 * nextStarted: the following part has begun. Returns 'ok', 'submitted' or 'time_up'.
 */
function judgeSave(part, change, now, nextStarted = false) {
  if (part.submittedHow === 'student') return 'submitted';
  if (!part.submittedHow && now <= part.deadlineAt + SAVE_GRACE_MS) return 'ok';
  // Late: only what was answered in time, sent soon after, and before the next part (which depends on it) began.
  const inTime = change.at <= part.deadlineAt + SAVE_GRACE_MS;
  return inTime && !nextStarted && now <= part.deadlineAt + LATE_SYNC_MS ? 'ok' : 'time_up';
}

// May this device write? attempt: { deviceId, deviceSeenAt (ms) }.
const deviceMayWrite = (attempt, deviceId, now) => !attempt.deviceId || attempt.deviceId === deviceId || now - (attempt.deviceSeenAt ?? 0) > DEVICE_STALE_MS;

// ---- scoring (BT-04: accuracy and speed against the target) ----
const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length ? (a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2)) : null; };
const percent = (n, of) => (of ? Math.round((n / of) * 100) : 0);
// Topics without a time of their own (foundation drills) are measured against the section's average time a question.
const sectionTarget = (section) => Math.round((B.SECTIONS[section].minutes * 60) / B.SECTIONS[section].count);

/**
 * questions: every question asked [{ id, stage, section, topicCode, topicSlug, level, correctKey }];
 * answers: Map id -> { optionKey, seconds }; targets: { topicSlug: seconds | null }; parts: [{ stage, startedAt, submittedAt, secondsAllowed, submittedHow }].
 */
function score(questions, answers, targets, parts) {
  const rows = questions.map((q) => {
    const a = answers.get(q.id);
    const answered = !!a?.optionKey, correct = answered && a.optionKey === q.correctKey;
    const target = targets[q.topicSlug] || sectionTarget(q.section);
    const seconds = a?.seconds ?? 0;
    return { stage: q.stage, section: q.section, topicCode: q.topicCode, topicSlug: q.topicSlug, level: q.level, answered, correct, seconds, targetSeconds: target, withinTarget: correct && seconds <= target };
  });
  const sections = Object.entries(B.SECTIONS).map(([key, s]) => {
    const mine = rows.filter((r) => r.section === key), done = mine.filter((r) => r.answered);
    const correct = mine.filter((r) => r.correct).length, within = mine.filter((r) => r.withinTarget).length;
    const med = median(done.map((r) => r.seconds)), target = median(mine.map((r) => r.targetSeconds));
    return { key, name: s.name, total: mine.length, answered: done.length, correct, percent: percent(correct, mine.length),
      withinTarget: within, withinTargetPercent: percent(within, mine.length), medianSeconds: med, targetSeconds: target, slow: med !== null && target !== null && med > target };
  }).filter((s) => s.total);
  const correct = rows.filter((r) => r.correct).length;
  const usedMs = parts.reduce((t, p) => t + Math.min(Math.max(0, (p.submittedAt ?? p.startedAt) - p.startedAt), p.secondsAllowed * 1000), 0);
  return {
    score: { correct, total: rows.length, answered: rows.filter((r) => r.answered).length, percent: percent(correct, rows.length) },
    minutes: Math.max(1, Math.round(usedMs / 60_000)), allowedMinutes: Math.round(parts.reduce((t, p) => t + p.secondsAllowed, 0) / 60),
    timedOutParts: parts.filter((p) => p.submittedHow === 'time').map((p) => p.stage),
    sections, items: rows,
  };
}

module.exports = { SAVE_GRACE_MS, LATE_SYNC_MS, DEVICE_STALE_MS, pickStage, bankGaps, strongSections, judgeSave, deviceMayWrite, score, sectionTarget };
