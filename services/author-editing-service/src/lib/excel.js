// CCC question-bank import (A-18, EX-10, spec section 18). The columns, in this order:
//   section, topic, difficulty, question, option_a..option_e, answer, misconception_a..misconception_e, solution, hint, shortcut, data_set_id, exam_tag
// Data-interpretation data blocks go on a second sheet named DataSets (columns data_set_id, data).
// Rows with a missing required field or an invalid answer are reported and not imported; imported questions enter the review queue.
const ExcelJS = require('exceljs');
const { KEYS } = require('./rules');

const COLUMNS = ['section', 'topic', 'difficulty', 'question', 'option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'answer',
  'misconception_a', 'misconception_b', 'misconception_c', 'misconception_d', 'misconception_e', 'solution', 'hint', 'shortcut', 'data_set_id', 'exam_tag'];
const REQUIRED_COLUMNS = ['topic', 'question', 'option_a', 'option_b', 'option_c', 'option_d', 'answer'];
const MAX_ROWS = 2000;
const LEVELS = { easy: 1, medium: 2, hard: 3, 1: 1, 2: 2, 3: 3 };
const SLIP = /^(careless|careless slip|slip|-)$/i;

const header = (v) => String(v ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
// A cell may hold a number, a formula result, rich text or a date: students must read exactly what the author typed.
function cellText(cell) {
  const v = cell?.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('').trim();
    if ('result' in v) return String(v.result ?? '').trim();
    if ('text' in v) return String(v.text).trim();
  }
  return String(cell.text ?? v).trim();
}

// -> { rows: [{ row, values }], dataSets: Map(id -> text) }. Throws an Error with a message for the author.
async function readWorkbook(buffer) {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer); } catch { throw new Error('This file could not be read. Save it as an Excel .xlsx file and try again.'); }
  const sheet = wb.worksheets.find((w) => w.name.toLowerCase() !== 'datasets');
  if (!sheet) throw new Error('The file has no questions sheet.');
  const names = [];
  sheet.getRow(1).eachCell((c, n) => { names[n] = header(cellText(c)); });
  const missing = REQUIRED_COLUMNS.filter((c) => !names.includes(c));
  if (missing.length) throw new Error(`The first row must name the columns. Missing: ${missing.join(', ')}.`);
  if (sheet.rowCount - 1 > MAX_ROWS) throw new Error(`A file can hold at most ${MAX_ROWS} questions.`);
  const rows = [];
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const values = {};
    names.forEach((name, n) => { if (name) values[name] = cellText(row.getCell(n)); });
    if (Object.values(values).some((v) => v !== '')) rows.push({ row: r, values });
  }
  const dataSets = new Map();
  const ds = wb.worksheets.find((w) => w.name.toLowerCase() === 'datasets');
  if (ds) {
    for (let r = 2; r <= ds.rowCount; r++) {
      const id = cellText(ds.getRow(r).getCell(1)), data = cellText(ds.getRow(r).getCell(2));
      if (id) dataSets.set(id, data);
    }
  }
  return { rows, dataSets };
}

// One row -> { ok: true, topicSlug, data } or { ok: false, reason }. resolveTopic(text) -> slug | null.
function rowToQuestion(v, { resolveTopic, dataSets }) {
  const no = (reason) => ({ ok: false, reason });
  const missing = REQUIRED_COLUMNS.filter((c) => !v[c]);
  if (missing.length) return no(`Missing: ${missing.join(', ')}.`);
  const topicSlug = resolveTopic(v.topic);
  if (!topicSlug) return no(`"${v.topic}" is not a topic in the roadmap (use its code, for example Q9).`);
  const level = v.difficulty ? LEVELS[String(v.difficulty).trim().toLowerCase()] : 1;
  if (!level) return no(`Difficulty "${v.difficulty}" is not Easy, Medium or Hard.`);
  const texts = KEYS.map((k) => v[`option_${k.toLowerCase()}`] ?? '');
  const count = texts[4] ? 5 : 4;
  const answer = String(v.answer).trim().toUpperCase().replace(/^OPTION[\s_]*/, '');
  if (!KEYS.slice(0, count).includes(answer)) return no(`The answer "${v.answer}" is not one of the options ${KEYS.slice(0, count).join(', ')}.`);
  const options = KEYS.slice(0, count).map((k) => {
    const m = (v[`misconception_${k.toLowerCase()}`] ?? '').trim();
    const correct = k === answer;
    const careless = !correct && SLIP.test(m);
    return { text: texts[KEYS.indexOf(k)], mistakeCode: !correct && m && !careless ? m.toUpperCase() : null, careless, why: '' };
  });
  let dataSet = '';
  if (v.data_set_id) {
    if (!dataSets.has(v.data_set_id) || !dataSets.get(v.data_set_id)) return no(`Data set "${v.data_set_id}" is not on the DataSets sheet.`);
    dataSet = dataSets.get(v.data_set_id);
  }
  return { ok: true, topicSlug, data: {
    stem: v.question, options, answer, solution: v.solution ?? '', hint: v.hint ?? '', shortcut: v.shortcut ?? '', level,
    targetSeconds: null, examTag: v.exam_tag ?? '', campusRelevance: null, pool: 'practice', dataSet,
  } };
}

// The empty template, with one worked example row.
async function template() {
  const wb = new ExcelJS.Workbook();
  const q = wb.addWorksheet('Questions');
  q.addRow(COLUMNS);
  q.addRow(['Quantitative', 'Q9', 'Easy', 'What is 15% of 240?', '24', '36', '15', '360', '', 'B', 'PCT_PARTIAL', '', 'careless', 'PCT_DECIMAL', '', '10% is 24 and 5% is 12, so 15% is 36.', 'Find 10% first.', '15% = 10% + half of 10%', '', 'TCS']);
  q.getRow(1).font = { bold: true };
  q.columns.forEach((c, i) => { c.width = [3, 9, 15].includes(i) ? 40 : 16; });
  const d = wb.addWorksheet('DataSets');
  d.addRow(['data_set_id', 'data']);
  d.getRow(1).font = { bold: true };
  d.columns.forEach((c, i) => { c.width = i ? 70 : 16; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

module.exports = { COLUMNS, readWorkbook, rowToQuestion, template };
