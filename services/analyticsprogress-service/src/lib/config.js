// R-02: config client. The engine never hard-codes a threshold: it asks content-service for the roadmap,
// the settings and the company patterns, caches the answers, and falls back to the values below when the
// provider is down or has not shipped that endpoint yet. Providers: A-09 (roadmap), A-11 (settings), A-12 (patterns).
const { z } = require('zod');
const { callInternal } = require('./common');

const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';
const TTL_MS = 60_000;          // a good answer is reused for a minute
const RETRY_MS = 15_000;        // after a failure, use the fallback for 15 s before asking again

// Pace stages, in order. The multiplier is applied to a topic's target seconds per question.
const STAGES = [
  { key: 'learning', label: 'Learning' },
  { key: 'steady', label: 'Steady' },
  { key: 'test', label: 'Test pace' },
  { key: 'exam_ready', label: 'Exam ready' },
];
const stageIndex = (key) => Math.max(0, STAGES.findIndex((s) => s.key === key));

// Spec values (Tasks.md R-03 / R-04). Items marked "assumed" are not in the spec and need a decision (D8 / S-06).
const DEFAULT_SETTINGS = {
  mastery: {
    practised: { minAnswers: 15, accuracy: 0.7, window: 20 },
    // Mastered: accuracy at test pace or faster, in two sessions on different days, with at least five medium/hard answers.
    mastered: { accuracy: 0.8, minSessions: 2, minDistinctDays: 2, minHardMedium: 5, minPace: 'test',
      minQuestionsPerSession: 5 /* assumed: a one-question session must not count */ },
    // Retained: pass a review on day 7 and on day 21 after mastering.
    retained: { reviewDays: [7, 21], accuracy: 0.8 /* assumed */, minQuestions: 5 /* assumed */ },
  },
  review: { gapsDays: [1, 3, 7, 14, 30] },       // spaced review gaps after mastery (spec 7.7)
  unlock: { requiredLevel: 'practised' },         // a topic opens when its prerequisites reach this level (spec 7.2; Mastered for strict programmes)
  // Placement from the baseline (spec 8.2 gives no figures: all assumed) and the plan's time per topic (assumed).
  placement: { testOut: { accuracy: 0.8, minQuestions: 2 }, quickReview: { accuracy: 0.5 }, foundationsSkip: { accuracy: 0.8 } },
  plan: { minutesPerTopic: 15, minutesQuickReview: 6, newLearningShare: 0.5 },
  // Speed report flags (spec 9.4 gives no figures: all assumed).
  speed: { minAnswers: 8, accurateAt: 0.8, slowAbove: 1.0, carelessBelow: 0.6, fastBelow: 0.8 },
  pace: {
    multipliers: { learning: 2.0 /* assumed: the spec gives no figure for Learning */, steady: 1.5, test: 1.0, exam_ready: 0.8 },
    advance: { accuracy: 0.8, window: 20 },       // move up at 80% or better over 20 questions at the current stage
  },
};

// Sample company patterns used until A-12 lands (seconds per question are placeholders).
const DEFAULT_COMPANY_PATTERNS = [
  { company: 'TCS', sections: [{ name: 'Numerical ability', questions: 26, secondsPerQuestion: 60 }] },
  { company: 'Infosys', sections: [{ name: 'Quantitative', questions: 15, secondsPerQuestion: 80 }] },
];

const int = z.number().int().positive();
const ratio = z.number().min(0).max(1);
const SettingsPatch = z.object({
  review: z.object({ gapsDays: z.array(z.number().int().positive()).min(1).max(8) }).partial(),
  unlock: z.object({ requiredLevel: z.enum(['practised', 'mastered']) }).partial(),
  placement: z.object({ testOut: z.object({ accuracy: ratio, minQuestions: int }).partial(), quickReview: z.object({ accuracy: ratio }).partial(), foundationsSkip: z.object({ accuracy: ratio }).partial() }).partial(),
  speed: z.object({ minAnswers: int, accurateAt: ratio, slowAbove: z.number().positive(), carelessBelow: ratio, fastBelow: z.number().positive() }).partial(),
  plan: z.object({ minutesPerTopic: int, minutesQuickReview: int, newLearningShare: ratio }).partial(),
  mastery: z.object({
    practised: z.object({ minAnswers: int, accuracy: ratio, window: int }).partial(),
    mastered: z.object({ accuracy: ratio, minSessions: int, minDistinctDays: int, minHardMedium: z.number().int().min(0), minPace: z.enum(['learning', 'steady', 'test', 'exam_ready']), minQuestionsPerSession: int }).partial(),
    retained: z.object({ reviewDays: z.array(int).min(1).max(6), accuracy: ratio, minQuestions: int }).partial(),
  }).partial(),
  pace: z.object({
    multipliers: z.object({ learning: z.number().positive(), steady: z.number().positive(), test: z.number().positive(), exam_ready: z.number().positive() }).partial(),
    advance: z.object({ accuracy: ratio, window: int }).partial(),
  }).partial(),
}).partial();

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function merge(base, over) {
  if (!isObj(over)) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = isObj(v) && isObj(base[k]) ? merge(base[k], v) : v;
  return out;
}

// key -> { at, ttl, value }. Entries are kept after they expire so a failed refresh can still serve the last good value.
const cache = new Map();
async function cached(key, fetcher, fallback) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.value;
  try {
    const value = await fetcher();
    cache.set(key, { at: Date.now(), ttl: TTL_MS, value });
    return value;
  } catch (e) {
    if (!(e.status === 404 || e.status === 503 || e.status === 502)) console.warn(`[config] ${key}: ${e.message}`);
    if (!hit && fallback === undefined) throw e;       // no last good copy and no safe default: let the caller fail
    const value = hit ? hit.value : fallback;
    cache.set(key, { at: Date.now(), ttl: RETRY_MS, value });
    if (cache.size > 2000) cache.delete(cache.keys().next().value);
    return value;
  }
}

// Effective settings for a student (A-11: app -> company -> batch -> student, most specific wins, resolved by the provider).
function getSettings(userId) {
  return cached(`settings:${userId || 'app'}`, async () => {
    const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const body = await callInternal(CONTENT_URL, `/internal/v1/settings${q}`);
    const patch = SettingsPatch.safeParse(body.settings ?? body);
    if (!patch.success) throw new Error(`settings from content-service are invalid: ${patch.error.issues[0].path.join('.')} ${patch.error.issues[0].message}`);
    return merge(DEFAULT_SETTINGS, patch.data);
  }, DEFAULT_SETTINGS);
}

// Roadmap: topics with prerequisites, week and target seconds. Serves the last good copy if content-service is down;
// with no copy at all it fails (an empty roadmap would show learners a wrong, empty map).
function getRoadmap() {
  return cached('roadmap', async () => (await callInternal(CONTENT_URL, '/internal/topics')).topics);
}

function getCompanyPatterns() {
  return cached('company-patterns', async () => (await callInternal(CONTENT_URL, '/internal/v1/company-patterns')).patterns, DEFAULT_COMPANY_PATTERNS);
}

const clearCache = () => cache.clear();

module.exports = { STAGES, stageIndex, DEFAULT_SETTINGS, DEFAULT_COMPANY_PATTERNS, SettingsPatch, merge, getSettings, getRoadmap, getCompanyPatterns, clearCache };
