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
  /** Only when the server runs in development mode (no SMS provider): the code itself, for the screen to show. */
  devCode: z.string().optional(),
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

// ---------- Roadmap (LP-10) ----------
export const LEVELS = ['not_started', 'learning', 'practised', 'mastered', 'retained'] as const;
export const Level = z.enum(LEVELS);
export type Level = z.infer<typeof Level>;

export const RoadmapNeed = z.object({ id: z.string(), code: z.string().nullable(), name: z.string(), status: Level });
export const RoadmapTopic = z.object({
  id: z.string(),
  code: z.string().nullable(),
  name: z.string(),
  track: z.string(),
  trackCode: z.string(),
  week: z.number(),
  position: z.number(),
  /** Seconds per question at test pace; null for a Foundations drill. */
  targetSeconds: z.number().nullable(),
  fluencyTarget: z.string().nullable(),
  lessonStatus: z.enum(['published', 'in_preparation']),
  /** The learner's level in this topic. A locked topic is always not_started. */
  status: Level,
  locked: z.boolean(),
  /** For a locked topic: what it still needs. For one a trainer opened early: why. Otherwise null. */
  lock: z.object({ needs: z.array(RoadmapNeed), openedEarly: z.object({ reason: z.string() }).nullable() }).nullable(),
  prerequisites: z.array(z.string()),
  opens: z.array(z.string()),
  /** How many practice questions the topic has; 0 means practice is not ready yet. */
  questionCount: z.number(),
});
export type RoadmapTopic = z.infer<typeof RoadmapTopic>;

export const RoadmapView = z.object({
  /** The level the prerequisites must reach before a topic opens. */
  requiredLevel: z.enum(['practised', 'mastered']),
  tracks: z.array(z.object({ code: z.string(), name: z.string(), total: z.number(), practised: z.number() })),
  phases: z.array(z.object({ position: z.number(), name: z.string(), fromWeek: z.number(), toWeek: z.number() })),
  summary: z.object({ total: z.number(), notStarted: z.number(), locked: z.number(), learning: z.number(), practised: z.number(), mastered: z.number(), retained: z.number() }),
  topics: z.array(RoadmapTopic),
});
export type RoadmapView = z.infer<typeof RoadmapView>;

// ---------- Practice (PC-01..05) ----------
export const PACE_STAGES = ['learning', 'steady', 'test', 'exam_ready'] as const;
export const PaceStage = z.enum(PACE_STAGES);
export type PaceStage = z.infer<typeof PaceStage>;
export const OptionKey = z.enum(['A', 'B', 'C', 'D', 'E']);
export type OptionKey = z.infer<typeof OptionKey>;

export const PracticeTopic = z.object({
  id: z.string(), code: z.string().nullable(), name: z.string(), track: z.string(), week: z.number(),
  lessonStatus: z.enum(['published', 'in_preparation']),
  targetSeconds: z.number().nullable(),
  status: Level,
  locked: z.boolean(),
  lock: RoadmapTopic.shape.lock,
  /** What Practised and Mastered need, in words. */
  requirement: z.string(),
  masteredRequirement: z.string(),
  answered: z.number(), recentAccuracyPercent: z.number(), recentWindow: z.number(),
  pace: z.object({
    stage: PaceStage, label: z.string(),
    /** Seconds allowed per question; null on the Learning stage, which has no timer. */
    limitSeconds: z.number().nullable(),
    toNext: z.object({ next: PaceStage.nullable(), answered: z.number(), needed: z.number(), accuracyPercent: z.number(), accuracyNeededPercent: z.number() }),
  }),
  questions: z.object({ total: z.number(), easy: z.number(), medium: z.number(), hard: z.number() }),
});
export type PracticeTopic = z.infer<typeof PracticeTopic>;

const TopicRef = z.object({ id: z.string(), code: z.string().nullable(), name: z.string() });
/** One topic; today's mixed review; the mistakes that are due; the contrast set of a remedial lesson; or the daily warm-up. */
export const SESSION_KINDS = ['topic', 'review', 'mistakes', 'contrast', 'warmup'] as const;
export const SessionKind = z.enum(SESSION_KINDS);
export type SessionKind = z.infer<typeof SessionKind>;

export const PracticeQuestion = z.object({
  id: z.string(), no: z.number(), stem: z.string(), level: z.number(), hint: z.string().nullable(),
  /** Seconds allowed for this question; null means no timer. */
  limitSeconds: z.number().nullable(),
  topicSlug: z.string(),
  /** Named for sessions that span several topics. */
  topic: TopicRef.optional(),
  options: z.array(z.object({ key: OptionKey, text: z.string() })),
});
export type PracticeQuestion = z.infer<typeof PracticeQuestion>;

export const PracticeSession = z.object({
  session: z.object({ id: z.string(), kind: SessionKind, topicSlug: z.string(), pace: PaceStage, targetSeconds: z.number(), limitSeconds: z.number(), total: z.number(), completed: z.boolean() }),
  questions: z.array(PracticeQuestion),
  answers: z.array(z.object({ questionId: z.string(), optionKey: OptionKey, correct: z.boolean(), sure: z.boolean(), seconds: z.number() })),
  /** For a session over several topics: id "mixed" and the session's name. */
  topic: TopicRef,
});
export type PracticeSession = z.infer<typeof PracticeSession>;

/** What the phone needs to mark one question by itself while offline (R-16). `mistakes` is by wrong option. */
export const AnswerKey = z.object({
  correctKey: OptionKey, solution: z.string().nullable(), shortcut: z.string().nullable(),
  mistakes: z.record(z.string(), z.object({ code: z.string(), title: z.string().nullable(), why: z.string().nullable() })),
});
export type AnswerKey = z.infer<typeof AnswerKey>;

/** A session with its answer key, held on the phone. */
export const SessionPack = PracticeSession.extend({ key: z.record(z.string(), AnswerKey) });
export type SessionPack = z.infer<typeof SessionPack>;

/** A remedial lesson opened (the same mistake repeated) or cleared (answered right several times in a row). */
export const RemedialEvent = z.object({ type: z.enum(['opened', 'cleared']), id: z.string(), code: z.string(), title: z.string() });
export type RemedialEvent = z.infer<typeof RemedialEvent>;

export const AnswerFeedback = z.object({
  correct: z.boolean(), correctKey: OptionKey, chosenKey: OptionKey,
  mistake: z.object({ code: z.string(), title: z.string().nullish(), why: z.string().nullish() }).nullable(),
  solution: z.string().nullable(), shortcut: z.string().nullable(),
  answered: z.number(), total: z.number(), overTime: z.boolean(),
  remedials: z.array(RemedialEvent),
});
export type AnswerFeedback = z.infer<typeof AnswerFeedback>;

/** What one topic's progress did after a session. */
export const ProgressChange = z.object({
  before: Level, after: Level, newStatus: Level.nullable(), accuracyPercent: z.number(), window: z.number(), answeredTotal: z.number(), requirement: z.string(),
  topicsOpened: z.array(z.object({ slug: z.string(), name: z.string() })),
  retention: z.object({ passedDay: z.number() }).nullish(),
  paceChange: z.object({ from: PaceStage, to: PaceStage, label: z.string() }).nullish(),
  /** Set when the session was the topic's spaced review. A failed one moves a mastered topic back to Practised. */
  review: z.object({ passed: z.boolean(), nextOn: z.string(), dropped: z.boolean() }).nullish(),
});
export type ProgressChange = z.infer<typeof ProgressChange>;

export const PracticeResult = z.object({
  sessionId: z.string(), kind: SessionKind, topicSlug: z.string(), pace: PaceStage,
  correct: z.number(), total: z.number(), answered: z.number(), minutes: z.number(), medianSeconds: z.number(), limitSeconds: z.number(), targetSeconds: z.number(),
  sureWrong: z.array(z.object({ questionNo: z.number(), mistake: z.string() })),
  /** The topic's progress for a one-topic session; null otherwise (see `topics`). */
  progress: ProgressChange.nullable(),
  topics: z.array(z.object({ slug: z.string(), correct: z.number(), answered: z.number(), progress: ProgressChange, topic: TopicRef })),
  remedials: z.array(RemedialEvent),
  topic: TopicRef,
});
export type PracticeResult = z.infer<typeof PracticeResult>;

// ---------- Review (LP-08/09, PC-06, MC-04) ----------
export const ReviewItem = z.object({ topic: TopicRef, status: Level, dueOn: z.string(), lastPassed: z.boolean().nullable(), reviewsDone: z.number(), hasQuestions: z.boolean() });
export type ReviewItem = z.infer<typeof ReviewItem>;

export const ReviewView = z.object({
  /** Today's date in India (YYYY-MM-DD); due dates are compared with it. */
  today: z.string(),
  due: z.array(ReviewItem),
  upcoming: z.array(ReviewItem),
  /** How many mastered topics are available for mixed practice. */
  mixTopics: z.number(),
  mistakes: z.object({ open: z.number(), due: z.number(), nextDueOn: z.string().nullable() }),
  remedials: z.array(z.object({ id: z.string(), code: z.string(), title: z.string(), topic: TopicRef, streak: z.number(), need: z.number(), openedAt: z.string() })),
});
export type ReviewView = z.infer<typeof ReviewView>;

export const MistakeBook = z.object({
  /** How many spaced passes take a question out of the book. */
  steps: z.number(),
  mistakes: z.array(z.object({
    questionId: z.string(), stem: z.string(), topic: TopicRef, code: z.string().nullable(), mistake: z.string().nullable(),
    timesWrong: z.number(), dueOn: z.string(), due: z.boolean(), step: z.number(), lastWrongAt: z.string(),
  })),
});
export type MistakeBook = z.infer<typeof MistakeBook>;

export const RemedialLesson = z.object({
  id: z.string(), code: z.string(), title: z.string(), description: z.string().nullable(), example: z.string().nullable(), lesson: z.string().nullable(),
  topic: TopicRef, status: z.enum(['open', 'cleared']), streak: z.number(), need: z.number(),
  yourQuestions: z.array(z.object({ stem: z.string(), yourAnswer: z.string().nullish(), rightAnswer: z.string().nullish(), why: z.string().nullable(), solution: z.string().nullable(), shortcut: z.string().nullable() })),
});
export type RemedialLesson = z.infer<typeof RemedialLesson>;

export const LessonChunk = z.object({
  id: z.string(),
  order: z.number(),
  kind: z.enum(['concept', 'example', 'formula', 'check', 'tip']),
  title: z.string(),
  body: z.string(),
  formula: z.string().nullable(),
  /** For worked examples with one step left to the learner, and for quick checks. */
  blank: z.object({ prompt: z.string(), answer: z.string(), after: z.string().nullable(), why: z.string().nullable() }).nullable(),
  /** A picture that explains the idea, always with its description in words (LN-06). */
  /** In light mode the picture is not sent with the lesson: `later` is true, `src` is empty and `kb` says what loading it costs (R-16). */
  diagram: z.object({ src: z.string(), alt: z.string(), later: z.boolean().optional(), kb: z.number().optional() }).nullish(),
  /** Questions to answer from memory after two or three chunks (LN-02). */
  recall: z.array(z.object({ question: z.string(), answer: z.string() })).nullish(),
  /** The topic's formula card: each formula is recalled before it is shown (LN-03). */
  formulas: z.array(z.object({ tex: z.string(), meaning: z.string(), example: z.string() })).nullish(),
  /** A solved example used in three stages: read it, fill one step, solve it alone (LN-04, LN-05). */
  example: z.object({ problem: z.string(), steps: z.array(z.string()), fadeStep: z.number(), fadeAnswer: z.string().nullable(), whyPrompt: z.string().nullable(), shortcut: z.string().nullable() }).nullish(),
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

// ---------- Baseline test (R-06; BT-01, BT-02, BT-04) ----------
export const TestPartPlan = z.object({ stage: z.number(), title: z.string(), questions: z.number(), minutes: z.number() });
export const BaselineStatus = z.object({
  /** not_ready: there are not enough questions yet. between_parts: a part is done and the next waits to be started. */
  state: z.enum(['not_ready', 'not_started', 'in_progress', 'between_parts', 'finished']),
  plan: z.object({ questions: z.number(), minutes: z.number(), parts: z.array(TestPartPlan), sections: z.array(z.object({ key: z.string(), name: z.string(), questions: z.number(), minutes: z.number() })) }),
  serverNow: z.string(), stage: z.number().nullable(), deadlineAt: z.string().nullable(), percent: z.number().nullable(), finishedAt: z.string().nullable(),
});
export type BaselineStatus = z.infer<typeof BaselineStatus>;

export const TestQuestion = z.object({
  id: z.string(), no: z.number(), section: z.string(), sectionName: z.string(), stem: z.string(),
  options: z.array(z.object({ key: OptionKey, text: z.string() })),
  /** A passage or data table the question is about. */
  context: z.object({ title: z.string().optional(), text: z.string().optional(), table: z.object({ head: z.array(z.string()), rows: z.array(z.array(z.string())) }).optional() }).nullable(),
});
export type TestQuestion = z.infer<typeof TestQuestion>;

export const TestAnswer = z.object({ questionId: z.string(), optionKey: OptionKey.nullable(), flagged: z.boolean(), seconds: z.number() });
export type TestAnswer = z.infer<typeof TestAnswer>;
/** One saved change. `at` is when it was made by the server's clock (milliseconds): the latest wins. */
export type TestChange = TestAnswer & { at: number };

export const TestView = z.object({
  id: z.string(), status: z.enum(['in_progress', 'between_parts', 'finished']), serverNow: z.string(), parts: z.number(), otherDevice: z.boolean(),
  part: z.object({ stage: z.number(), title: z.string(), startedAt: z.string(), deadlineAt: z.string(), secondsAllowed: z.number(), questions: z.array(TestQuestion), answers: z.array(TestAnswer) }).nullable(),
  next: TestPartPlan.nullable(),
  closed: z.object({ stage: z.number(), byTime: z.boolean() }).nullable(),
  // Tests made by staff (R-18) also say which test it is, its mark rule and when its window closes.
  testId: z.string().optional(), title: z.string().optional(), negative: z.number().optional(), closesAt: z.string().nullable().optional(),
  /** Set when the window leaves less than the part's own time (wireframe L15-S3). */
  shortened: z.object({ seconds: z.number(), fullSeconds: z.number() }).nullable().optional(),
});
export type TestView = z.infer<typeof TestView>;

export const TEST_TYPES = ['topic', 'check', 'full_mock', 'company_mock', 'final'] as const;
export const TestType = z.enum(TEST_TYPES);
export type TestType = z.infer<typeof TestType>;

export const TestList = z.object({
  serverNow: z.string(),
  /** False when the student's batch could not be checked, so some tests may be missing. */
  complete: z.boolean(),
  tests: z.array(z.object({
    id: z.string(), type: TestType, title: z.string(), state: z.enum(['open', 'upcoming', 'missed', 'in_progress', 'finished']), questions: z.number(), minutes: z.number(),
    topicSlug: z.string().nullable(), opensAt: z.string().nullable(), closesAt: z.string().nullable(), percent: z.number().nullable(), finishedAt: z.string().nullable(),
    attemptsUsed: z.number(), attemptsAllowed: z.number(), canRetry: z.boolean(),
  })),
  baseline: z.object({ percent: z.number(), finishedAt: z.string() }).nullable(),
});
export type TestList = z.infer<typeof TestList>;

export const TestIntro = z.object({
  id: z.string(), type: TestType, title: z.string(), state: z.enum(['open', 'upcoming', 'missed', 'in_progress', 'finished']), timing: z.enum(['total', 'sections']),
  minutes: z.number(), negative: z.number(), questions: z.number(), sections: z.array(z.object({ name: z.string(), questions: z.number(), minutes: z.number().nullable() })),
  opensAt: z.string().nullable(), closesAt: z.string().nullable(), serverNow: z.string(), secondsIfStartedNow: z.number().nullable(), needsBaseline: z.boolean(),
  attemptsUsed: z.number(), attemptsAllowed: z.number(), canRetry: z.boolean(),
});
export type TestIntro = z.infer<typeof TestIntro>;

/** Accuracy is of the questions answered; speed compares the typical time with the target. */
const Speed = { accuracyPercent: z.number().nullable(), medianSeconds: z.number().nullable(), targetSeconds: z.number().nullable(), slow: z.boolean() };

/** Whether the worked solutions can be read yet (AS-06: after the window closes for everyone). */
export const SolutionsState = z.object({ open: z.boolean(), opensAt: z.string().nullable(), reason: z.enum(['open', 'topic_test', 'no_closing_time', 'still_writing', 'window']) });
export type SolutionsState = z.infer<typeof SolutionsState>;

export const ExamResult = z.object({
  testId: z.string(), title: z.string(), type: TestType, finishedAt: z.string(), closesAt: z.string().nullable(), negative: z.number(), minutes: z.number(), timedOut: z.array(z.string()),
  score: z.object({ marks: z.number(), outOf: z.number(), correct: z.number(), wrong: z.number(), unanswered: z.number(), percent: z.number() }),
  ...Speed, withinTarget: z.number(),
  sections: z.array(z.object({ name: z.string(), total: z.number(), correct: z.number(), wrong: z.number(), unanswered: z.number(), seconds: z.number(), marks: z.number(), ...Speed })),
  /** Weakest first. */
  topics: z.array(z.object({ topic: TopicRef, total: z.number(), answered: z.number(), correct: z.number(), withinTarget: z.number(), ...Speed })),
  workOn: z.array(z.object({ topic: TopicRef, why: z.enum(['accuracy', 'speed']) })),
  solutions: SolutionsState,
  /** Leaving the test screen or full screen during this attempt (AS-08). */
  focus: z.object({ leaves: z.number(), awaySeconds: z.number(), fullscreenExits: z.number() }),
  /** Which attempt this is; the finished ones; and whether another can be made or is running (AS-03). */
  attempt: z.number(), attempts: z.array(z.object({ no: z.number(), percent: z.number(), finishedAt: z.string() })), attemptsAllowed: z.number(), canRetry: z.boolean(), running: z.boolean(),
});
export type ExamResult = z.infer<typeof ExamResult>;

export const ExamSolutions = z.object({
  testId: z.string(), title: z.string(), attempt: z.number(),
  sections: z.array(z.object({
    name: z.string(),
    questions: z.array(TestQuestion.pick({ id: true, no: true, stem: true, options: true, context: true }).extend({
      topic: TopicRef, correctKey: OptionKey, yourKey: OptionKey.nullable(), correct: z.boolean(), seconds: z.number(), targetSeconds: z.number(), solution: z.string().nullable(),
    })),
  })),
});
export type ExamSolutions = z.infer<typeof ExamSolutions>;

export const TestSaveReply = z.object({ serverNow: z.string(), saved: z.array(z.string()), rejected: z.array(z.object({ questionId: z.string(), reason: z.string() })), partClosed: z.boolean() });
export type TestSaveReply = z.infer<typeof TestSaveReply>;

export const BaselineResult = z.object({
  score: z.object({ correct: z.number(), total: z.number(), answered: z.number(), percent: z.number() }),
  minutes: z.number(), allowedMinutes: z.number(), timedOutParts: z.array(z.number()), finishedAt: z.string(),
  sections: z.array(z.object({
    key: z.string(), name: z.string(), total: z.number(), answered: z.number(), correct: z.number(), percent: z.number(),
    withinTarget: z.number(), withinTargetPercent: z.number(), medianSeconds: z.number().nullable(), targetSeconds: z.number().nullable(), slow: z.boolean(),
  })),
});
export type BaselineResult = z.infer<typeof BaselineResult>;

// ---------- Placement and study plan (R-07; BT-03, LP-04/05, FD-04) ----------
export const PLACEMENT_MODES = ['test_out', 'quick_review', 'full'] as const;
export const PlacementMode = z.enum(PLACEMENT_MODES);
export type PlacementMode = z.infer<typeof PlacementMode>;

const PlanTopicRef = z.object({ id: z.string(), code: z.string().nullable(), name: z.string() });

export const Placement = z.object({
  /** True once the plan has been built; the decisions are then fixed. */
  built: z.boolean(),
  skipFoundations: z.boolean(),
  foundations: z.object({ eligible: z.boolean(), withinPercent: z.number() }),
  counts: z.object({ test_out: z.number(), quick_review: z.number(), full: z.number() }),
  areas: z.array(z.object({
    key: z.string(), name: z.string(), total: z.number(), answered: z.number(), percent: z.number(), withinPercent: z.number(), slow: z.boolean(),
    mode: PlacementMode, counts: z.object({ test_out: z.number(), quick_review: z.number(), full: z.number() }),
  })),
  clusters: z.array(z.object({
    key: z.string(), section: z.string(), name: z.string(), asked: z.number(), correct: z.number(), within: z.number(),
    mode: PlacementMode, reason: z.enum(['strong', 'slow', 'unsteady', 'few_questions', 'weak', 'not_asked']), topics: z.array(PlanTopicRef),
  })),
});
export type Placement = z.infer<typeof Placement>;

export const PlanTopic = PlanTopicRef.extend({ status: Level, locked: z.boolean() });
export type PlanTopic = z.infer<typeof PlanTopic>;

export const StudyPlan = z.discriminatedUnion('built', [
  z.object({ built: z.literal(false) }),
  z.object({
    built: z.literal(true), builtAt: z.string(), startDate: z.string(), today: z.string(), currentWeek: z.number(), totalWeeks: z.number(), hoursPerWeek: z.number(),
    /** The heaviest week needs more than the batch's hours allow; hoursNeeded says how many it would take. */
    tooTight: z.boolean(), hoursNeeded: z.number().nullable(), batchName: z.string().nullable(),
    weeks: z.array(z.object({ week: z.number(), minutes: z.number(), topics: z.array(PlanTopic.extend({ mode: PlacementMode })) })),
    testedOut: z.array(PlanTopic.extend({ testedOut: z.boolean() })),
    summary: z.object({ topics: z.number(), mastered: z.number(), planned: z.number(), behind: z.number() }),
  }),
]);
export type StudyPlan = z.infer<typeof StudyPlan>;

// ---------- The daily plan (R-08; LP-06, FD-02) ----------
const DayItemBase = { minutes: z.number(), done: z.boolean() };
export const DayItem = z.discriminatedUnion('id', [
  z.object({ id: z.literal('warmup'), ...DayItemBase }),
  z.object({ id: z.literal('learn'), ...DayItemBase, fromPart: z.number(), toPart: z.number(), parts: z.number() }),
  z.object({ id: z.literal('practise'), ...DayItemBase, questions: z.number() }),
  z.object({ id: z.literal('review'), ...DayItemBase, topics: z.number() }),
  z.object({ id: z.literal('mistakes'), ...DayItemBase, due: z.number() }),
]);
export type DayItem = z.infer<typeof DayItem>;

export const DailyPlan = z.object({
  date: z.string(),
  minutes: z.object({ daily: z.number(), warmup: z.number(), review: z.number(), newLearning: z.number() }),
  /** Today's new topic; null when no topic has anything ready to learn. */
  topic: z.object({ id: z.string(), code: z.string().nullable(), name: z.string(), status: Level, pace: z.string(), timed: z.boolean() }).nullable(),
  week: z.number().nullable(), totalWeeks: z.number().nullable(),
  /** The foundation skills today's warm-up leans towards. */
  warmup: z.object({ focus: z.array(z.object({ id: z.string(), code: z.string().nullable(), name: z.string() })) }),
  items: z.array(DayItem), done: z.number(), total: z.number(),
  /** Days in a row with the warm-up and one more item. */
  streak: z.number(),
  remedial: z.object({ id: z.string(), title: z.string() }).nullable(),
});
export type DailyPlan = z.infer<typeof DailyPlan>;

// ---------- Speed drills (R-14; SP-05/06) ----------
export const DRILL_KINDS = ['sprint', 'calculation', 'shortcut', 'recognition'] as const;
export const DrillKind = z.enum(DRILL_KINDS);
export type DrillKind = z.infer<typeof DrillKind>;
const DrillBest = z.object({ correct: z.number(), seconds: z.number() }).nullable();
export const DrillChoice = z.object({ kind: DrillKind, skill: z.string(), name: z.string(), topicSlug: z.string().nullable(), best: DrillBest });
export type DrillChoice = z.infer<typeof DrillChoice>;
export const DrillCatalogue = z.object({
  sprintSeconds: z.number(), recognitionSeconds: z.number(),
  sprints: z.array(DrillChoice), calculation: DrillChoice.extend({ questions: z.number() }),
  shortcuts: z.array(DrillChoice.extend({ questions: z.number() })), recognition: DrillChoice.extend({ questions: z.number() }),
});
export type DrillCatalogue = z.infer<typeof DrillCatalogue>;

/** One question of a run. Number drills have prompt and answer; recognition has the question, four topics and four first steps. */
export const DrillItem = z.object({
  n: z.number(),
  prompt: z.string().optional(), answer: z.number().optional(), method: z.string().optional(),
  question: z.string().optional(), topic: z.string().optional(), step: z.string().optional(),
  topics: z.array(z.object({ id: z.string(), name: z.string() })).optional(), steps: z.array(z.string()).optional(),
});
export type DrillItem = z.infer<typeof DrillItem>;
export const DrillResult = z.object({
  answered: z.number(), correct: z.number(), total: z.number().nullable(), seconds: z.number(), medianSeconds: z.number().nullable(),
  wrong: z.array(z.object({ n: z.number(), prompt: z.string(), answer: z.number().nullable() })),
  newBest: z.boolean(), previousBest: DrillBest,
});
export type DrillResult = z.infer<typeof DrillResult>;
export const DrillRun = z.object({
  id: z.string(), kind: DrillKind, skill: z.string(), title: z.string(), seconds: z.number().nullable(), recognitionSeconds: z.number().nullable(),
  best: DrillBest, startedAt: z.string(), finished: z.boolean(), result: DrillResult.nullable(), items: z.array(DrillItem),
});
export type DrillRun = z.infer<typeof DrillRun>;
export type DrillAnswer = { n: number; value?: number | null; topic?: string; step?: string; ms: number };

export const SpeedReport = z.object({
  recent: z.number(), minAnswers: z.number(),
  topics: z.array(z.object({
    topic: z.object({ id: z.string(), code: z.string().nullable(), name: z.string() }),
    answers: z.number(), accuracyPercent: z.number(), medianSeconds: z.number(), targetSeconds: z.number().nullable(), ratio: z.number().nullable(),
    flag: z.enum(['accurate_slow', 'fast_careless']).nullable(), enough: z.boolean(),
  })),
});
export type SpeedReport = z.infer<typeof SpeedReport>;

// ---------- Progress page (R-15; RP-01) ----------
export const AreaSpeed = z.object({ state: z.enum(['slow', 'careless', 'on_target', 'too_early', 'not_started']), ratio: z.number().optional(), accuracyPercent: z.number().optional() });
export type AreaSpeed = z.infer<typeof AreaSpeed>;
export const Dashboard = z.object({
  today: z.string(), planBuilt: z.boolean(), week: z.number().nullable(), totalWeeks: z.number().nullable(),
  /** Days of answers needed before speed and activity say anything. */
  trendDays: z.number(),
  activity: z.object({ days: z.number(), active: z.number(), of: z.number(), quietWeek: z.boolean(), early: z.boolean() }),
  areas: z.array(z.object({ key: z.string(), name: z.string(), total: z.number(), mastered: z.number(), practised: z.number(), learning: z.number(), percent: z.number(), speed: AreaSpeed })),
  speed: SpeedReport.shape.topics,
  planCompletion: z.object({ percent: z.number(), done: z.number(), due: z.number() }).nullable(),
  /** testId null: the baseline. */
  tests: z.object({ available: z.boolean(), scores: z.array(z.object({ testId: z.string().nullable(), name: z.string(), percent: z.number(), takenAt: z.string() })) }),
  /** The final test against the baseline (spec 20); null until both are finished. */
  learningGain: z.object({ baseline: z.number(), final: z.number(), change: z.number(), share: z.number().nullable() }).nullable(),
  mistakes: z.object({
    days: z.number(), common: z.array(z.object({ title: z.string(), times: z.number(), topic: z.object({ id: z.string(), code: z.string().nullable(), name: z.string() }) })),
    sureWrong: z.number(), sure: z.number(), book: z.number().nullable(), lessons: z.number().nullable(),
  }),
});
export type Dashboard = z.infer<typeof Dashboard>;

// ---------- Reporting a problem (RA-04; wireframe L7-S4) ----------
export const REPORT_REASONS = [
  { value: 'wrong_answer', label: 'The answer marked correct is wrong' },
  { value: 'unclear', label: 'The question is unclear' },
  { value: 'missing_figure', label: 'A figure or table is missing' },
  { value: 'other', label: 'Something else' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['value'];

