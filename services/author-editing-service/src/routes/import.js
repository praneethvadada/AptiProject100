// Excel question-bank import (A-18, EX-10): the template, and an upload that sends good rows to the review queue and reports the rest.
const express = require('express');
const multer = require('multer');
const { ApiError, asyncHandler } = require('../lib/common');
const R = require('../lib/rules');
const X = require('../lib/excel');
const U = require('../lib/upstream');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } }).single('file');
const receive = (req, res, next) => upload(req, res, (e) => next(e
  ? new ApiError(e.code === 'LIMIT_FILE_SIZE' ? 413 : 400, 'BAD_FILE', e.code === 'LIMIT_FILE_SIZE' ? 'A question file can be at most 10 MB.' : 'Send one Excel file in the field "file".')
  : undefined));

module.exports = (pool) => {
  const router = express.Router();

  router.get('/import/template', asyncHandler(async (_req, res) => {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="question-bank-template.xlsx"');
    res.end(await X.template());
  }));

  router.post('/import', receive, asyncHandler(async (req, res) => {
    if (!req.file) throw new ApiError(400, 'BAD_FILE', 'Choose an Excel file to upload.');
    const rights = ['owned', 'licensed', 'reference_only'].includes(req.body?.rights) ? req.body.rights : 'owned';
    const sourceTitle = String(req.body?.sourceTitle ?? '').trim().slice(0, 200) || req.file.originalname.slice(0, 200);
    let sheet;
    try { sheet = await X.readWorkbook(req.file.buffer); } catch (e) { throw new ApiError(400, 'BAD_FILE', e.message); }
    const resolveTopic = U.topicResolver(await U.topics());
    const library = new Map((await pool.query("SELECT published_data AS d FROM content_items WHERE type = 'misconception' AND published_version IS NOT NULL")).rows.map((r) => [r.d.code, r.d]));

    // Existing wording per topic, so the same question is not brought in twice.
    const seen = new Set((await pool.query("SELECT topic_slug, data->>'stem' AS stem FROM content_items WHERE type = 'question' AND status <> 'rejected'")).rows.map((r) => `${r.topic_slug}|${R.sameText(r.stem)}`));
    const skipped = [], good = [];
    for (const { row, values } of sheet.rows) {
      const r = X.rowToQuestion(values, { resolveTopic, dataSets: sheet.dataSets });
      if (!r.ok) { skipped.push({ row, reason: r.reason }); continue; }
      const key = `${r.topicSlug}|${R.sameText(r.data.stem)}`;
      if (seen.has(key)) { skipped.push({ row, reason: 'The same question is already in this topic.' }); continue; }
      let data;
      try { data = R.parseDraft('question', r.data); } catch (e) { skipped.push({ row, reason: `A cell is too long (${e.issues?.[0]?.path.join('.') ?? 'text'}).` }); continue; }
      seen.add(key);
      const checked = R.validateQuestion(data, { library });
      // What still needs fixing before approval is shown to the reviewer first.
      const flags = [...checked.errors.map((e) => ({ code: 'NEEDS_FIX', message: e.message })), ...checked.flags];
      good.push({ row, topicSlug: r.topicSlug, data, flags, needsFix: checked.errors.length > 0 });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const g of good) {
        const item = (await client.query(
          `INSERT INTO content_items (type, topic_slug, status, data, flags, rights, source_title, source_page, origin, created_by, created_by_role, updated_by, submitted_by, submitted_at)
           VALUES ('question', $1, 'in_review', $2::jsonb, $3::jsonb, $4, $5, $6, 'excel', $7, $8, $7, $7, now()) RETURNING id`,
          [g.topicSlug, JSON.stringify(g.data), JSON.stringify(g.flags), rights, sourceTitle, `row ${g.row}`, req.user.id, req.user.role])).rows[0];
        await client.query("INSERT INTO item_history (item_id, by_user, by_role, action, version, note, data) VALUES ($1,$2,$3,'imported',1,$4,$5::jsonb)",
          [item.id, req.user.id, req.user.role, `${req.file.originalname.slice(0, 120)}, row ${g.row}`, JSON.stringify(g.data)]);
      }
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }

    res.status(201).json({ total: sheet.rows.length, imported: good.length, needFix: good.filter((g) => g.needsFix).length, skipped });
  }));

  return router;
};
