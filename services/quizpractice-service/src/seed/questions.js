// SAMPLE questions. Every wrong option can name the mistake behind it (a mistake code) and say why.
// Real questions will be authored and reviewed in the author-editing service.

const MISTAKES = {
  PCT_NEW_BASE: 'working out the change on the new value',
  PCT_DECIMAL: 'putting the decimal point in the wrong place',
  PCT_PARTIAL: 'stopping before the last step',
  PCT_ADD_SUCCESSIVE: 'adding successive changes',
  PCT_COMPLEMENT: 'finding the other part instead of the part asked for',
  PCT_WRONG_PART: 'using the wrong part as the percentage',
  PCT_REVERSE_SAME: 'assuming the same percentage undoes a change',
  PCT_FLIPPED: 'dividing the wrong way round',
  PCT_PLUS_VS_OF: 'mixing up "x% of" with "x% more than"',
  FRAC_INVERT: 'turning the fraction upside down',
  FRAC_DIGITS: 'reading the digits as the top and bottom of a fraction',
  RATIO_WRONG_PART: 'giving a share the wrong ratio part',
  RATIO_ONE_PART: 'stopping at the value of one part',
  RATIO_EQUAL_SPLIT: 'splitting equally instead of in the ratio',
  RATIO_WRONG_TOTAL: 'dividing by one ratio part instead of the total parts',
  RATIO_ADD: 'adding the ratio difference instead of multiplying',
  RATIO_JOIN_NAIVE: 'joining two ratios without matching the shared term',
  RATIO_NOT_SIMPLEST: 'leaving the ratio not fully simplified',
  RATIO_WRONG_TERM: 'picking the wrong term of the ratio',
};

// [stem, correct, [[text, mistakeCode|null, why|null], ...three wrong options], shortcut]
const o = (text, code = null, why = null) => ({ text, code, why });
const QUESTIONS = {
  percentages: [
    ['A price rises from ₹400 to ₹500. What is the percentage increase?', '25%', [o('20%', 'PCT_NEW_BASE', 'You took 100 ÷ 500. A percentage change is worked out on the starting value: 100 ÷ 400 × 100 = 25%.'), o('100%'), o('125%', 'PCT_PLUS_VS_OF', '500 is 125% of 400, but the increase is only the part above 100%.')], '100 is a quarter of 400, so the increase is 25%.'],
    ['What is 15% of 240?', '36', [o('24', 'PCT_PARTIAL', 'That is 10% of 240. You still need 5% (12) and then add: 24 + 12 = 36.'), o('15'), o('360', 'PCT_DECIMAL', '240 × 1.5 treats 15% as 150%. 15% is 0.15, so 240 × 0.15 = 36.')], '10% of 240 is 24, 5% is 12, so 15% is 36.'],
    ['A price falls from ₹500 to ₹400. What is the percentage fall?', '20%', [o('25%', 'PCT_NEW_BASE', 'You took 100 ÷ 400. The fall is worked out on the starting value: 100 ÷ 500 × 100 = 20%.'), o('10%'), o('80%', 'PCT_COMPLEMENT', '80% is what is left (400 out of 500). The question asks for the fall.')], '100 is one fifth of 500, so the fall is 20%.'],
    ['A number is increased by 20% and then decreased by 20%. What is the net change?', '4% decrease', [o('No change', 'PCT_ADD_SUCCESSIVE', '+20% then −20% is not 0%. The second change works on the new value: 100 → 120 → 96.'), o('4% increase'), o('20% decrease')], 'Multiply the factors: 1.2 × 0.8 = 0.96, a 4% fall.'],
    ['40% of a number is 60. What is the number?', '150', [o('24', 'PCT_DECIMAL', 'That is 40% of 60. Here 60 is the 40% part, so divide: 60 ÷ 0.4 = 150.'), o('100'), o('240', 'PCT_FLIPPED', '60 × 4 multiplies by the wrong thing. 40% is 2/5, so the number is 60 × 5/2 = 150.')], '40% is 2 parts in 5, so one part is 30 and the whole is 150.'],
    ['A salary of ₹20,000 is raised by 12%. What is the new salary?', '₹22,400', [o('₹20,012', 'PCT_DECIMAL', 'You added 12 rupees. 12% of 20,000 is 2,400.'), o('₹24,000'), o('₹21,200', 'PCT_PARTIAL', 'That is a 6% rise. 12% of 20,000 is 2,400, so the new salary is 22,400.')], '10% is 2,000 and 2% is 400, so the rise is 2,400.'],
    ['Express 3/8 as a percentage.', '37.5%', [o('3.75%', 'PCT_DECIMAL', '3 ÷ 8 = 0.375. Multiply by 100 to get 37.5%, not 3.75%.'), o('0.375%'), o('62.5%', 'PCT_COMPLEMENT', '62.5% is 5/8, the part that is left. The question asks for 3/8.')], '1/8 is 12.5%, so 3/8 is 37.5%.'],
    ['In a class, 60% of the students are girls and there are 18 boys. How many students are there?', '45', [o('30', 'PCT_WRONG_PART', '18 is the boys, which is 40%, not 60%. So the class is 18 ÷ 0.4 = 45.'), o('27'), o('90')], 'Boys are 40% = 2/5 of the class. One fifth is 9, so the class is 45.'],
    ['A price rises by 25%. By what percentage must it fall to return to the original price?', '20%', [o('25%', 'PCT_REVERSE_SAME', 'The fall is taken from the bigger, new price. 100 → 125, and 25 out of 125 is 20%.'), o('15%'), o('30%')], '125 back to 100 is a drop of 25 out of 125, which is 1/5 = 20%.'],
    ['What is 12.5% of 480?', '60', [o('6', 'PCT_DECIMAL', '12.5% is 0.125, not 0.0125. 480 × 0.125 = 60.'), o('48'), o('120', 'PCT_PLUS_VS_OF', '120 is 25% of 480. 12.5% is half of that: 60.')], '12.5% is 1/8, and 480 ÷ 8 = 60.'],
    ['A population of 8,000 grows 10% a year for 2 years. What is it after 2 years?', '9,680', [o('9,600', 'PCT_ADD_SUCCESSIVE', 'Two 10% rises are not one 20% rise. Year 2 grows from 8,800: 8,800 × 1.1 = 9,680.'), o('8,800'), o('9,800')], '8,000 × 1.1 × 1.1 = 9,680.'],
    ['30 is what percent of 120?', '25%', [o('400%', 'PCT_FLIPPED', 'You divided 120 by 30. The part goes on top: 30 ÷ 120 × 100 = 25%.'), o('30%'), o('90%')], '30 is a quarter of 120, which is 25%.'],
  ],
  fractions: [
    ['What is 1/5 as a percentage?', '20%', [o('5%', 'FRAC_INVERT', 'You used 5 as the percentage. 1/5 = 0.2 = 20%.'), o('15%'), o('50%')], '1/5 of 100 is 20.'],
    ['What is 0.75 as a fraction in its simplest form?', '3/4', [o('7/5', 'FRAC_DIGITS', '0.75 is 75 hundredths: 75/100, which simplifies to 3/4.'), o('3/5'), o('1/75')], '75/100: divide top and bottom by 25.'],
    ['Which of these is the largest?', '3/5', [o('5/9'), o('4/7'), o('7/12')], 'As decimals: 0.6, 0.556, 0.571, 0.583.'],
    ['What is 7/8 as a percentage?', '87.5%', [o('12.5%', 'PCT_COMPLEMENT', '12.5% is 1/8, the part that is left. 7/8 is 100% − 12.5% = 87.5%.'), o('78%'), o('8.75%', 'PCT_DECIMAL', '7 ÷ 8 = 0.875, so 87.5%, not 8.75%.')], '1/8 is 12.5%, so 7/8 is 87.5%.'],
    ['What is 1/8 + 1/4 as a percentage?', '37.5%', [o('25%'), o('12.5%', 'PCT_PARTIAL', 'That is only the 1/8. Add the 1/4 (25%) too: 37.5%.'), o('35%')], '12.5% + 25% = 37.5%.'],
    ['What is 62.5% as a fraction?', '5/8', [o('3/8', 'PCT_COMPLEMENT', '3/8 is 37.5%, the other part. 62.5% = 5/8.'), o('5/6'), o('6/25')], '62.5% = 50% + 12.5% = 4/8 + 1/8.'],
  ],
  'ratio-proportion': [
    ['Share ₹60 in the ratio 2 : 3. What is the larger share?', '₹36', [o('₹24', 'RATIO_WRONG_PART', 'That is the smaller share. The larger share takes 3 parts: 3 × 12 = 36.'), o('₹30', 'RATIO_EQUAL_SPLIT', 'You split the money equally. The ratio 2 : 3 gives unequal shares.'), o('₹12', 'RATIO_ONE_PART', '12 is the value of one part. The larger share is 3 parts: 36.')], 'Five parts, so one part is 12. The larger share is 3 × 12.'],
    ['Two numbers are in the ratio 3 : 5 and add up to 40. What is the smaller number?', '15', [o('24', 'RATIO_WRONG_TOTAL', 'You used 3/5 of 40. Divide by the total parts (8): one part is 5, so the smaller number is 15.'), o('25'), o('5', 'RATIO_ONE_PART', '5 is one part. The smaller number is 3 parts.')], '40 ÷ 8 = 5 per part, so 3 parts is 15.'],
    ['Two numbers are in the ratio 4 : 7 and the first is 20. What is the second?', '35', [o('23', 'RATIO_ADD', 'You added the difference (3). Ratios are matched by multiplying: 20 ÷ 4 = 5 per part, so 7 × 5 = 35.'), o('28'), o('140')], 'One part is 20 ÷ 4 = 5, so the second is 7 × 5.'],
    ['A : B = 2 : 3 and B : C = 4 : 5. What is A : B : C?', '8 : 12 : 15', [o('2 : 3 : 5', 'RATIO_JOIN_NAIVE', 'B is 3 in one ratio and 4 in the other. Make them equal first (12): A : B = 8 : 12, B : C = 12 : 15.'), o('2 : 7 : 5'), o('6 : 9 : 20')], 'Make B the same: 12. Then A : B : C = 8 : 12 : 15.'],
    ['What is 18 : 24 in its simplest form?', '3 : 4', [o('9 : 12', 'RATIO_NOT_SIMPLEST', 'You divided by 2 only. Divide by the highest common factor, 6: 3 : 4.'), o('6 : 8'), o('2 : 3')], 'The highest common factor of 18 and 24 is 6.'],
    ['If x : y = 3 : 4, what is (x + y) : y?', '7 : 4', [o('3 : 4'), o('7 : 3', 'RATIO_WRONG_TERM', 'The second term is y, which is 4, not x.'), o('4 : 7')], 'Take x = 3, y = 4: (3 + 4) : 4.'],
  ],
};

module.exports = { MISTAKES, QUESTIONS };
