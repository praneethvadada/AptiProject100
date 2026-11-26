// The settings this service needs for one student (content-service, A-11), with the specification's values as the fallback.
const { callInternal } = require('./common');

const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';
const DEFAULTS = { gaps: [1, 3, 7, 14, 30], repeatCount: 3, windowDays: 14, clearStreak: 3, reviewSize: 5 };
const cache = new Map();

async function settingsFor(userId) {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < 60_000) return hit.value;
  let value = DEFAULTS;
  try {
    const s = (await callInternal(CONTENT_URL, `/internal/v1/settings?userId=${encodeURIComponent(userId)}`)).settings;
    value = {
      gaps: s.review?.gapsDays ?? DEFAULTS.gaps,
      repeatCount: s.mistakes?.repeatCount ?? DEFAULTS.repeatCount,
      windowDays: s.mistakes?.windowDays ?? DEFAULTS.windowDays,
      clearStreak: s.mistakes?.clearStreak ?? DEFAULTS.clearStreak,
      reviewSize: s.mastery?.retained?.minQuestions ?? DEFAULTS.reviewSize,
    };
    cache.set(userId, { at: Date.now(), value });
    if (cache.size > 5000) cache.delete(cache.keys().next().value);
  } catch (e) { console.warn(`[quizpractice] settings unavailable, using the defaults: ${e.message}`); }
  return value;
}

module.exports = { settingsFor, DEFAULTS };
