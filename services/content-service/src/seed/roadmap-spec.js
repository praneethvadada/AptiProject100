// The 78-topic roadmap from the CCC Functional Specification, section 7.4 (topic map with prerequisites)
// and 7.3 (fluency targets for the Foundations track). Transcribed from the specification pages.
//
// Row: [code, topic, needs first, week in the default 12-week plan, target seconds per question]
// Foundations rows are "Drill" in the specification (no seconds per question), written here as null.

const FOUNDATIONS = [
  ['F1', 'Number sense and place value', [], 1, null],
  ['F2', 'Tables, squares and cubes', [], 1, null],
  ['F3', 'Fast multiplication and division', ['F1', 'F2'], 1, null],
  ['F4', 'Fractions, decimals and percentage equivalents', ['F3'], 2, null],
  ['F5', 'Approximation and order of operations', ['F3'], 2, null],
  ['F6', 'Divisibility, factors and primes', ['F2'], 2, null],
  ['F7', 'Forming and solving simple equations', ['F3'], 2, null],
  ['F8', 'Reading tables and charts', ['F4'], 2, null],
  ['F9', 'English basics: parts of speech, tenses, agreement', [], 1, null],
  ['F10', 'Logic basics: alphabet positions and reading conditions', [], 1, null],
];

const QUANT = [
  ['Q1', 'Number system', ['F1', 'F6'], 3, 45],
  ['Q2', 'HCF and LCM', ['F6'], 3, 45],
  ['Q3', 'Simplification', ['F4', 'F5'], 2, 30],
  ['Q4', 'Square roots, cube roots, indices and surds', ['F2'], 3, 40],
  ['Q5', 'Averages', ['F3', 'F7'], 4, 45],
  ['Q6', 'Problems on numbers', ['F7', 'Q1'], 5, 50],
  ['Q7', 'Problems on ages', ['F7', 'Q8'], 6, 50],
  ['Q8', 'Ratio and proportion', ['F4'], 4, 45],
  ['Q9', 'Percentages', ['F4'], 4, 45],
  ['Q10', 'Profit, loss and discount', ['Q9'], 5, 60],
  ['Q11', 'Simple interest', ['Q9'], 5, 45],
  ['Q12', 'Compound interest', ['Q11'], 5, 60],
  ['Q13', 'Partnership', ['Q8'], 6, 60],
  ['Q14', 'Mixtures and alligation', ['Q5', 'Q8'], 6, 75],
  ['Q15', 'Time and work', ['Q2', 'Q8'], 7, 60],
  ['Q16', 'Pipes and cisterns', ['Q15'], 7, 60],
  ['Q17', 'Time, speed and distance', ['Q8'], 8, 60],
  ['Q18', 'Problems on trains', ['Q17'], 8, 60],
  ['Q19', 'Boats and streams', ['Q17'], 8, 60],
  ['Q20', 'Algebra: equations, inequalities, quadratics', ['F7'], 9, 60],
  ['Q21', 'Progressions (AP and GP)', ['Q20'], 9, 60],
  ['Q22', 'Logarithms', ['Q4'], 9, 50],
  ['Q23', 'Geometry basics: lines, triangles, circles', ['F7'], 10, 75],
  ['Q24', 'Mensuration: area and perimeter', ['Q23'], 10, 75],
  ['Q25', 'Mensuration: volume and surface area', ['Q24'], 10, 75],
  ['Q26', 'Permutations and combinations', ['F3'], 10, 75],
  ['Q27', 'Probability', ['Q26', 'F4'], 10, 75],
  ['Q28', 'Clocks', ['Q8'], 11, 60],
  ['Q29', 'Calendars', ['F6'], 11, 60],
  ['Q30', 'Remainders and unit digits', ['Q1'], 11, 60],
];

const LOGICAL = [
  ['L1', 'Number and letter series', ['F10', 'F2'], 2, 40],
  ['L2', 'Coding-decoding', ['F10'], 3, 45],
  ['L3', 'Analogies and odd one out', ['L1'], 3, 30],
  ['L4', 'Direction sense', ['F10'], 4, 45],
  ['L5', 'Blood relations', ['F10'], 4, 45],
  ['L6', 'Ranking and order', ['F10'], 5, 40],
  ['L7', 'Linear seating arrangement', ['L6'], 6, 60],
  ['L8', 'Circular seating arrangement', ['L7'], 7, 75],
  ['L9', 'Puzzles: floors, boxes and schedules', ['L7', 'L8'], 8, 90],
  ['L10', 'Syllogisms', ['F10'], 5, 45],
  ['L11', 'Statements: assumptions, conclusions, courses of action', ['L10'], 9, 60],
  ['L12', 'Logical deductions (if-then)', ['L10'], 9, 60],
  ['L13', 'Data sufficiency', ['L12', 'Q9', 'Q17'], 11, 60],
  ['L14', 'Input-output', ['L1'], 10, 75],
  ['L15', 'Cubes and dice', ['N1'], 10, 60],
];

const NON_VERBAL = [
  ['N1', 'Figure series and classification', ['F10'], 5, 40],
  ['N2', 'Mirror and water images', ['N1'], 6, 30],
  ['N3', 'Paper folding and cutting', ['N2'], 6, 40],
  ['N4', 'Figure matrix and analogies', ['N1'], 8, 45],
  ['N5', 'Embedded and hidden figures', ['N1'], 8, 40],
];

const VERBAL = [
  ['V1', 'Grammar essentials: articles, prepositions, agreement', ['F9'], 3, 30],
  ['V2', 'Error spotting', ['V1'], 4, 30],
  ['V3', 'Sentence correction', ['V2'], 5, 40],
  ['V4', 'Fill in the blanks', ['V1', 'V5'], 5, 25],
  ['V5', 'Vocabulary: synonyms, antonyms, word roots, spelling', [], 2, 20],
  ['V6', 'Cloze passages', ['V4'], 6, 30],
  ['V7', 'Idioms, phrases and one-word substitution', ['V5'], 6, 20],
  ['V8', 'Active and passive voice, direct and indirect speech', ['V1'], 7, 30],
  ['V9', 'Para jumbles', ['V1'], 8, 60],
  ['V10', 'Reading comprehension', ['V5', 'V9'], 9, 60],
  ['V11', 'Verbal critical reasoning', ['V10', 'L11'], 10, 75],
];

const DATA_INTERPRETATION = [
  ['D1', 'Tables', ['F8', 'Q5', 'Q8', 'Q9'], 6, 60],
  ['D2', 'Bar graphs', ['D1'], 7, 60],
  ['D3', 'Line graphs', ['D2'], 8, 60],
  ['D4', 'Pie charts', ['D1'], 7, 60],
  ['D5', 'Mixed charts', ['D2', 'D3', 'D4'], 9, 75],
  ['D6', 'Caselets', ['D5'], 10, 90],
  ['D7', 'Venn diagrams and set problems', ['F7'], 10, 60],
];

// Table order, which also sets the order of topics inside a week.
const ROADMAP_ROWS = [...FOUNDATIONS, ...QUANT, ...LOGICAL, ...NON_VERBAL, ...VERBAL, ...DATA_INTERPRETATION];

// Section 7.3: the fluency target of each Foundations skill (default).
const FLUENCY_TARGETS = {
  F1: 'Read, compare and round numbers in lakhs, crores and millions: 20 items in 3 minutes at 95% accuracy',
  F2: 'Tables to 20, squares 1 to 30, cubes 1 to 15, each recalled within 2 seconds',
  F3: 'Two-digit by two-digit products within 15 seconds; quick methods for 5, 11, 25 and 99',
  F4: 'Fractions 1/2 to 1/20 as percentages within 3 seconds; convert freely between the three forms',
  F5: 'Estimate an expression within 5% in under 20 seconds; apply order of operations without error',
  F6: 'Divisibility rules 2 to 13; prime factors of a three-digit number within 30 seconds',
  F7: 'Turn a word statement into an equation and solve it within 45 seconds',
  F8: 'Read a value, a difference and a percentage share within 20 seconds',
  F9: 'Identify parts of speech, tense and agreement errors at 90% accuracy',
  F10: 'Alphabet positions forwards and backwards within 2 seconds; turn multi-condition statements into a simple diagram',
};

// The earlier SAMPLE topics that are really spec topics. They keep their id (so lessons, questions and progress stay attached)
// and take the spec's code, name, week, prerequisites and target. Sample topics not listed here are removed.
const SAMPLE_TO_CODE = {
  'squares-cubes': 'F2', fractions: 'F4', 'number-system': 'Q1', simplification: 'Q3', 'coding-decoding': 'L2',
  'ratio-proportion': 'Q8', averages: 'Q5', 'number-series': 'L1', percentages: 'Q9', 'blood-relations': 'L5',
  'synonyms-antonyms': 'V5', 'profit-loss': 'Q10', 'direction-sense': 'L4', 'sentence-correction': 'V3',
  'mixtures-alligations': 'Q14', 'time-work': 'Q15', 'speed-distance': 'Q17', syllogisms: 'L10',
};

const TRACK_OF = (code) => code[0];
const slugOf = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');

module.exports = { ROADMAP_ROWS, FLUENCY_TARGETS, SAMPLE_TO_CODE, TRACK_OF, slugOf };
