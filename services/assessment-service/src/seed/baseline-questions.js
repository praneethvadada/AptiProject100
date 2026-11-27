// SAMPLE questions for the baseline test, so that the test can be tried before the content team has written the assessment pool.
// They are kept apart from practice questions (IQ-06). Authored assessment-pool questions are always used first.
// Row: [ref, topic code, level 2 medium | 3 hard, stem, [right answer, three wrong ones], solution, check?]
// `check` recomputes a numeric answer in the unit test. Options are put in a fixed mixed order when loaded.

const comb = (n, r) => (r === 0 ? 1 : (comb(n - 1, r - 1) * n) / r);
const factors = (n) => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0).length;

const DI_TABLE = {
  title: 'Final-year students in a college placement drive',
  table: { head: ['Branch', 'Appeared', 'Placed'], rows: [['CSE', '120', '90'], ['ECE', '100', '65'], ['EEE', '60', '36'], ['MECH', '80', '44'], ['CIVIL', '40', '18']] },
};
const PASSAGE = {
  title: 'Read the passage',
  text: 'Many towns collect rainwater from roofs and store it in tanks below ground. In the dry months the stored water is used for gardens and cleaning, which leaves more treated water for drinking. The tanks cost money to build, but towns that built them early have had fewer water cuts in summer.',
};

const ROWS = [
  // ---------------- Foundations, part 1
  ['B-F2a', 'F2', 2, 'What is 17² − 13²?', ['120', '16', '100', '140'], '17² − 13² = (17 − 13)(17 + 13) = 4 × 30 = 120.', () => 17 ** 2 - 13 ** 2],
  ['B-F3a', 'F3', 2, 'What is 98 × 45?', ['4,410', '4,500', '4,400', '4,360'], '98 × 45 = 100 × 45 − 2 × 45 = 4,500 − 90 = 4,410.', () => 98 * 45],
  ['B-F4a', 'F4', 2, 'Which of these is equal to 3/8?', ['37.5%', '38%', '3.8%', '35%'], '1/8 is 12.5%, so 3/8 is 37.5%.', () => `${(3 / 8) * 100}%`],
  ['B-F5a', 'F5', 2, 'What is 18 + 6 × 4 − 10 ÷ 5?', ['40', '94', '46', '8'], 'Multiply and divide first: 18 + 24 − 2 = 40.', () => 18 + 6 * 4 - 10 / 5],
  ['B-F7a', 'F7', 2, 'If 5x − 7 = 3x + 9, what is x?', ['8', '1', '16', '2'], '5x − 3x = 9 + 7, so 2x = 16 and x = 8.', () => (9 + 7) / (5 - 3)],
  ['B-F8a', 'F8', 2, 'On which day were exactly twice as many books sold as on Wednesday?', ['Thursday', 'Monday', 'Tuesday', 'Wednesday'], 'Wednesday sold 35; twice that is 70, sold on Thursday.', null,
    { context: { title: 'Books sold by a shop', table: { head: ['Day', 'Books'], rows: [['Monday', '40'], ['Tuesday', '55'], ['Wednesday', '35'], ['Thursday', '70']] } } }],
  ['B-F9a', 'F9', 2, 'Which sentence is correct?', ['She has been working here since 2021.', 'She is working here since 2021.', 'She works here since 2021.', 'She was working here since 2021.'], 'An action that began in the past and still goes on, with "since", takes the present perfect continuous.'],
  ['B-F10a', 'F10', 2, 'In the English alphabet, which letter is fifth to the right of the twelfth letter from the left?', ['Q', 'P', 'R', 'G'], 'The twelfth letter is L; five places to the right is the seventeenth letter, Q.', () => String.fromCharCode(64 + 12 + 5)],

  // ---------------- Foundations, part 2 (medium and hard)
  ['B-F1a', 'F1', 2, 'What is the place value of 7 in 4,73,215?', ['70,000', '7', '7,000', '7,00,000'], '7 stands in the ten-thousands place: 70,000.', () => 7 * 10 ** 4],
  ['B-F1b', 'F1', 3, 'How many four-digit numbers have 0 in the tens place?', ['900', '1,000', '90', '810'], '9 choices for thousands, 10 for hundreds, 10 for units: 900.', () => Array.from({ length: 9000 }, (_, i) => 1000 + i).filter((n) => Math.floor(n / 10) % 10 === 0).length],
  ['B-F4b', 'F4', 2, 'What is 62.5% of 240?', ['150', '144', '160', '120'], '62.5% is 5/8, and 5/8 of 240 is 150.', () => 0.625 * 240],
  ['B-F4c', 'F4', 3, 'Which of these is the largest?', ['7/11', '5/8', '0.63', '62%'], '7/11 ≈ 0.636, 5/8 = 0.625, so 7/11 is the largest.'],
  ['B-F6a', 'F6', 2, 'Which of these numbers is divisible by 9?', ['4,527', '4,528', '5,413', '6,235'], 'A number is divisible by 9 when its digits add to a multiple of 9: 4 + 5 + 2 + 7 = 18.'],
  ['B-F6b', 'F6', 3, 'How many factors does 72 have?', ['12', '10', '8', '6'], '72 = 2³ × 3², so it has (3 + 1)(2 + 1) = 12 factors.', () => factors(72)],
  ['B-F7b', 'F7', 2, 'A number is multiplied by 4 and then reduced by 6, giving 30. What is the number?', ['9', '6', '12', '8'], '4x − 6 = 30, so x = 9.', () => (30 + 6) / 4],
  ['B-F7c', 'F7', 3, 'Three consecutive even numbers add up to 78. What is the largest?', ['28', '24', '26', '30'], 'The middle number is 26, so the largest is 28.', () => 78 / 3 + 2],
  ['B-F8b', 'F8', 2, 'What is the average mark?', ['65', '64', '66', '68'], '(62 + 74 + 68 + 56) ÷ 4 = 65.', () => (62 + 74 + 68 + 56) / 4,
    { context: { title: 'Marks in a test', table: { head: ['Student', 'Marks'], rows: [['Anu', '62'], ['Ben', '74'], ['Chitra', '68'], ['David', '56']] } } }],
  ['B-F8c', 'F8', 3, 'By what percentage did sales rise from March to April?', ['33⅓%', '25%', '45%', '20%'], 'The rise is 45 on 135, which is one third.', () => `${Math.floor(((180 - 135) / 135) * 100)}⅓%`,
    { context: { title: 'Units sold each month', table: { head: ['Month', 'Units'], rows: [['January', '120'], ['February', '150'], ['March', '135'], ['April', '180']] } } }],
  ['B-F9b', 'F9', 2, 'Fill in the blank: Neither of the two answers ___ correct.', ['is', 'are', 'were', 'have been'], '"Neither of" takes a singular verb in formal English.'],
  ['B-F9c', 'F9', 3, 'Which sentence is correct?', ['The quality of these mangoes is excellent.', 'The quality of these mangoes are excellent.', 'The quality of these mangoes were excellent.', 'The qualities of these mangoes is excellent.'], 'The subject is "quality", which is singular.'],
  ['B-F10b', 'F10', 2, 'If A = 1, B = 2, and so on up to Z = 26, what do the letters of CAB add up to?', ['6', '5', '7', '9'], '3 + 1 + 2 = 6.', () => [...'CAB'].reduce((t, c) => t + c.charCodeAt(0) - 64, 0)],
  ['B-F10c', 'F10', 3, 'Hostel rule: students must return by 9 pm, except on Saturdays, when they may return by 10 pm. Ravi returned at 9:30 pm on a Friday. Did Ravi break the rule?', ['Yes, the limit on Friday is 9 pm', 'No, 9:30 pm is before 10 pm', 'No, Friday is counted with Saturday', 'It cannot be known'], 'The later limit applies only on Saturdays.'],

  // ---------------- Quantitative aptitude, part 1
  ['B-Q1a', 'Q1', 2, 'What is the remainder when 1,234 is divided by 9?', ['1', '2', '3', '4'], 'The digits add to 10, which leaves 1 on division by 9.', () => 1234 % 9],
  ['B-Q5a', 'Q5', 2, 'The average of five numbers is 24. Four of them are 20, 22, 25 and 27. What is the fifth?', ['26', '24', '28', '23'], 'The total is 120; the four add to 94; the fifth is 26.', () => 24 * 5 - (20 + 22 + 25 + 27)],
  ['B-Q8a', 'Q8', 2, '₹720 is shared between A and B in the ratio 5 : 7. How much does B get?', ['₹420', '₹300', '₹360', '₹504'], 'B gets 7 of 12 parts: 720 × 7/12 = 420.', () => `₹${(720 * 7) / 12}`],
  ['B-Q9a', 'Q9', 2, 'A price rises from ₹250 to ₹300. What is the percentage increase?', ['20%', '16.67%', '25%', '50%'], 'The rise is 50 on 250: 20%.', () => `${((300 - 250) / 250) * 100}%`],
  ['B-Q10a', 'Q10', 2, 'A shirt bought for ₹480 is sold at a profit of 25%. What is the selling price?', ['₹600', '₹505', '₹580', '₹640'], '480 × 1.25 = 600.', () => `₹${480 * 1.25}`],
  ['B-Q11a', 'Q11', 2, 'What is the simple interest on ₹5,000 at 8% a year for 3 years?', ['₹1,200', '₹400', '₹1,300', '₹6,200'], '5,000 × 8 × 3 ÷ 100 = 1,200.', () => `₹${((5000 * 8 * 3) / 100).toLocaleString('en-IN')}`],
  ['B-Q15a', 'Q15', 2, 'A can finish a job in 12 days and B in 24 days. Working together, how long do they take?', ['8 days', '6 days', '18 days', '36 days'], '1/12 + 1/24 = 1/8, so 8 days.', () => `${Math.round(1 / (1 / 12 + 1 / 24))} days`],
  ['B-Q17a', 'Q17', 2, 'A bus covers 180 km in 3 hours. At the same speed, how long will 300 km take?', ['5 hours', '4 hours', '4.5 hours', '6 hours'], 'The speed is 60 km/h; 300 ÷ 60 = 5 hours.', () => `${300 / (180 / 3)} hours`],

  // ---------------- Quantitative aptitude, part 2 (medium and hard)
  ['B-Q2a', 'Q2', 2, 'What is the LCM of 12, 18 and 30?', ['180', '90', '360', '6'], '12 = 2²×3, 18 = 2×3², 30 = 2×3×5; LCM = 2²×3²×5 = 180.', () => Array.from({ length: 1000 }, (_, i) => i + 1).find((n) => [12, 18, 30].every((d) => n % d === 0))],
  ['B-Q2b', 'Q2', 3, 'Two numbers have HCF 12 and LCM 360. One of them is 72. What is the other?', ['60', '48', '72', '30'], 'The product of the numbers equals HCF × LCM: 12 × 360 ÷ 72 = 60.', () => (12 * 360) / 72],
  ['B-Q12a', 'Q12', 2, 'What is the compound interest on ₹10,000 at 10% a year for 2 years, compounded yearly?', ['₹2,100', '₹2,000', '₹2,200', '₹1,000'], '10,000 × 1.1² − 10,000 = 2,100.', () => `₹${Math.round(10000 * 1.1 ** 2 - 10000).toLocaleString('en-IN')}`],
  ['B-Q12b', 'Q12', 3, 'At 5% a year, compound interest and simple interest on a sum differ by ₹25 over 2 years. What is the sum?', ['₹10,000', '₹5,000', '₹12,500', '₹25,000'], 'The difference for 2 years is P × (0.05)², so P = 25 ÷ 0.0025 = 10,000.', () => `₹${Math.round(25 / 0.05 ** 2).toLocaleString('en-IN')}`],
  ['B-Q14a', 'Q14', 2, 'In what ratio must rice at ₹40 a kg be mixed with rice at ₹55 a kg to get a mixture worth ₹45 a kg?', ['2 : 1', '1 : 2', '3 : 2', '1 : 1'], 'By alligation: (55 − 45) : (45 − 40) = 10 : 5 = 2 : 1.', () => `${(55 - 45) / 5} : ${(45 - 40) / 5}`],
  ['B-Q14b', 'Q14', 3, 'A 40-litre mixture has milk and water in the ratio 3 : 1. How much water must be added to make the ratio 3 : 2?', ['10 litres', '5 litres', '8 litres', '15 litres'], 'Milk is 30 L. For 3 : 2 water must be 20 L; there are 10 L, so add 10 L.', () => `${(30 * 2) / 3 - 10} litres`],
  ['B-Q20a', 'Q20', 2, 'If x² − 5x + 6 = 0, what are the values of x?', ['2 and 3', '−2 and −3', '1 and 6', '−1 and 6'], '(x − 2)(x − 3) = 0.'],
  ['B-Q20b', 'Q20', 3, 'If x + 1/x = 5, what is x² + 1/x²?', ['23', '25', '27', '10'], 'Squaring: x² + 2 + 1/x² = 25, so the answer is 23.', () => 5 ** 2 - 2],
  ['B-Q24a', 'Q24', 2, 'A rectangle has an area of 96 cm² and a length of 12 cm. What is its perimeter?', ['40 cm', '20 cm', '48 cm', '32 cm'], 'The width is 8 cm; perimeter = 2 × (12 + 8) = 40 cm.', () => `${2 * (12 + 96 / 12)} cm`],
  ['B-Q24b', 'Q24', 3, 'The radius of a circle is increased by 20%. By what percentage does its area increase?', ['44%', '20%', '40%', '24%'], 'Area grows by 1.2² = 1.44, an increase of 44%.', () => `${Math.round((1.2 ** 2 - 1) * 100)}%`],
  ['B-Q26a', 'Q26', 2, 'In how many ways can the letters of the word CODE be arranged?', ['24', '4', '12', '16'], '4 different letters: 4! = 24.', () => 4 * 3 * 2],
  ['B-Q26b', 'Q26', 3, 'A committee of 3 is chosen from 5 men and 4 women. In how many ways can it have exactly 2 women?', ['30', '20', '40', '84'], '4C2 × 5C1 = 6 × 5 = 30.', () => comb(4, 2) * comb(5, 1)],
  ['B-Q27a', 'Q27', 2, 'A fair die is thrown once. What is the probability of a number greater than 4?', ['1/3', '1/6', '1/2', '2/3'], 'Only 5 and 6 qualify: 2/6 = 1/3.'],
  ['B-Q27b', 'Q27', 3, 'Two cards are drawn one after the other, without replacement, from a pack of 52. What is the probability that both are aces?', ['1/221', '1/169', '1/26', '2/221'], '4/52 × 3/51 = 1/221.', () => `1/${Math.round(1 / ((4 / 52) * (3 / 51)))}`],

  // ---------------- Logical and non-verbal, part 1
  ['B-L1a', 'L1', 2, 'What comes next: 3, 7, 15, 31, 63, ?', ['127', '95', '111', '126'], 'Each term is twice the one before plus 1.', () => 63 * 2 + 1],
  ['B-L2a', 'L2', 2, 'If CAT is written as DBU in a code, how is DOG written?', ['EPH', 'CNF', 'EOH', 'FQI'], 'Each letter moves one place forward.', () => [...'DOG'].map((c) => String.fromCharCode(c.charCodeAt(0) + 1)).join('')],
  ['B-L7a', 'L7', 2, 'P, Q, R, S and T sit in a row facing north. R is in the middle. P is at the left end. T is just to the right of R. Q is not at the right end. Who is at the right end?', ['S', 'Q', 'T', 'R'], 'From the left: P, Q, R, T, S.'],
  ['B-L10a', 'L10', 2, 'All pens are tools. All tools are useful. Which conclusion must follow?', ['All pens are useful', 'All useful things are pens', 'Some pens are not tools', 'No useful thing is a pen'], 'Pens are inside tools, and tools are inside useful things.'],
  ['B-N1a', 'N1', 2, 'Which comes next: ▲ ▶ ▼ ◀ ▲ ?', ['▶', '▲', '▼', '◀'], 'The arrow turns a quarter turn clockwise each time.'],

  // ---------------- Logical and non-verbal, part 2 (medium and hard)
  ['B-L4a', 'L4', 2, 'Meena walks 4 km north, turns right and walks 3 km. How far is she from where she started?', ['5 km', '7 km', '1 km', '6 km'], 'The two legs are at right angles: √(16 + 9) = 5.', () => `${Math.hypot(4, 3)} km`],
  ['B-L4b', 'L4', 3, 'A man faces east. He turns 90° anticlockwise, then 180°, then 90° clockwise. Which way does he face now?', ['West', 'East', 'North', 'South'], 'East → north → south → west.', () => ['North', 'East', 'South', 'West'][(1 - 1 + 2 + 1) % 4]],
  ['B-L5a', 'L5', 2, 'Pointing to a man in a photo, Asha says, "He is the only son of my mother’s father." Who is the man to Asha?', ['Maternal uncle', 'Brother', 'Father', 'Grandfather'], 'Her mother’s father’s only son is her mother’s brother.'],
  ['B-L5b', 'L5', 3, 'A is the brother of B. C is the mother of A. D is the father of C. E is the wife of D. How is E related to B?', ['Grandmother', 'Mother', 'Aunt', 'Sister'], 'C is also B’s mother; D and E are C’s parents.'],
  ['B-L8a', 'L8', 2, 'Six people sit evenly around a round table. Going one way round, how many sit between two people who are directly opposite each other?', ['2', '1', '3', '4'], 'Opposite seats are three apart, with two seats between.', () => 6 / 2 - 1],
  ['B-L8b', 'L8', 3, 'A, B, C, D, E and F sit around a round table facing the centre. A is opposite D. B is just to the right of A. C is opposite B. E is just to the left of D. Who is just to the right of C?', ['F', 'A', 'D', 'E'], 'Counting to the right from A: A, B, E, D, C, F.'],
  ['B-L12a', 'L12', 2, 'If it rains, the match is cancelled. The match was not cancelled. Which must be true?', ['It did not rain', 'It rained', 'It may or may not have rained', 'The match was postponed'], 'Had it rained, the match would have been cancelled.'],
  ['B-L12b', 'L12', 3, 'You may take the test only if you have registered. Priya took the test. Which must be true?', ['Priya had registered', 'Everyone who registered took the test', 'Priya had not registered', 'Nothing can be concluded'], 'Registering is necessary for taking the test.'],
  ['B-N2a', 'N2', 2, 'A mirror is held to the right of the letters AMT. What appears in the mirror?', ['TMA', 'AMT', 'MTA', 'ATM'], 'The order reverses; A, M and T look the same when flipped left to right.', () => [...'AMT'].reverse().join('')],
  ['B-N2b', 'N2', 3, 'A clock shows 3:00. What time does its mirror image appear to show?', ['9:00', '3:00', '6:00', '12:15'], 'The mirror time is 12:00 minus the real time.', () => `${12 - 3}:00`],

  // ---------------- Verbal ability, part 1
  ['B-V1a', 'V1', 2, 'Fill in the blank: He is ___ honest officer.', ['an', 'a', 'the', 'no article'], '"Honest" begins with a vowel sound.'],
  ['B-V5a', 'V5', 2, 'Which word is closest in meaning to "abundant"?', ['plentiful', 'scarce', 'ancient', 'brief'], '"Abundant" means present in large quantity.'],
  ['B-V3a', 'V3', 2, 'Choose the best correction: "The list of items are on the desk."', ['The list of items is on the desk.', 'The list of item are on the desk.', 'The lists of items is on the desk.', 'The list of items were on the desk.'], 'The subject is "list", which is singular.'],
  ['B-V10a', 'V10', 2, 'According to the passage, what is the stored rainwater mainly used for?', ['Gardens and cleaning', 'Drinking', 'Running factories', 'Generating power'], 'The passage names gardens and cleaning.', null, { context: PASSAGE, set: 'B-PASSAGE', pos: 1 }],
  ['B-V10b', 'V10', 2, 'Which statement does the passage support?', ['Towns that built tanks early have had fewer summer water cuts', 'Rainwater tanks cost nothing to build', 'Stored rainwater replaces all treated water', 'Tanks are useful only in the rainy months'], 'The last sentence says so.', null, { context: PASSAGE, set: 'B-PASSAGE', pos: 2 }],

  // ---------------- Verbal ability, part 2 (medium and hard)
  ['B-V2a', 'V2', 2, 'Which part has the error? "Each of the boys / have brought / his own / lunch box."', ['have brought', 'Each of the boys', 'his own', 'lunch box'], '"Each" takes a singular verb: "has brought".'],
  ['B-V2b', 'V2', 3, 'Which part has the error? "Hardly had he reached / the station / than the train / left."', ['than the train', 'Hardly had he reached', 'the station', 'left'], '"Hardly" pairs with "when", not "than".'],
  ['B-V4a', 'V4', 2, 'Fill in the blank: She was not interested ___ joining the club.', ['in', 'on', 'for', 'to'], 'One is interested in something.'],
  ['B-V4b', 'V4', 3, 'Fill in the blank: The committee’s decision was ___; not a single member disagreed.', ['unanimous', 'ambiguous', 'anonymous', 'arbitrary'], '"Unanimous" means agreed by everyone.'],
  ['B-V5b', 'V5', 2, 'Which word is opposite in meaning to "expand"?', ['contract', 'extend', 'enlarge', 'explain'], 'To contract is to become smaller.'],
  ['B-V5c', 'V5', 3, 'Which word is closest in meaning to "candid"?', ['frank', 'secretive', 'sweet', 'careless'], '"Candid" means open and honest.'],
  ['B-V7a', 'V7', 2, 'What does the idiom "break the ice" mean?', ['Start a conversation and ease awkwardness', 'End a friendship', 'Take a great risk', 'Spoil a plan'], 'It means to make people feel at ease at the start.'],
  ['B-V7b', 'V7', 3, 'Which one word means a person who loves and collects books?', ['bibliophile', 'philatelist', 'lexicographer', 'numismatist'], 'A philatelist collects stamps; a numismatist, coins.'],
  ['B-V1b', 'V1', 2, 'Fill in the blank: The cat jumped ___ the table from the chair.', ['onto', 'in', 'at', 'of'], '"Onto" shows movement to a surface.'],
  ['B-V1c', 'V1', 3, 'Which sentence is correct?', ['One of my friends lives in Pune.', 'One of my friend lives in Pune.', 'One of my friends live in Pune.', 'One of my friend live in Pune.'], '"One of" takes a plural noun and a singular verb.'],

  // ---------------- Data interpretation: one data set, five questions
  ['B-D1a', 'D1', 2, 'Which branch placed the highest percentage of the students who appeared?', ['CSE', 'ECE', 'EEE', 'MECH'], 'CSE 75%, ECE 65%, EEE 60%, MECH 55%, CIVIL 45%.', null, { context: DI_TABLE, set: 'B-PLACEMENT', pos: 1 }],
  ['B-D1b', 'D1', 2, 'How many students were placed in all?', ['253', '243', '263', '400'], '90 + 65 + 36 + 44 + 18 = 253.', () => 90 + 65 + 36 + 44 + 18, { context: DI_TABLE, set: 'B-PLACEMENT', pos: 2 }],
  ['B-D1c', 'D1', 2, 'What percentage of the MECH students who appeared were placed?', ['55%', '44%', '50%', '60%'], '44 out of 80 is 55%.', () => `${Math.round((44 / 80) * 100)}%`, { context: DI_TABLE, set: 'B-PLACEMENT', pos: 3 }],
  ['B-D1d', 'D1', 2, 'What is the ratio of students who appeared from ECE to those from CIVIL?', ['5 : 2', '2 : 5', '5 : 3', '3 : 1'], '100 : 40 = 5 : 2.', () => `${100 / 20} : ${40 / 20}`, { context: DI_TABLE, set: 'B-PLACEMENT', pos: 4 }],
  ['B-D1e', 'D1', 2, 'About what percentage of all students who appeared were placed?', ['63%', '58%', '68%', '73%'], '253 out of 400 is about 63%.', () => `${Math.round((253 / 400) * 100)}%`, { context: DI_TABLE, set: 'B-PLACEMENT', pos: 5 }],
];

const SLUGS = {
  F1: 'number-sense-and-place-value', F2: 'squares-cubes', F3: 'fast-multiplication-and-division', F4: 'fractions', F5: 'approximation-and-order-of-operations',
  F6: 'divisibility-factors-and-primes', F7: 'forming-and-solving-simple-equations', F8: 'reading-tables-and-charts', F9: 'english-basics-parts-of-speech-tenses-agreement',
  F10: 'logic-basics-alphabet-positions-and-reading-conditions',
  Q1: 'number-system', Q2: 'hcf-and-lcm', Q5: 'averages', Q8: 'ratio-proportion', Q9: 'percentages', Q10: 'profit-loss', Q11: 'simple-interest', Q12: 'compound-interest',
  Q14: 'mixtures-alligations', Q15: 'time-work', Q17: 'speed-distance', Q20: 'algebra-equations-inequalities-quadratics', Q24: 'mensuration-area-and-perimeter',
  Q26: 'permutations-and-combinations', Q27: 'probability',
  L1: 'number-series', L2: 'coding-decoding', L4: 'direction-sense', L5: 'blood-relations', L7: 'linear-seating-arrangement', L8: 'circular-seating-arrangement',
  L10: 'syllogisms', L12: 'logical-deductions-if-then', N1: 'figure-series-and-classification', N2: 'mirror-and-water-images',
  V1: 'grammar-essentials-articles-prepositions-agreement', V2: 'error-spotting', V3: 'sentence-correction', V4: 'fill-in-the-blanks', V5: 'synonyms-antonyms',
  V7: 'idioms-phrases-and-one-word-substitution', V10: 'reading-comprehension', D1: 'tables',
};

const KEYS = ['A', 'B', 'C', 'D'];
// The right answer's position is spread over A to D in a fixed way, so the same sample always reads the same.
const build = (rows) => rows.map(([ref, code, level, stem, texts, solution, check, extra], i) => {
  const at = (i * 7 + 3) % 4;
  const wrong = texts.slice(1);
  const ordered = [...wrong.slice(0, at), texts[0], ...wrong.slice(at)];
  return {
    ref, topicCode: code, topicSlug: SLUGS[code], level, stem, solution, check: check ?? null,
    options: ordered.map((text, n) => ({ key: KEYS[n], text })), correctKey: KEYS[at],
    context: extra?.context ?? null, setId: extra?.set ?? null, setPos: extra?.pos ?? null,
  };
});

const questions = () => build(ROWS);

module.exports = { questions, build, SLUGS };
