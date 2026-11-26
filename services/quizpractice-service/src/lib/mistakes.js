// Mistake book (PC-06) and remedial rules (MC-04). Pure functions; dates are India-time day strings (YYYY-MM-DD).
const addDays = (day, n) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// What happens to a question's place in the mistake book after an answer. entry: { timesWrong, step, dueOn, cleared } | null.
// Returns the new entry, or null when nothing changes.
//   Wrong: into the book (or back to its start), due again after the first gap.
//   Right on or after its due day: moves to the next gap; after passing the last gap it leaves the book.
//   Right before it is due: no change, because remembering it straight away proves little.
function bookAfter(entry, correct, gaps, today) {
  if (!correct) return { timesWrong: (entry?.timesWrong ?? 0) + 1, step: 0, dueOn: addDays(today, gaps[0]), cleared: false };
  if (!entry || entry.cleared || entry.dueOn > today) return null;
  const step = entry.step + 1;
  if (step >= gaps.length) return { ...entry, step, cleared: true };
  return { ...entry, step, dueOn: addDays(today, gaps[step]) };
}

// An open remedial after an answer to a question where that mistake is possible: right answers build a streak that clears it,
// any wrong answer starts the streak again. `possible` = the question has an option made by this mistake.
function remedialAfter({ streak }, { correct, possible }, clearAt) {
  if (!possible) return null;
  const next = correct ? streak + 1 : 0;
  return { streak: next, cleared: next >= clearAt };
}

const shouldOpen = (timesInWindow, repeatCount) => timesInWindow >= repeatCount;

module.exports = { addDays, bookAfter, remedialAfter, shouldOpen };
