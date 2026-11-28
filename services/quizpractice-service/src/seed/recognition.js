// SAMPLE items for recognition drills (spec 9.3): see a question for 10 seconds and pick its topic and first step, without
// solving it. The content studio cannot author these yet.
// Row: [topic id, question, right first step, three wrong first steps]
const TOPICS = {
  percentages: 'Percentages', 'ratio-proportion': 'Ratio and proportion', 'profit-loss': 'Profit, loss and discount', 'simple-interest': 'Simple interest',
  'compound-interest': 'Compound interest', averages: 'Averages', 'time-work': 'Time and work', 'speed-distance': 'Time, speed and distance',
  'problems-on-trains': 'Problems on trains', 'boats-and-streams': 'Boats and streams', 'mixtures-alligations': 'Mixtures and alligation',
  'hcf-and-lcm': 'HCF and LCM', probability: 'Probability', 'permutations-and-combinations': 'Permutations and combinations',
  'direction-sense': 'Direction sense', 'blood-relations': 'Blood relations',
};

const ROWS = [
  ['percentages', 'A salary rises by 20% and then falls by 20%. What is the net change?', 'Multiply the two factors: 1.2 × 0.8', ['Add the changes: +20 − 20', 'Divide 20 by 20', 'Take 20% of the new salary only']],
  ['percentages', 'In an election the winner got 58% of the votes and won by 960 votes. How many votes were cast?', 'Express the margin as a percentage: 58% − 42%', ['Take 58% of 960', 'Divide 960 by 58', 'Add 960 to 58%']],
  ['ratio-proportion', 'A : B is 2 : 3 and B : C is 4 : 5. What is A : B : C?', 'Make the two B terms equal', ['Add the matching terms', 'Multiply A by C', 'Subtract the ratios']],
  ['profit-loss', 'An article marked ₹800 is sold at 15% discount and still gives 36% profit. What did it cost?', 'Find the selling price from the marked price', ['Take 36% of the marked price', 'Add 15% and 36%', 'Subtract 36 from 800']],
  ['simple-interest', 'A sum doubles in 8 years at simple interest. What is the rate?', 'Set the interest equal to the sum: P × r × 8 / 100 = P', ['Divide 2 by 8', 'Raise (1 + r) to the power 8', 'Multiply 8 by 100']],
  ['compound-interest', 'What will ₹6,000 become in 2 years at 5% compounded yearly?', 'Multiply by (1.05)²', ['Add 10% once', 'Find 5% for one year only', 'Divide by (1.05)²']],
  ['averages', 'The average of 11 scores is 50. The first six average 49 and the last six 52. What is the sixth score?', 'Add the two group totals and subtract the overall total', ['Average 49 and 52', 'Subtract 49 from 52', 'Divide 50 by 11']],
  ['time-work', 'A can do a job in 10 days and B in 15 days. How long do they take together?', 'Add the work each does in one day', ['Add the numbers of days', 'Average 10 and 15', 'Multiply 10 by 15 only']],
  ['time-work', 'Six workers finish a wall in 12 days. How many days will nine workers take?', 'Keep workers × days the same', ['Add three days', 'Multiply 12 by 9/6', 'Divide 12 by 9']],
  ['speed-distance', 'A car goes from X to Y at 40 km/h and returns at 60 km/h. What is its average speed?', 'Divide the total distance by the total time', ['Average 40 and 60', 'Subtract 40 from 60', 'Add 40 and 60']],
  ['problems-on-trains', 'A 150 m train crosses a 250 m platform in 20 seconds. What is its speed?', 'Add the lengths of the train and the platform', ['Use only the platform length', 'Subtract the two lengths', 'Divide 20 by 150']],
  ['boats-and-streams', 'A boat goes 24 km downstream in 2 hours and back in 3 hours. How fast is the stream?', 'Find the downstream and upstream speeds', ['Average the two times', 'Divide 24 by 5', 'Add 2 and 3']],
  ['mixtures-alligations', 'In what ratio should tea at ₹300 and ₹450 a kg be mixed to cost ₹340 a kg?', 'Take each price’s difference from ₹340 (alligation)', ['Average ₹300 and ₹450', 'Divide 450 by 300', 'Add all three prices']],
  ['hcf-and-lcm', 'Bells ring every 12, 15 and 20 minutes. If they ring together now, when next?', 'Find the LCM of the three times', ['Find the HCF of the three times', 'Add the three times', 'Take the largest time']],
  ['probability', 'Two dice are thrown. What is the chance that the sum is 8?', 'Count the outcomes that give 8 out of 36', ['Divide 8 by 12', 'Add 1/6 and 1/6', 'Count the outcomes out of 12']],
  ['permutations-and-combinations', 'In how many ways can a team of 4 be chosen from 9 people?', 'Use a combination, because order does not matter', ['Use a permutation of 9 taken 4', 'Multiply 9 by 4', 'Use 9 factorial']],
  ['direction-sense', 'Ravi walks 5 km east, turns left and walks 12 km. How far is he from the start?', 'Draw the path and find the right angle', ['Add 5 and 12', 'Subtract 5 from 12', 'Take the longer leg']],
  ['blood-relations', 'P is Q’s father’s only daughter. How is P related to Q, a boy?', 'Work out who the father’s only daughter is to Q', ['Count the generations from P upward only', 'Assume P is Q’s mother', 'Assume P is Q’s cousin']],
];

const shuffle = (list, r) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** A run of recognition items, each with four topics and four first steps in a mixed order. topic and step are the answers. */
function recognitionSet(count = 8, random = Math.random) {
  return shuffle(ROWS, random).slice(0, count).map(([topic, question, step, wrong], i) => ({
    n: i + 1, kind: 'recognition', question, topic, step,
    topics: shuffle([topic, ...shuffle(Object.keys(TOPICS).filter((t) => t !== topic), random).slice(0, 3)], random).map((id) => ({ id, name: TOPICS[id] })),
    steps: shuffle([step, ...wrong], random),
  }));
}

module.exports = { TOPICS, ROWS, recognitionSet };
