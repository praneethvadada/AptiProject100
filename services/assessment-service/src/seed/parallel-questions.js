// A second set of SAMPLE questions (R-17), so that a final test can be built beside every baseline (spec 8.3): another
// question for each topic and level the baseline asks, with its own passage and data table. Same row format as the
// baseline samples; every numeric answer is recomputed by the unit test.
const { build } = require('./baseline-questions');

const comb = (n, r) => (r === 0 ? 1 : (comb(n - 1, r - 1) * n) / r);
const factors = (n) => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0).length;
const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;

const SALES = {
  title: 'Books sold by a publisher',
  table: { head: ['City', 'Printed', 'Online'], rows: [['Delhi', '150', '90'], ['Mumbai', '120', '130'], ['Chennai', '80', '60'], ['Pune', '100', '50'], ['Kochi', '50', '70']] },
};
const LIBRARY = {
  title: 'Read the passage',
  text: 'A village library began lending books by bicycle to people who could not visit it. Within a year the number of readers had doubled, and children borrowed the most books. The service depends on volunteers, who each give two evenings a week.',
};

const ROWS = [
  // ---------------- Foundations, as asked in part 1
  ['P-F2a', 'F2', 2, 'What is 23² − 17²?', ['240', '36', '200', '260'], '23² − 17² = (23 − 17)(23 + 17) = 6 × 40 = 240.', () => 23 ** 2 - 17 ** 2],
  ['P-F3a', 'F3', 2, 'What is 102 × 35?', ['3,570', '3,500', '3,535', '3,640'], '102 × 35 = 100 × 35 + 2 × 35 = 3,570.', () => 102 * 35],
  ['P-F4a', 'F4', 2, 'Which of these is equal to 5/8?', ['62.5%', '58%', '6.25%', '65%'], '1/8 is 12.5%, so 5/8 is 62.5%.', () => `${(5 / 8) * 100}%`],
  ['P-F5a', 'F5', 2, 'What is 24 − 8 ÷ 4 + 5 × 3?', ['37', '19', '63', '27'], 'Divide and multiply first: 24 − 2 + 15 = 37.', () => 24 - 8 / 4 + 5 * 3],
  ['P-F7a', 'F7', 2, 'If 7x + 5 = 4x + 23, what is x?', ['6', '9', '3', '18'], '7x − 4x = 23 − 5, so 3x = 18 and x = 6.', () => (23 - 5) / (7 - 4)],
  ['P-F8a', 'F8', 2, 'In which month was the rainfall twice that of September?', ['July', 'June', 'August', 'September'], 'September had 90 mm; twice that is 180 mm, in July.', null,
    { context: { title: 'Rainfall in a town', table: { head: ['Month', 'Rainfall (mm)'], rows: [['June', '120'], ['July', '180'], ['August', '150'], ['September', '90']] } } }],
  ['P-F9a', 'F9', 2, 'Which sentence is correct?', ['They have lived in this city for ten years.', 'They are living in this city since ten years.', 'They live in this city since ten years.', 'They has lived in this city for ten years.'], 'A state that began in the past and continues, with "for", takes the present perfect.'],
  ['P-F10a', 'F10', 2, 'In the English alphabet, which letter is fourth to the left of the fifteenth letter from the left?', ['K', 'S', 'J', 'L'], 'The fifteenth letter is O; four places to the left is K.', () => String.fromCharCode(64 + 15 - 4)],

  // ---------------- Foundations, as asked in part 2 (and second questions for the topics both parts ask)
  ['P-F1a', 'F1', 2, 'What is the place value of 5 in 8,52,396?', ['50,000', '5', '5,000', '5,00,000'], '5 stands in the ten-thousands place: 50,000.', () => (5 * 10 ** 4).toLocaleString('en-IN')],
  ['P-F1b', 'F1', 3, 'What is the difference between the place values of the two 6s in 6,46,000?', ['5,94,000', '0', '6,06,000', '5,40,000'], '6,00,000 − 6,000 = 5,94,000.', () => (600000 - 6000).toLocaleString('en-IN')],
  ['P-F4b', 'F4', 2, 'What is 37.5% of 320?', ['120', '128', '112', '100'], '37.5% is 3/8, and 3/8 of 320 is 120.', () => 0.375 * 320],
  ['P-F4c', 'F4', 3, 'Which of these is the largest?', ['4/7', '5/9', '0.54', '55%'], '4/7 ≈ 0.571, 5/9 ≈ 0.556, so 4/7 is the largest.'],
  ['P-F6a', 'F6', 2, 'Which of these numbers is divisible by 11?', ['2,728', '2,729', '3,728', '4,517'], '2 − 7 + 2 − 8 = −11, a multiple of 11.'],
  ['P-F6b', 'F6', 3, 'How many factors does 360 have?', ['24', '18', '20', '12'], '360 = 2³ × 3² × 5, so it has 4 × 3 × 2 = 24 factors.', () => factors(360)],
  ['P-F7b', 'F7', 2, 'Three times a number, increased by 7, gives 40. What is the number?', ['11', '13', '9', '15'], '3x + 7 = 40, so x = 11.', () => (40 - 7) / 3],
  ['P-F7c', 'F7', 3, 'Three consecutive odd numbers add up to 99. What is the smallest?', ['31', '33', '35', '29'], 'The middle number is 33, so the smallest is 31.', () => 99 / 3 - 2],
  ['P-F8b', 'F8', 2, 'What is the average number of runs?', ['55', '50', '60', '52'], '(45 + 60 + 35 + 80) ÷ 4 = 55.', () => (45 + 60 + 35 + 80) / 4,
    { context: { title: 'Runs scored in four matches', table: { head: ['Match', 'Runs'], rows: [['First', '45'], ['Second', '60'], ['Third', '35'], ['Fourth', '80']] } } }],
  ['P-F8c', 'F8', 3, 'By what percentage did income rise from the third quarter to the fourth?', ['25%', '20%', '55%', '27.5%'], 'The rise is 55 on 220: 25%.', () => `${((275 - 220) / 220) * 100}%`,
    { context: { title: 'Income by quarter (₹ thousand)', table: { head: ['Quarter', 'Income'], rows: [['First', '200'], ['Second', '250'], ['Third', '220'], ['Fourth', '275']] } } }],
  ['P-F9b', 'F9', 2, 'Fill in the blank: Each of the students ___ a laptop.', ['has', 'have', 'are having', 'were having'], '"Each" takes a singular verb.'],
  ['P-F9c', 'F9', 3, 'Which sentence is correct?', ['Neither of them has finished the work.', 'Neither of them have finished the work.', 'Neither of them are finished the work.', 'Neither of them has finish the work.'], '"Neither" is singular, and "has" takes the past participle.'],
  ['P-F10b', 'F10', 2, 'If A = 1, B = 2, and so on up to Z = 26, what do the letters of DAD add up to?', ['9', '8', '10', '12'], '4 + 1 + 4 = 9.', () => [...'DAD'].reduce((t, c) => t + c.charCodeAt(0) - 64, 0)],
  ['P-F10c', 'F10', 3, 'Club rule: members under 18 need a parent’s signature for evening events, but not for morning events. Sana is 16 and goes to an evening event with no signature. Is the rule broken?', ['Yes, evening events need a signature for anyone under 18', 'No, 16 is close to 18', 'No, signatures are only for morning events', 'It cannot be known'], 'Sana is under 18 and the event is in the evening.'],
  ['P-F4d', 'F4', 2, 'What is 12.5% of 640?', ['80', '64', '72', '125'], '12.5% is 1/8, and 1/8 of 640 is 80.', () => 0.125 * 640],
  ['P-F7d', 'F7', 2, 'If 4(x − 3) = 20, what is x?', ['8', '5', '2', '23'], 'x − 3 = 5, so x = 8.', () => 20 / 4 + 3],
  ['P-F8d', 'F8', 2, 'How many more visitors came on Sunday than on Friday?', ['140', '120', '160', '460'], '320 − 180 = 140.', () => 320 - 180,
    { context: { title: 'Visitors to a museum', table: { head: ['Day', 'Visitors'], rows: [['Friday', '180'], ['Saturday', '260'], ['Sunday', '320']] } } }],
  ['P-F9d', 'F9', 2, 'Fill in the blank: By the time we arrived, the film ___.', ['had started', 'has started', 'starts', 'is starting'], 'An action finished before another past action takes the past perfect.'],
  ['P-F10d', 'F10', 2, 'In the English alphabet, which letter is midway between G and Q?', ['L', 'K', 'M', 'J'], 'G is 7 and Q is 17; the middle is 12, which is L.', () => String.fromCharCode(64 + (7 + 17) / 2)],

  // ---------------- Quantitative aptitude, as asked in part 1
  ['P-Q1a', 'Q1', 2, 'What is the remainder when 2,345 is divided by 11?', ['2', '1', '3', '5'], '11 × 213 = 2,343, which leaves 2.', () => 2345 % 11],
  ['P-Q5a', 'Q5', 2, 'The average of four numbers is 36. Three of them are 30, 34 and 42. What is the fourth?', ['38', '36', '40', '35'], 'The total is 144; the three add to 106; the fourth is 38.', () => 36 * 4 - (30 + 34 + 42)],
  ['P-Q8a', 'Q8', 2, '₹900 is shared between A and B in the ratio 4 : 5. How much does A get?', ['₹400', '₹500', '₹450', '₹360'], 'A gets 4 of 9 parts: 900 × 4/9 = 400.', () => rupees((900 * 4) / 9)],
  ['P-Q9a', 'Q9', 2, 'A price falls from ₹400 to ₹340. What is the percentage decrease?', ['15%', '17.65%', '60%', '12%'], 'The fall is 60 on 400: 15%.', () => `${((400 - 340) / 400) * 100}%`],
  ['P-Q10a', 'Q10', 2, 'A chair bought for ₹650 is sold at a loss of 20%. What is the selling price?', ['₹520', '₹630', '₹780', '₹550'], '650 × 0.8 = 520.', () => rupees(650 * 0.8)],
  ['P-Q11a', 'Q11', 2, 'What is the simple interest on ₹8,000 at 6% a year for 2 years?', ['₹960', '₹480', '₹1,060', '₹8,960'], '8,000 × 6 × 2 ÷ 100 = 960.', () => rupees((8000 * 6 * 2) / 100)],
  ['P-Q15a', 'Q15', 2, 'A can finish a job in 10 days and B in 15 days. Working together, how long do they take?', ['6 days', '5 days', '12.5 days', '25 days'], '1/10 + 1/15 = 1/6, so 6 days.', () => `${Math.round(1 / (1 / 10 + 1 / 15))} days`],
  ['P-Q17a', 'Q17', 2, 'A car covers 240 km in 4 hours. At the same speed, how long will 420 km take?', ['7 hours', '6 hours', '6.5 hours', '8 hours'], 'The speed is 60 km/h; 420 ÷ 60 = 7 hours.', () => `${420 / (240 / 4)} hours`],

  // ---------------- Quantitative aptitude, as asked in part 2
  ['P-Q2a', 'Q2', 2, 'What is the HCF of 48, 72 and 120?', ['24', '12', '48', '6'], '48 = 2⁴×3, 72 = 2³×3², 120 = 2³×3×5; HCF = 2³×3 = 24.', () => [48, 72, 120].reduce((a, b) => { while (b) [a, b] = [b, a % b]; return a; })],
  ['P-Q2b', 'Q2', 3, 'Two numbers have HCF 15 and LCM 300. One of them is 60. What is the other?', ['75', '45', '90', '60'], '15 × 300 ÷ 60 = 75.', () => (15 * 300) / 60],
  ['P-Q12a', 'Q12', 2, 'What is the compound interest on ₹8,000 at 5% a year for 2 years, compounded yearly?', ['₹820', '₹800', '₹840', '₹400'], '8,000 × 1.05² − 8,000 = 820.', () => rupees(8000 * 1.05 ** 2 - 8000)],
  ['P-Q12b', 'Q12', 3, 'At 10% a year, compound interest and simple interest on a sum differ by ₹50 over 2 years. What is the sum?', ['₹5,000', '₹500', '₹10,000', '₹2,500'], 'The difference for 2 years is P × (0.1)², so P = 50 ÷ 0.01 = 5,000.', () => rupees(50 / 0.1 ** 2)],
  ['P-Q14a', 'Q14', 2, 'In what ratio must tea at ₹60 a packet be mixed with tea at ₹90 to get a mixture worth ₹66?', ['4 : 1', '1 : 4', '3 : 1', '2 : 1'], 'By alligation: (90 − 66) : (66 − 60) = 24 : 6 = 4 : 1.', () => `${(90 - 66) / 6} : ${(66 - 60) / 6}`],
  ['P-Q14b', 'Q14', 3, 'A 60-litre mixture has milk and water in the ratio 2 : 1. How much water must be added to make the ratio 1 : 1?', ['20 litres', '10 litres', '30 litres', '40 litres'], 'Milk is 40 L and water 20 L; add 20 L of water.', () => `${(60 * 2) / 3 - 60 / 3} litres`],
  ['P-Q20a', 'Q20', 2, 'If x² − 7x + 12 = 0, what are the values of x?', ['3 and 4', '−3 and −4', '2 and 6', '1 and 12'], '(x − 3)(x − 4) = 0.'],
  ['P-Q20b', 'Q20', 3, 'If x − 1/x = 4, what is x² + 1/x²?', ['18', '16', '14', '20'], 'Squaring: x² − 2 + 1/x² = 16, so the answer is 18.', () => 4 ** 2 + 2],
  ['P-Q24a', 'Q24', 2, 'A rectangle has a perimeter of 54 cm and a length of 17 cm. What is its area?', ['170 cm²', '272 cm²', '100 cm²', '340 cm²'], 'The width is 27 − 17 = 10 cm; the area is 170 cm².', () => `${17 * (54 / 2 - 17)} cm²`],
  ['P-Q24b', 'Q24', 3, 'The side of a square is increased by 30%. By what percentage does its area increase?', ['69%', '30%', '60%', '90%'], 'Area grows by 1.3² = 1.69, an increase of 69%.', () => `${Math.round((1.3 ** 2 - 1) * 100)}%`],
  ['P-Q26a', 'Q26', 2, 'In how many ways can the letters of the word MANGO be arranged?', ['120', '24', '60', '720'], '5 different letters: 5! = 120.', () => 5 * 4 * 3 * 2],
  ['P-Q26b', 'Q26', 3, 'A team of 4 is chosen from 6 men and 3 women. In how many ways can it have exactly 1 woman?', ['60', '45', '120', '20'], '3C1 × 6C3 = 3 × 20 = 60.', () => comb(3, 1) * comb(6, 3)],
  ['P-Q27a', 'Q27', 2, 'A fair die is thrown once. What is the probability of a prime number?', ['1/2', '1/3', '2/3', '1/6'], '2, 3 and 5 are prime: 3/6 = 1/2.'],
  ['P-Q27b', 'Q27', 3, 'A bag has 5 red and 3 blue balls. Two are drawn without replacement. What is the probability that both are red?', ['5/14', '25/64', '5/8', '4/7'], '5/8 × 4/7 = 5/14.', () => `${(5 * 4) / 4}/${(8 * 7) / 4}`],

  // ---------------- Logical and non-verbal, as asked in part 1
  ['P-L1a', 'L1', 2, 'What comes next: 5, 11, 23, 47, ?', ['95', '94', '71', '96'], 'Each term is twice the one before plus 1.', () => 47 * 2 + 1],
  ['P-L2a', 'L2', 2, 'If SUN is written as TVO in a code, how is MOON written?', ['NPPO', 'LNNM', 'NOPO', 'NPQO'], 'Each letter moves one place forward.', () => [...'MOON'].map((c) => String.fromCharCode(c.charCodeAt(0) + 1)).join('')],
  ['P-L7a', 'L7', 2, 'A, B, C, D and E sit in a row facing north. C is in the middle. A is at the right end. E is just to the left of C. B is not at the left end. Who is at the left end?', ['D', 'B', 'E', 'A'], 'From the left: D, E, C, B, A.'],
  ['P-L10a', 'L10', 2, 'All roses are flowers. No flower is a stone. Which conclusion must follow?', ['No rose is a stone', 'All flowers are roses', 'Some roses are stones', 'All stones are roses'], 'Roses are inside flowers, and no flower is a stone.'],
  ['P-N1a', 'N1', 2, 'Which comes next: ◐ ◓ ◑ ◒ ◐ ?', ['◓', '◑', '◒', '◐'], 'The filled half turns a quarter turn clockwise each time.'],

  // ---------------- Logical and non-verbal, as asked in part 2
  ['P-L4a', 'L4', 2, 'Ravi walks 6 km east, turns left and walks 8 km. How far is he from where he started?', ['10 km', '14 km', '2 km', '12 km'], 'The two legs are at right angles: √(36 + 64) = 10.', () => `${Math.hypot(6, 8)} km`],
  ['P-L4b', 'L4', 3, 'A woman faces north. She turns 90° clockwise and then 135° anticlockwise. Which way does she face now?', ['North-west', 'North-east', 'South-west', 'West'], 'North → east → north-west.', () => ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'][(0 + 2 - 3 + 8) % 8]],
  ['P-L5a', 'L5', 2, 'Pointing to a girl, Ravi says, "She is the daughter of my grandfather’s only child." Who is she to Ravi?', ['Sister', 'Cousin', 'Aunt', 'Mother'], 'The grandfather’s only child is Ravi’s parent, so the girl is his sister.'],
  ['P-L5b', 'L5', 3, 'X is the sister of Y. Y is the son of Z. Z is the wife of W. V is the father of W. How is V related to X?', ['Grandfather', 'Father', 'Uncle', 'Brother'], 'W is X’s father and V is W’s father.'],
  ['P-L8a', 'L8', 2, 'Eight people sit evenly around a round table. Going one way round, how many sit between two people who are directly opposite each other?', ['3', '4', '2', '6'], 'Opposite seats are four apart, with three seats between.', () => 8 / 2 - 1],
  ['P-L8b', 'L8', 3, 'P, Q, R, S, T and U sit round a table facing the centre. P is opposite S. Q is just to the right of P. T is opposite Q. R is just to the left of S. Who is just to the right of T?', ['U', 'S', 'P', 'R'], 'Counting to the right from P: P, Q, R, S, T, U.'],
  ['P-L12a', 'L12', 2, 'If the alarm rings, the guard checks the gate. The alarm rang. Which must be true?', ['The guard checked the gate', 'The guard did not check the gate', 'The gate was open', 'The alarm rings only when the gate is open'], 'The condition was met, so what follows from it happened.'],
  ['P-L12b', 'L12', 3, 'A student gets a certificate only if they attend every session. Meera missed one session. Which must be true?', ['Meera does not get a certificate', 'Meera gets a certificate', 'Everyone who attended every session got one', 'Nothing can be concluded'], 'Attending every session is necessary.'],
  ['P-N2a', 'N2', 2, 'A mirror is held to the right of the letters HOW. What appears in the mirror?', ['WOH', 'HOW', 'OWH', 'HWO'], 'The order reverses; H, O and W look the same when flipped left to right.', () => [...'HOW'].reverse().join('')],
  ['P-N2b', 'N2', 3, 'A clock shows 4:30. What time does its mirror image appear to show?', ['7:30', '4:30', '8:30', '6:00'], 'The mirror time is 12:00 minus the real time.', () => '7:30'],

  // ---------------- Verbal ability, as asked in part 1
  ['P-V1a', 'V1', 2, 'Fill in the blank: She is ___ European diplomat.', ['a', 'an', 'no article', 'some'], '"European" begins with a "you" sound.'],
  ['P-V5a', 'V5', 2, 'Which word is closest in meaning to "rapid"?', ['swift', 'slow', 'heavy', 'quiet'], '"Rapid" means very quick.'],
  ['P-V3a', 'V3', 2, 'Choose the best correction: "Neither the manager nor the clerks was present."', ['Neither the manager nor the clerks were present.', 'Neither the manager or the clerks were present.', 'Neither the manager nor the clerks is present.', 'Neither of the manager nor the clerks was present.'], 'With "neither … nor", the verb agrees with the nearer subject.'],
  ['P-V10a', 'V10', 2, 'According to the passage, how do books reach people who cannot visit the library?', ['By bicycle', 'By post', 'By van', 'Online'], 'The first sentence says so.', null, { context: LIBRARY, set: 'P-PASSAGE', pos: 1 }],
  ['P-V10b', 'V10', 2, 'Which statement does the passage support?', ['Children borrowed more books than any other group', 'Volunteers are paid for two evenings a week', 'The number of readers fell within a year', 'Only adults use the service'], 'Children borrowed the most books.', null, { context: LIBRARY, set: 'P-PASSAGE', pos: 2 }],

  // ---------------- Verbal ability, as asked in part 2
  ['P-V2a', 'V2', 2, 'Which part has the error? "The furniture / in these rooms / are / very old."', ['are', 'The furniture', 'in these rooms', 'very old'], '"Furniture" is uncountable and takes "is".'],
  ['P-V2b', 'V2', 3, 'Which part has the error? "No sooner did he arrive / when the meeting / started / without him."', ['when the meeting', 'No sooner did he arrive', 'started', 'without him'], '"No sooner" pairs with "than".'],
  ['P-V4a', 'V4', 2, 'Fill in the blank: He insisted ___ paying the bill.', ['on', 'in', 'for', 'to'], 'One insists on something.'],
  ['P-V4b', 'V4', 3, 'Fill in the blank: Her explanation was so ___ that even the experts could not follow it.', ['convoluted', 'lucid', 'concise', 'obvious'], '"Convoluted" means needlessly complicated.'],
  ['P-V5b', 'V5', 2, 'Which word is opposite in meaning to "ancient"?', ['modern', 'old', 'historic', 'antique'], '"Modern" belongs to the present.'],
  ['P-V5c', 'V5', 3, 'Which word is closest in meaning to "frugal"?', ['thrifty', 'generous', 'fragile', 'lavish'], '"Frugal" means careful with money.'],
  ['P-V7a', 'V7', 2, 'What does the idiom "once in a blue moon" mean?', ['Very rarely', 'Very often', 'Only at night', 'During a full moon'], 'It describes something that hardly ever happens.'],
  ['P-V7b', 'V7', 3, 'Which one word means a person who speaks many languages?', ['polyglot', 'orator', 'novelist', 'pedant'], '"Poly" means many and "glot" tongue.'],
  ['P-V1b', 'V1', 2, 'Fill in the blank: He has been absent ___ Monday.', ['since', 'for', 'by', 'at'], '"Since" marks the point where a period began.'],
  ['P-V1c', 'V1', 3, 'Which sentence is correct?', ['He is one of those people who are never late.', 'He is one of those people who is never late.', 'He is one of those person who are never late.', 'He is one of those peoples who are never late.'], '"Who" refers to "people", so the verb is plural.'],
  ['P-V5d', 'V5', 2, 'Which word is closest in meaning to "assist"?', ['help', 'resist', 'insist', 'delay'], 'To assist is to help.'],
  ['P-V1d', 'V1', 2, 'Fill in the blank: The train arrives ___ six o’clock.', ['at', 'on', 'in', 'to'], '"At" is used with clock times.'],

  // ---------------- Data interpretation: one data set, five questions
  ['P-D1a', 'D1', 2, 'Which city sold the most books in all?', ['Mumbai', 'Delhi', 'Pune', 'Chennai'], 'Delhi 240, Mumbai 250, Chennai 140, Pune 150, Kochi 120.', null, { context: SALES, set: 'P-SALES', pos: 1 }],
  ['P-D1b', 'D1', 2, 'How many printed books were sold in all?', ['500', '400', '480', '520'], '150 + 120 + 80 + 100 + 50 = 500.', () => 150 + 120 + 80 + 100 + 50, { context: SALES, set: 'P-SALES', pos: 2 }],
  ['P-D1c', 'D1', 2, 'What share of the books sold in Pune were sold online?', ['33⅓%', '50%', '25%', '40%'], '50 out of 150 is one third.', () => `${Math.floor((50 / 150) * 100)}⅓%`, { context: SALES, set: 'P-SALES', pos: 3 }],
  ['P-D1d', 'D1', 2, 'What is the ratio of online sales in Chennai to online sales in Kochi?', ['6 : 7', '7 : 6', '8 : 5', '4 : 7'], '60 : 70 = 6 : 7.', () => `${60 / 10} : ${70 / 10}`, { context: SALES, set: 'P-SALES', pos: 4 }],
  ['P-D1e', 'D1', 2, 'About what percentage of all the books sold were sold online?', ['44%', '40%', '50%', '56%'], '400 out of 900 is about 44%.', () => `${Math.round((400 / 900) * 100)}%`, { context: SALES, set: 'P-SALES', pos: 5 }],
];

const questions = () => build(ROWS);

module.exports = { questions };
