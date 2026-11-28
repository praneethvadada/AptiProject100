// The speed report (SP-06; spec 9.4): median time a question against the topic's target, and the two patterns that need
// different help: accurate but slow (speed drills) and fast but careless (checking habits). Pure functions.
// The specification gives no figures; rules come from settings.speed.

const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : null; };
const round1 = (n) => Math.round(n * 10) / 10;

/** answers: the recent answers of one topic [{ correct, seconds }]; target: seconds a question, or null (a drill topic). */
function topicSpeed(answers, target, rules) {
  const n = answers.length;
  if (!n) return null;
  const accuracy = answers.filter((a) => a.correct).length / n;
  const med = median(answers.map((a) => a.seconds));
  const ratio = target ? med / target : null;
  let flag = null;
  if (n >= rules.minAnswers && ratio !== null) {
    if (accuracy >= rules.accurateAt && ratio > rules.slowAbove) flag = 'accurate_slow';
    else if (accuracy < rules.carelessBelow && ratio < rules.fastBelow) flag = 'fast_careless';
  }
  return { answers: n, accuracyPercent: Math.round(accuracy * 100), medianSeconds: round1(med), targetSeconds: target ?? null,
    ratio: ratio === null ? null : round1(ratio), flag, enough: n >= rules.minAnswers };
}

// Flagged topics first (slowest first, then least accurate), then the rest by how far over the target they are.
const order = (a, b) => Number(!!b.flag) - Number(!!a.flag) || (b.ratio ?? -1) - (a.ratio ?? -1) || a.accuracyPercent - b.accuracyPercent;

module.exports = { topicSpeed, order };
