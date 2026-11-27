// Speed drills (R-14, SP-05; spec 9.3): 60-second sprints on one skill, calculation drills from the foundation skills, and
// shortcut drills built for one quick method. Every question is made by the code and so is its answer. Pure functions.
// An item: { prompt, answer (a whole number), key (the fact, so a missed one can come back), parts, method? }.
const SPRINT_SECONDS = 60, SPRINT_ITEMS = 90, CALCULATION_ITEMS = 20, SHORTCUT_ITEMS = 10;

const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const pick = (r, list) => list[Math.floor(r() * list.length)];
const n = (v) => v.toLocaleString('en-IN');
const item = (prompt, answer, parts, method) => ({ prompt, answer, key: prompt, parts, ...(method ? { method } : {}) });

const PERCENT_FRACTIONS = [[1, 2], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5], [1, 10], [3, 10], [7, 10], [9, 10], [1, 20], [3, 20], [1, 25], [2, 25], [1, 50]];

// One skill each. topic: the roadmap topic the skill belongs to.
const SPRINTS = {
  squares: { name: 'Squares 1 to 30', topic: 'squares-cubes', make: (r) => { const a = int(r, 2, 30); return item(`${a}²`, a * a, { a }); } },
  cubes: { name: 'Cubes 1 to 15', topic: 'squares-cubes', make: (r) => { const a = int(r, 2, 15); return item(`${a}³`, a ** 3, { a }); } },
  tables: { name: 'Tables to 20', topic: 'squares-cubes', make: (r) => { const a = int(r, 3, 20), b = int(r, 2, 10); return item(`${a} × ${b}`, a * b, { a, b }); } },
  multiplication: { name: 'Quick multiplication', topic: 'fast-multiplication-and-division', make: (r) => { const a = int(r, 12, 99), b = int(r, 3, 9); return item(`${a} × ${b}`, a * b, { a, b }); } },
  division: { name: 'Quick division', topic: 'fast-multiplication-and-division', make: (r) => { const b = int(r, 3, 15), q = int(r, 4, 25); return item(`${n(b * q)} ÷ ${b}`, q, { a: b * q, b }); } },
  percentages: { name: 'Fractions as percentages', topic: 'fractions', make: (r) => { const [a, b] = pick(r, PERCENT_FRACTIONS); return item(`${a}/${b} as %`, (a * 100) / b, { a, b }); } },
  order: { name: 'Order of operations', topic: 'approximation-and-order-of-operations', make: (r) => { const a = int(r, 5, 40), b = int(r, 2, 9), c = int(r, 2, 9), d = int(r, 1, a); return item(`${a} + ${b} × ${c} − ${d}`, a + b * c - d, { a, b, c, d }); } },
  equations: { name: 'Simple equations', topic: 'forming-and-solving-simple-equations', make: (r) => { const a = int(r, 2, 9), x = int(r, 2, 15), b = int(r, 1, 20); return item(`${a}x + ${b} = ${a * x + b}, x`, x, { a, b, x }); } },
  place: { name: 'Place value', topic: 'number-sense-and-place-value', make: (r) => {
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => r() - 0.5).slice(0, int(r, 4, 6)), at = int(r, 0, digits.length - 2);   // distinct digits: no doubt which is meant
    const number = Number(digits.join('')), d = digits[at], value = d * 10 ** (digits.length - 1 - at);
    return item(`Place value of ${d} in ${n(number)}`, value, { number, d });
  } },
  alphabet: { name: 'Letter positions', topic: 'logic-basics-alphabet-positions-and-reading-conditions', make: (r) => { const p = int(r, 1, 26), c = String.fromCharCode(64 + p); return item(`Position of ${c}`, p, { c }); } },
};

const CALCULATION_SKILLS = ['squares', 'tables', 'multiplication', 'division', 'percentages', 'order', 'equations'];

// Each method: a question built for it, and the method shown with this question's numbers.
const SHORTCUTS = {
  'times-11': { name: 'Multiply by 11', topic: 'fast-multiplication-and-division', make: (r) => { const a = int(r, 12, 89), t = Math.floor(a / 10), u = a % 10; return item(`${a} × 11`, a * 11, { a, b: 11 },
    `Add the digits (${t} + ${u} = ${t + u}) and put the sum between them${t + u > 9 ? ', carrying 1 to the left' : ''}: ${n(a * 11)}.`); } },
  'square-ending-5': { name: 'Square a number ending in 5', topic: 'squares-cubes', make: (r) => { const t = int(r, 1, 19), a = t * 10 + 5; return item(`${a}²`, a * a, { a },
    `Multiply ${t} by ${t + 1} to get ${t * (t + 1)}, then write 25 after it: ${n(a * a)}.`); } },
  'times-25': { name: 'Multiply by 25', topic: 'fast-multiplication-and-division', make: (r) => { const a = int(r, 3, 40) * (r() < 0.5 ? 4 : 2); return item(`${a} × 25`, a * 25, { a, b: 25 },
    `25 is 100 ÷ 4: ${n(a * 100)} ÷ 4 = ${n(a * 25)}.`); } },
  'times-5': { name: 'Multiply by 5', topic: 'fast-multiplication-and-division', make: (r) => { const a = int(r, 13, 498); return item(`${a} × 5`, a * 5, { a, b: 5 },
    `5 is 10 ÷ 2: ${n(a * 10)} ÷ 2 = ${n(a * 5)}.`); } },
  'times-99': { name: 'Multiply by 99', topic: 'fast-multiplication-and-division', make: (r) => { const a = int(r, 12, 98); return item(`${a} × 99`, a * 99, { a, b: 99 },
    `99 is 100 − 1: ${n(a * 100)} − ${a} = ${n(a * 99)}.`); } },
  'near-100': { name: 'Numbers just below 100', topic: 'fast-multiplication-and-division', make: (r) => { const x = int(r, 1, 9), y = int(r, 1, 9), a = 100 - x, b = 100 - y; return item(`${a} × ${b}`, a * b, { a, b },
    `They are ${x} and ${y} below 100. ${a} − ${y} = ${a - y} gives the hundreds; ${x} × ${y} = ${x * y} gives the last two digits: ${n(a * b)}.`); } },
  'difference-of-squares': { name: 'Difference of two squares', topic: 'squares-cubes', make: (r) => { const b = int(r, 11, 45), a = b + int(r, 2, 12); return item(`${a}² − ${b}²`, a * a - b * b, { a, b },
    `a² − b² = (a − b)(a + b): ${a - b} × ${a + b} = ${n(a * a - b * b)}.`); } },
  'percent-swap': { name: 'Swap the percentage', topic: 'fractions', make: (r) => { const y = pick(r, [25, 50, 20, 10]), x = int(r, 2, 19) * (100 / y); return item(`${x}% of ${y}`, (x * y) / 100, { a: x, b: y },
    `x% of y equals y% of x: ${y}% of ${x} = ${(x * y) / 100}.`); } },
};

/** `count` items from one maker, none the same as the one before it. Facts missed last time (`first`) come first. */
function generate(make, count, random = Math.random, first = []) {
  const out = first.slice(0, count);
  const seen = new Set(out.map((i) => i.key));
  for (let tries = 0; out.length < count && tries < count * 30; tries++) {
    const next = make(random);
    if (next.key === out.at(-1)?.key) continue;
    if (tries < count * 8 && seen.has(next.key)) continue;     // repeat a fact only when the skill is small
    seen.add(next.key); out.push(next);
  }
  return out.map((i, k) => ({ ...i, n: k + 1 }));
}

const calculationSet = (random = Math.random) => generate((r) => SPRINTS[pick(r, CALCULATION_SKILLS)].make(r), CALCULATION_ITEMS, random);

const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : null; };
const isRight = (it, a) => (it.kind === 'recognition' ? a.topic === it.topic && a.step === it.step : Number(a.value) === it.answer);

/**
 * Marks a finished run. items: as made; answers: [{ n, value | topic+step, ms }] in the order given.
 * limitMs (sprints): answers given after the time ran out do not count. elapsedMs: real time since the run started,
 * by the server's clock; more time than that cannot have been spent.
 */
function score(items, answers, { limitMs = null, elapsedMs = Infinity } = {}) {
  const byN = new Map(items.map((i) => [i.n, i]));
  const done = new Set(), counted = [];
  let used = 0;
  for (const a of answers) {
    const it = byN.get(a.n);
    const ms = Math.max(0, a.ms ?? 0);
    if (!it || done.has(a.n)) continue;
    if (limitMs !== null && used + ms > limitMs + 500) break;
    if (used + ms > elapsedMs + 2000) break;
    used += ms; done.add(a.n); counted.push({ it, ms, right: isRight(it, a) });
  }
  const med = median(counted.map((c) => c.ms));
  return {
    answered: counted.length, correct: counted.filter((c) => c.right).length,
    wrong: counted.filter((c) => !c.right).map((c) => ({ n: c.it.n, prompt: c.it.prompt ?? c.it.question, answer: c.it.answer ?? null })),
    medianSeconds: med === null ? null : Math.round(med / 100) / 10, seconds: Math.round(used / 1000),
  };
}

// Is a run better than the best before it? More right answers; for a fixed set, as many right in less time.
function beats(run, best, timed) {
  if (!best) return run.correct > 0;
  if (run.correct !== best.correct) return run.correct > best.correct;
  return !timed && run.correct > 0 && run.seconds < best.seconds;
}

module.exports = { SPRINT_SECONDS, SPRINT_ITEMS, CALCULATION_ITEMS, SHORTCUT_ITEMS, SPRINTS, SHORTCUTS, CALCULATION_SKILLS, generate, calculationSet, score, beats };
