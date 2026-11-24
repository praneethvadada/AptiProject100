/** The six-step path shown on the public home, joining and the learner home. */
export const JOURNEY_STEPS = ['Choose goal', 'Baseline', 'Roadmap', 'Learn and practise', 'Mock tests', 'Ready'] as const;

/** Goals offered in "About you", by learner category. Batch learners get the goal from their batch. */
export const GOALS: { id: string; name: string; category: 'school' | 'college' | 'graduate' | 'competitive'; weeks: number }[] = [
  { id: 'reasoning-foundations', name: 'Reasoning foundations', category: 'school', weeks: 16 },
  { id: 'class10-foundations', name: 'Class 10 foundations', category: 'school', weeks: 16 },
  { id: 'cuet-general', name: 'CUET General Test', category: 'school', weeks: 12 },
  { id: 'nda-aptitude', name: 'NDA aptitude', category: 'school', weeks: 12 },
  { id: 'campus-placements', name: 'Campus placements', category: 'college', weeks: 12 },
  { id: 'off-campus-it', name: 'Off-campus IT jobs', category: 'college', weeks: 12 },
  { id: 'higher-studies', name: 'GATE and higher studies aptitude', category: 'college', weeks: 16 },
  { id: 'off-campus-it-grad', name: 'Off-campus IT jobs', category: 'graduate', weeks: 12 },
  { id: 'bank-po-clerk-grad', name: 'Bank PO and Clerk', category: 'graduate', weeks: 16 },
  { id: 'ssc-grad', name: 'SSC CGL and CHSL', category: 'graduate', weeks: 16 },
  { id: 'bank-po-clerk', name: 'Bank PO and Clerk', category: 'competitive', weeks: 16 },
  { id: 'ssc-cgl-chsl', name: 'SSC CGL and CHSL', category: 'competitive', weeks: 16 },
  { id: 'railways', name: 'Railways', category: 'competitive', weeks: 16 },
  { id: 'cat', name: 'CAT', category: 'competitive', weeks: 24 },
];

export const HOURS_OPTIONS = [3, 5, 7, 10] as const;
export function hoursHint(h: number): string {
  const perDay = Math.round((h * 60) / 5 / 5) * 5;
  return `About ${perDay} minutes a day on 5 days. You can change this any time.`;
}

/** Free plan limits (system design 7.2). */
export const FREE_PLAN = { topicsPerWeek: 2 } as const;
