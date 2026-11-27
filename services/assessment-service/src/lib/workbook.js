// The batch report as an Excel file (AS-07): students, topics and questions, each on its own sheet.
const ExcelJS = require('exceljs');

const LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
const STATUS = { finished: 'Finished', running: 'Writing now', not_taken: 'Not taken' };
const FLAGS = { hard: 'Few got it right', wrong_preferred: 'A wrong option was preferred' };
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : null);

function sheet(book, name, columns, rows) {
  const ws = book.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns.map(([header, width]) => ({ header, width }));
  ws.getRow(1).font = { bold: true };
  for (const r of rows) ws.addRow(r);      // text is stored as text, never as a formula
  return ws;
}

/** report: what GET /batch-results/:batch/tests/:test sends. Returns the file as a Buffer. */
async function workbook(report) {
  const book = new ExcelJS.Workbook();
  book.creator = 'NEBRIQO';
  const taken = (s, v) => (s.status === 'finished' ? v : null);
  sheet(book, 'Students', [['Rank', 7], ['Roll number', 16], ['Name', 28], ['Status', 13], ['Marks', 8], ['Out of', 8], ['Percent', 9], ['Right', 7], ['Wrong', 7], ['Not answered', 14], ['Minutes', 9], ['Attempt', 9], ['Submitted by time', 18], ['Left the test screen', 20], ['Seconds away', 14], ['Left full screen', 17], ['Finished (India time)', 24]],
    report.students.map((s) => [s.rank, s.rollNumber, s.name, STATUS[s.status], taken(s, s.marks), taken(s, s.outOf), taken(s, s.percent), taken(s, s.correct), taken(s, s.wrong), taken(s, s.unanswered), taken(s, s.minutes), taken(s, s.attempt), taken(s, s.timedOut ? 'Yes' : 'No'), taken(s, s.leaves), taken(s, s.awaySeconds), taken(s, s.fullscreenExits), when(s.finishedAt)]));
  // Percent right for each student and topic; empty where the student was asked nothing of it.
  sheet(book, 'Topics', [['Roll number', 16], ['Name', 28], ...report.topics.map((t) => [t.name, Math.min(40, Math.max(14, t.name.length + 2))])],
    [[null, 'Whole group', ...report.topics.map((t) => t.percent)],
      ...report.students.filter((s) => s.status === 'finished').map((s) => [s.rollNumber, s.name, ...report.topics.map((t) => (s.topics[t.slug] ? Math.round((s.topics[t.slug][0] / s.topics[t.slug][1]) * 100) : null))])]);
  sheet(book, 'Questions', [['Question', 70], ['Topic', 30], ['Difficulty', 11], ['Asked', 7], ['Right', 7], ['Percent right', 14], ['Not answered', 14], ['A', 6], ['B', 6], ['C', 6], ['D', 6], ['E', 6], ['Correct option', 15], ['Typical seconds', 16], ['To look at', 36]],
    report.questions.map((q) => [q.stem, q.topic, LEVELS[q.level], q.asked, q.correct, q.percent, q.asked - q.answered, ...['A', 'B', 'C', 'D', 'E'].map((k) => q.options.find((o) => o.key === k)?.count ?? null), q.correctKey, q.medianSeconds, q.flags.map((f) => FLAGS[f]).join('; ') || null]));
  return Buffer.from(await book.xlsx.writeBuffer());
}

module.exports = { workbook };
