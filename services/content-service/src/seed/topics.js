// SAMPLE content for the learner app. Real content will be authored in the author-editing service.
// Topics follow the Constellation screens. Only a few have lessons; the rest show "In preparation".

const Q = 'Quantitative aptitude', L = 'Logical reasoning', V = 'Verbal ability';

// [slug, name, subject, week, prerequisites]
const TOPICS = [
  ['calculation-fluency', 'Calculation fluency', Q, 1, []],
  ['squares-cubes', 'Squares and cubes', Q, 1, []],
  ['fractions', 'Fractions, decimals and percentage equivalents', Q, 1, []],
  ['number-system', 'Number system', Q, 2, ['calculation-fluency']],
  ['simplification', 'Simplification', Q, 2, ['calculation-fluency', 'squares-cubes']],
  ['coding-decoding', 'Coding and decoding', L, 2, []],
  ['ratio-proportion', 'Ratio and proportion', Q, 3, ['fractions']],
  ['averages', 'Averages', Q, 3, ['ratio-proportion']],
  ['number-series', 'Number series', L, 3, ['squares-cubes']],
  ['percentages', 'Percentages', Q, 4, ['fractions']],
  ['blood-relations', 'Blood relations', L, 4, []],
  ['synonyms-antonyms', 'Synonyms and antonyms', V, 4, []],
  ['profit-loss', 'Profit and loss', Q, 5, ['percentages']],
  ['direction-sense', 'Direction sense', L, 5, []],
  ['sentence-correction', 'Sentence correction', V, 5, []],
  ['mixtures-alligations', 'Mixtures and alligations', Q, 6, ['ratio-proportion', 'percentages']],
  ['successive-discounts', 'Successive discounts', Q, 6, ['percentages']],
  ['di-percentages', 'Data interpretation: percentages', Q, 6, ['percentages']],
  ['time-work', 'Time and work', Q, 7, ['ratio-proportion']],
  ['speed-distance', 'Speed and distance', Q, 7, ['ratio-proportion']],
  ['syllogisms', 'Syllogisms', L, 7, []],
];

const OUTLINES = {
  'mixtures-alligations': ['Key idea: mixing two quantities', 'The rule of alligation', 'Mean price of a mixture', 'Formula card', 'Quick check'],
};
const defaultOutline = (name) => [`Key idea: ${name.toLowerCase()}`, 'Worked examples', 'Common mistakes', 'Formula card', 'Quick check'];

// Block types: p, callout, worked (with one blank to fill), formula, quickcheck
const LESSONS = {
  fractions: [
    { key: 'key-idea', title: 'Key idea', blocks: [
      { type: 'p', text: 'A fraction, a decimal and a percentage are three ways to write the same part of a whole.' },
      { type: 'callout', lines: ['1/4 = 0.25 = 25%', 'To get a percentage, multiply the decimal by 100.'] },
    ] },
    { key: 'equivalents', title: 'Common equivalents', blocks: [
      { type: 'p', text: 'Learn these by heart. They make most percentage questions quick.' },
      { type: 'formula', items: ['1/2 = 50%', '1/4 = 25%', '3/4 = 75%', '1/5 = 20%', '1/8 = 12.5%', '1/10 = 10%'] },
      { type: 'worked', title: 'Worked example · your turn for one step', prompt: 'Write 3/8 as a percentage.',
        steps: ['1/8 = 12.5%'], blank: { before: '3/8 = 3 ×', after: '%', answer: '12.5' }, why: 'Why does knowing 1/8 help? Every eighth is a multiple of it.' },
    ] },
    { key: 'quick-check', title: 'Quick check', blocks: [
      { type: 'quickcheck', question: 'Which is the same as 0.6?', options: ['6%', '16%', '60%', '600%'], answer: '60%' },
    ] },
  ],

  'ratio-proportion': [
    { key: 'key-idea', title: 'Key idea', blocks: [
      { type: 'p', text: 'A ratio compares two quantities of the same kind. 3 : 5 means for every 3 of the first there are 5 of the second.' },
      { type: 'callout', lines: ['Total parts = 3 + 5 = 8', 'First share = 3/8 of the total'] },
    ] },
    { key: 'sharing', title: 'Sharing in a ratio', blocks: [
      { type: 'worked', title: 'Worked example · your turn for one step', prompt: 'Share ₹60 in the ratio 2 : 3.',
        steps: ['Total parts = 2 + 3 = 5', 'One part = 60 ÷ 5 = 12'], blank: { before: 'Second share = 3 ×', after: '= ₹36', answer: '12' }, why: 'Why divide by the total parts first? It tells you what one part is worth.' },
    ] },
    { key: 'formula-card', title: 'Formula card', blocks: [{ type: 'formula', items: ['One part = total ÷ sum of ratio parts', 'Share = ratio part × one part'] }] },
    { key: 'quick-check', title: 'Quick check', blocks: [
      { type: 'quickcheck', question: 'Two numbers are in the ratio 3 : 5 and add up to 40. What is the smaller number?', options: ['12', '15', '20', '25'], answer: '15' },
    ] },
  ],

  percentages: [
    { key: 'key-idea', title: 'Key idea', blocks: [
      { type: 'p', text: 'Percent means per hundred. 25% of 80 is 25 ÷ 100 × 80 = 20.' },
      { type: 'callout', lines: ['x% of N = N × x ÷ 100', '10% is the easy one: move the decimal point.'] },
      { type: 'worked', title: 'Worked example · your turn for one step', prompt: 'Find 15% of 240.',
        steps: ['10% of 240 = 24'], blank: { before: '5% of 240 is half of 24 =', after: '', answer: '12' }, why: 'Why split 15% into 10% and 5%? Because 10% is just moving the decimal point.' },
    ] },
    { key: 'change-on-original', title: 'Change on the original', blocks: [
      { type: 'p', text: 'A percentage change is always worked out on the value you started with.' },
      { type: 'callout', lines: ['₹400 rises to ₹500. The change is 100.', '100 ÷ 400 × 100 = **25% increase**'] },
      { type: 'worked', title: 'Worked example · your turn for one step', prompt: 'A price falls from ₹500 to ₹400. What is the percentage fall?',
        steps: ['Change = 500 − 400 = 100'], blank: { before: 'Percentage fall = 100 ÷', after: '× 100', answer: '500' },
        why: 'Why does the fall from ₹500 give a different answer from the rise to ₹500?' },
    ] },
    { key: 'successive-changes', title: 'Successive changes', blocks: [
      { type: 'p', text: 'Two changes in a row are not simply added. The second change works on the new value.' },
      { type: 'callout', lines: ['+20% then −20% is not 0%.', '100 → 120 → 96, so the net change is −4%.'] },
      { type: 'worked', title: 'Worked example · your turn for one step', prompt: 'A price rises 10% and then falls 10%. What is the net fall?',
        steps: ['100 → 110 → 99'], blank: { before: 'Net fall = 100 − 99 =', after: '%', answer: '1' }, why: 'Why is the net not zero? The 10% fall is taken from a bigger number.' },
    ] },
    { key: 'formula-card', title: 'Formula card', blocks: [
      { type: 'formula', items: ['Percentage change = change ÷ original × 100', 'New value = original × (1 ± r ÷ 100)', 'Successive changes a% and b%: net = a + b + ab ÷ 100 %'] },
    ] },
    { key: 'quick-check', title: 'Quick check', blocks: [
      { type: 'quickcheck', question: 'A shirt costs ₹800 and its price rises to ₹1,000. The percentage increase is…', options: ['20%', '25%', '80%', '125%'], answer: '25%' },
    ] },
  ],
};

module.exports = { TOPICS, LESSONS, OUTLINES, defaultOutline };
