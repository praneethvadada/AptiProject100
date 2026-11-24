import { z } from 'zod';

// ---------- Sign-in ----------
export const OtpRequest = z.object({
  channel: z.enum(['sms', 'whatsapp', 'email']),
  destination: z.string().min(3).max(120),
  deviceId: z.string().max(64).optional(),
});
export type OtpRequest = z.infer<typeof OtpRequest>;

export const OtpResponse = z.object({
  challengeId: z.string(),
  masked: z.string(),
  expiresInSeconds: z.number(),
  resendAfterSeconds: z.number(),
});
export type OtpResponse = z.infer<typeof OtpResponse>;

export const VerifyRequest = z.object({
  challengeId: z.string().min(10),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
  deviceLabel: z.string().max(80).optional(),
});
export type VerifyRequest = z.infer<typeof VerifyRequest>;

export const GoogleRequest = z.object({ idToken: z.string().min(20) });

// ---------- People ----------
export const LEARNER_CATEGORIES = ['school', 'college', 'graduate', 'competitive'] as const;
export type LearnerCategory = (typeof LEARNER_CATEGORIES)[number];
export const CATEGORY_LABEL: Record<LearnerCategory, string> = {
  school: 'School',
  college: 'College',
  graduate: 'Graduate or job seeker',
  competitive: 'Competitive exams',
};

export const Grant = z.object({
  id: z.string(),
  sourceType: z.enum(['free', 'subscription', 'seat', 'sponsorship']),
  orgName: z.string().nullable(),
  cohortName: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string().nullable(),
  graceDays: z.number(),
  state: z.enum(['active', 'ending', 'grace', 'ended']),
  daysLeft: z.number().nullable(),
});
export type Grant = z.infer<typeof Grant>;

export const Me = z.object({
  id: z.string(),
  displayName: z.string().nullable(),
  firstName: z.string().nullable(),
  mobileMasked: z.string().nullable(),
  emailMasked: z.string().nullable(),
  ageBand: z.enum(['under18', 'adult']).nullable(),
  consentState: z.enum(['not_needed', 'pending', 'given', 'withdrawn']),
  onboarded: z.boolean(),
  roles: z.array(z.object({ role: z.string(), orgId: z.string(), orgName: z.string() })),
  profile: z
    .object({
      category: z.enum(LEARNER_CATEGORIES),
      goalId: z.string(),
      goalName: z.string(),
      hoursPerWeek: z.number(),
      targetDate: z.string().nullable(),
    })
    .nullable(),
  institution: z.object({ name: z.string(), cohortName: z.string() }).nullable(),
});
export type Me = z.infer<typeof Me>;

// ---------- Joining ----------
export const JoinCodePreview = z.object({
  code: z.string(),
  institutionName: z.string(),
  cohortName: z.string(),
  programmeName: z.string().nullable(),
  placeEndsAt: z.string().nullable(),
  needsRegistrationNumber: z.boolean(),
  goal: z.object({ id: z.string(), name: z.string(), weeks: z.number(), hoursPerWeek: z.number() }).nullable(),
});
export type JoinCodePreview = z.infer<typeof JoinCodePreview>;

export const OnboardingRequest = z.object({
  name: z.string().trim().min(2, 'Enter your name as you want it shown.').max(80),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter your date of birth.'),
  category: z.enum(LEARNER_CATEGORIES),
  goalId: z.string().min(1, 'Choose a goal.').optional(),
  institutionText: z.string().trim().max(120).optional(),
  classOrYear: z.string().trim().max(40).optional(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hoursPerWeek: z.number().int().min(1).max(40).optional(),
  joinCode: z.string().max(20).optional(),
  registrationNumber: z.string().max(40).optional(),
});
export type OnboardingRequest = z.infer<typeof OnboardingRequest>;

export const OnboardingResponse = z.object({
  next: z.enum(['home', 'guardian']),
  joined: z.object({ institutionName: z.string(), cohortName: z.string() }).nullable(),
});
export type OnboardingResponse = z.infer<typeof OnboardingResponse>;

export const AddJoinCodeRequest = z.object({ code: z.string().min(4).max(20), registrationNumber: z.string().max(40).optional() });

// ---------- Access ----------
export const AccessSummary = z.object({
  plan: z.enum(['free', 'full']),
  topicsPerWeek: z.number().nullable(),
  topicsStartedThisWeek: z.number(),
  weekResetsOn: z.string(),
  grants: z.array(Grant),
  /** The grant the "Your access" page talks about: the institution place that is ending, in grace, or recently ended. */
  attention: Grant.nullable(),
});
export type AccessSummary = z.infer<typeof AccessSummary>;

// ---------- Content ----------
export const TopicCard = z.object({
  id: z.string(),
  name: z.string(),
  track: z.string(),
  week: z.number(),
  lessonStatus: z.enum(['published', 'in_preparation']),
  startedByMe: z.boolean(),
  chunksRead: z.number(),
  chunksTotal: z.number(),
});
export type TopicCard = z.infer<typeof TopicCard>;

export const LessonChunk = z.object({
  id: z.string(),
  order: z.number(),
  kind: z.enum(['concept', 'example', 'formula', 'check', 'tip']),
  title: z.string(),
  body: z.string(),
  formula: z.string().nullable(),
  /** For worked examples with one step left to the learner, and for quick checks. */
  blank: z.object({ prompt: z.string(), answer: z.string(), after: z.string().nullable(), why: z.string().nullable() }).nullable(),
});
export type LessonChunk = z.infer<typeof LessonChunk>;

export const Lesson = z.object({
  topicId: z.string(),
  topicName: z.string(),
  track: z.string(),
  week: z.number(),
  status: z.enum(['published', 'in_preparation']),
  version: z.number(),
  expectedNote: z.string().nullable(),
  outline: z.array(z.string()),
  chunks: z.array(LessonChunk),
  progress: z.object({ lastChunkOrder: z.number(), completed: z.boolean() }),
  notifyRequested: z.boolean(),
  bookmarks: z.array(z.object({ partOrder: z.number(), note: z.string().nullable() })),
});
export type Lesson = z.infer<typeof Lesson>;

export const BookmarkRequest = z.object({ note: z.string().trim().max(500, 'Keep the note under 500 characters.').optional() });
export const BookmarkItem = z.object({ topicId: z.string(), topicName: z.string(), partOrder: z.number(), partTitle: z.string(), note: z.string().nullable(), updatedAt: z.string() });
export type BookmarkItem = z.infer<typeof BookmarkItem>;

export const LessonProgressRequest = z.object({ chunkOrder: z.number().int().min(0), completed: z.boolean().optional() });

// ---------- Public site ----------
export const EnquiryRequest = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(80),
  organisation: z.string().trim().min(3, 'Write the full name of your organisation.').max(160),
  mobile: z.string().trim().min(10, 'Enter a 10-digit mobile number.').max(16),
  learners: z.number().int().min(1).max(1_000_000).optional(),
  message: z.string().trim().max(1000).optional(),
  website: z.string().max(0).optional(), // honeypot: real people leave it empty
});
export type EnquiryRequest = z.infer<typeof EnquiryRequest>;
