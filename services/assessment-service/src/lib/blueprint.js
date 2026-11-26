// The baseline test's design (spec 8.1, BT-01) and its two stages (BT-02). Data only.
const SECTIONS = {
  foundations: { name: 'Foundations', count: 15, minutes: 12 },
  quant: { name: 'Quantitative aptitude', count: 15, minutes: 18 },
  logical: { name: 'Logical and non-verbal reasoning', count: 10, minutes: 12 },
  verbal: { name: 'Verbal ability', count: 10, minutes: 8 },
  di: { name: 'Data interpretation', count: 5, minutes: 8 },
};

// A slot is one question from a roadmap topic (its code), or { topic, set: n }: n questions sharing one passage or data set.
// topic 'D' means any data interpretation topic.
const STAGES = [
  {
    stage: 1, title: 'Foundations, quantitative, logical and verbal',
    slots: {
      foundations: ['F2', 'F3', 'F4', 'F5', 'F7', 'F8', 'F9', 'F10'],
      quant: ['Q1', 'Q5', 'Q8', 'Q9', 'Q10', 'Q11', 'Q15', 'Q17'],
      logical: ['L1', 'L2', 'L7', 'L10', 'N1'],
      verbal: ['V1', 'V5', 'V3', { topic: 'V10', set: 2 }],
    },
  },
  {
    stage: 2, title: 'Deeper questions and data interpretation',
    slots: {
      foundations: ['F1', 'F4', 'F6', 'F7', 'F8', 'F9', 'F10'],
      quant: ['Q2', 'Q12', 'Q14', 'Q20', 'Q24', 'Q26', 'Q27'],
      logical: ['L4', 'L5', 'L8', 'L12', 'N2'],
      verbal: ['V2', 'V4', 'V5', 'V7', 'V1'],
      di: [{ topic: 'D', set: 5 }],
    },
  },
];

// Stage 1 asks medium questions. In stage 2, a section the student did well in (this share right in stage 1) gets hard ones.
// The specification says "deeper questions where the student did well" without a figure: 70% is our choice, to confirm.
const MEDIUM = 2, HARD = 3, STRONG = 0.7;

const slotCount = (slot) => (typeof slot === 'string' ? 1 : slot.set);
const countIn = (stage, section) => (stage.slots[section] ?? []).reduce((n, s) => n + slotCount(s), 0);
// Each part's time is its sections' share of the blueprint's minutes: 26 and 32 minutes, 58 in all.
const secondsFor = (stage) => Object.keys(stage.slots).reduce((t, k) => t + Math.round((SECTIONS[k].minutes * 60 * countIn(stage, k)) / SECTIONS[k].count), 0);
const stageOf = (n) => STAGES.find((s) => s.stage === n);

// What the test looks like, before it is started.
const summary = () => ({
  questions: Object.values(SECTIONS).reduce((n, s) => n + s.count, 0),
  minutes: Object.values(SECTIONS).reduce((n, s) => n + s.minutes, 0),
  parts: STAGES.map((s) => ({ stage: s.stage, title: s.title, questions: Object.keys(s.slots).reduce((n, k) => n + countIn(s, k), 0), minutes: secondsFor(s) / 60 })),
  sections: Object.entries(SECTIONS).map(([key, s]) => ({ key, name: s.name, questions: s.count, minutes: s.minutes })),
});

const SECTION_OF = { F: 'foundations', Q: 'quant', L: 'logical', N: 'logical', V: 'verbal', D: 'di' };
const sectionOf = (topicCode) => SECTION_OF[String(topicCode ?? '')[0]] ?? null;

module.exports = { SECTIONS, STAGES, MEDIUM, HARD, STRONG, stageOf, countIn, secondsFor, summary, sectionOf };
