// Seconds a question for each topic, for one student (their settings, else the roadmap's). Foundation drills have none.
// Without content nothing is known, and the section's average time is used instead (engine.sectionTarget).
const { callInternal } = require('./common');
const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';

async function targetsFor(userId) {
  try {
    const [settings, topics] = await Promise.all([callInternal(CONTENT_URL, `/internal/v1/settings?userId=${userId}`), callInternal(CONTENT_URL, '/internal/topics')]);
    const own = settings.targets ?? {};
    return Object.fromEntries(topics.topics.map((t) => [t.slug, own[t.slug] ?? (t.drill ? null : t.targetSeconds)]));
  } catch (e) { console.warn(`[assessment] targets unavailable, using section averages: ${e.message}`); return {}; }
}

module.exports = { targetsFor };
