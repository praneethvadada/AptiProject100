// What the content studio needs from other services: the roadmap's topics, publishing to practice, and people's names.
const { ApiError, callInternal } = require('./common');

const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';
const QUIZ_URL = process.env.QUIZ_URL || 'http://localhost:4004';
const ASSESSMENT_URL = process.env.ASSESSMENT_URL || 'http://localhost:4005';
const AUTH_URL = process.env.AUTH_URL || 'http://localhost:4001';

async function topics() {
  try { return (await callInternal(CONTENT_URL, '/internal/topics')).topics; }
  catch { throw new ApiError(503, 'ROADMAP_UNAVAILABLE', 'The roadmap cannot be reached just now. Please try again.'); }
}
async function topicExists(slug) { return (await topics()).some((t) => t.slug === slug); }
// "Q9", "percentages" or the topic's name -> the topic id.
function topicResolver(list) {
  const key = (s) => String(s).trim().toLowerCase().replace(/\s+/g, ' ');
  const map = new Map();
  for (const t of list) for (const k of [t.slug, t.code, t.name]) if (k) map.set(key(k), t.slug);
  return (text) => map.get(key(text)) ?? null;
}

// Publishing must succeed before an approval is kept, so failures come back as a clear 503.
async function publish(path, method, body, base = QUIZ_URL, what = 'Practice') {
  try { await callInternal(base, path, { method, body, timeoutMs: 8000 }); }
  catch (e) {
    console.error('[studio] publishing failed:', e.message);
    throw new ApiError(503, 'PUBLISH_FAILED', `${what} cannot be reached, so nothing was changed. Please try again in a moment.`);
  }
}
// Practice keeps every question (assessment ones switched off). The tests service gets assessment-pool questions, and is also
// told about a question that has just left that pool (`wasAssessment`) so that it stops using it.
async function publishQuestion(id, payload, { pool, wasAssessment = false } = {}) {
  await publish(`/internal/questions/${id}`, 'PUT', payload);
  if (pool === 'assessment' || wasAssessment) await publish(`/internal/questions/${id}`, 'PUT', { ...payload, active: pool === 'assessment' }, ASSESSMENT_URL, 'Tests');
}
async function unpublishQuestion(id, { wasAssessment = false } = {}) {
  await publish(`/internal/questions/${id}`, 'DELETE');
  if (wasAssessment) await publish(`/internal/questions/${id}`, 'DELETE', undefined, ASSESSMENT_URL, 'Tests');
}
// A question that did not come from the studio (a sample) is switched off or on directly.
const setQuestionActive = (questionId, active) => publish(`/internal/question-state/${questionId}`, 'PUT', { active });
// A mistake carries its remedial lesson, shown to a student who keeps making it (MC-04).
const publishMistake = ({ code, title, description, example, remedialLesson }) =>
  publish(`/internal/mistake-codes/${encodeURIComponent(code)}`, 'PUT', { title, description, example, remedialLesson });

// Brings practice up to date with the approved mistake library (including the lessons of mistakes approved before practice
// kept them). Safe to repeat. Runs at start, without holding up the service; practice may still be starting, so it retries.
async function syncMistakes(pool, attempts = 10) {
  const { rows } = await pool.query("SELECT published_data AS data FROM content_items WHERE type = 'misconception' AND published_data IS NOT NULL");
  for (let i = 1; i <= attempts; i++) {
    try { for (const r of rows) await publishMistake(r.data); return rows.length; }
    catch (e) {
      if (i === attempts) throw e;
      await new Promise((done) => setTimeout(done, 3000));
    }
  }
}

// Lesson items go to content-service.
async function publishToContent(path, method, body) {
  try { await callInternal(CONTENT_URL, path, { method, body, timeoutMs: 8000 }); }
  catch (e) {
    console.error('[studio] publishing a lesson failed:', e.message);
    throw new ApiError(503, 'PUBLISH_FAILED', 'Lessons cannot be reached, so nothing was changed. Please try again in a moment.');
  }
}
const publishLesson = (id, payload) => publishToContent(`/internal/lesson-items/${id}`, 'PUT', payload);
const unpublishLesson = (id) => publishToContent(`/internal/lesson-items/${id}`, 'DELETE');

const names = new Map();
async function nameOf(userId) {
  if (!userId) return null;
  if (userId === 'system') return 'System';
  if (names.has(userId)) return names.get(userId);
  try {
    const p = await callInternal(AUTH_URL, `/internal/v1/people/${encodeURIComponent(userId)}`);
    names.set(userId, p.displayName ?? null);
    if (names.size > 2000) names.delete(names.keys().next().value);
  } catch { return null; }
  return names.get(userId);
}
async function namesOf(ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  return new Map(await Promise.all(unique.map(async (id) => [id, await nameOf(id)])));
}

module.exports = { topics, topicExists, topicResolver, publishQuestion, unpublishQuestion, setQuestionActive, publishMistake, syncMistakes, publishLesson, unpublishLesson, namesOf };
