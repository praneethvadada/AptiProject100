// R-14: the student's speed report (SP-06), from the practice they have done.
const express = require('express');
const { asyncHandler, requireUser, callInternal } = require('./lib/common');
const P = require('./lib/progress');
const S = require('./lib/speed');
const { getSettings } = require('./lib/config');

const CONTENT_URL = process.env.CONTENT_URL || 'http://localhost:4002';
const RECENT = 30; // answers per topic the report looks at

module.exports = (pool) => {
  const router = express.Router();
  // A student's speed topic by topic, flagged ones first. The progress page uses it too.
  async function speedFor(uid) {
    const [topics, cfg, own] = await Promise.all([P.getTopics(), getSettings(uid),
      // The student's own targets (company, batch or student settings) come before the roadmap's.
      callInternal(CONTENT_URL, `/internal/v1/settings?userId=${uid}`).then((r) => r.targets ?? {}).catch(() => ({}))]);
    const rows = (await pool.query(
      `SELECT topic_slug AS slug, correct, seconds FROM (SELECT topic_slug, correct, seconds, row_number() OVER (PARTITION BY topic_slug ORDER BY id DESC) AS n FROM answer_log WHERE user_id = $1) a
       WHERE n <= $2`, [uid, RECENT])).rows;
    const by = new Map();
    for (const r of rows) by.set(r.slug, [...(by.get(r.slug) ?? []), r]);
    const list = topics.filter((t) => by.has(t.slug))
      // A foundation drill has no seconds a question in the specification: its time is shown, but never flagged.
      .map((t) => ({ slug: t.slug, ...S.topicSpeed(by.get(t.slug), own[t.slug] ?? (t.drill ? null : t.targetSeconds), cfg.speed) }))
      .sort(S.order);
    return { recent: RECENT, minAnswers: cfg.speed.minAnswers, topics: list };
  }
  router.get('/speed', requireUser, asyncHandler(async (req, res) => res.json(await speedFor(req.user.id))));
  return { router, speedFor };
};
