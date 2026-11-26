// Content studio rules and the Excel reader. Run from the project root:  npm --prefix services/author-editing-service run test:unit
const R = require('../src/lib/rules');
const X = require('../src/lib/excel');
const ExcelJS = require('exceljs');
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x).slice(0, 400)}`); };
const library = new Map([['PCT_PARTIAL', { description: 'Stops early.' }], ['PCT_DECIMAL', { description: 'Decimal slip.' }], ['NO_TEXT', { description: '' }]]);
const good = () => R.parseDraft('question', {
  stem: 'What is 15% of 240?', answer: 'B', hint: 'Find 10% first.', solution: '10% is 24 and 5% is 12, so 36.',
  options: [{ text: '24', mistakeCode: 'PCT_PARTIAL' }, { text: '36' }, { text: '15', careless: true }, { text: '360', mistakeCode: 'PCT_DECIMAL', why: '240 x 1.5 treats 15% as 150%.' }],
});
const fields = (r) => r.errors.map((e) => e.field);
const flagsOf = (r) => r.flags.map((f) => f.code);
const v = (change, ctx = { library }) => { const q = good(); change(q); return R.validateQuestion(q, ctx); };

// ---- questions ----
let r = R.validateQuestion(good(), { library });
check('a complete question has no errors and no warnings', r.errors.length === 0 && r.flags.length === 0, r);
check('the question text is needed', fields(v((q) => { q.stem = ' '; })).includes('stem'));
check('four or five options', fields(v((q) => { q.options.pop(); })).includes('options') && v((q) => { q.options.push({ text: '30', mistakeCode: null, careless: true, why: '' }); }).errors.length === 0);
check('no empty option', fields(v((q) => { q.options[2].text = ''; })).includes('options.2.text'));
check('options that read the same are refused (case, spaces, commas in numbers)', fields(v((q) => { q.options[0].text = '3,600'; q.options[2].text = ' 3600 '; })).includes('options.2.text'));
check('an answer must be marked and exist', fields(v((q) => { q.answer = null; })).includes('answer') && fields(v((q) => { q.answer = 'E'; })).includes('answer'));
check('the correct option cannot name a mistake', fields(v((q) => { q.options[1].mistakeCode = 'PCT_PARTIAL'; })).includes('options.1.mistakeCode'));
check('MC-02: every wrong option names a mistake or is a careless slip', fields(v((q) => { q.options[0].mistakeCode = null; })).includes('options.0.mistakeCode'));
check('not both', fields(v((q) => { q.options[0].careless = true; })).includes('options.0.mistakeCode'));
check('the mistake must be in the approved library', fields(v((q) => { q.options[0].mistakeCode = 'MADE_UP'; })).includes('options.0.mistakeCode'));
check('a mistake needs an explanation from the option or the library', fields(v((q) => { q.options[0].mistakeCode = 'NO_TEXT'; })).includes('options.0.why') && v((q) => { q.options[0].mistakeCode = 'NO_TEXT'; q.options[0].why = 'Because.'; }).errors.length === 0);
check('the worked solution is needed', fields(v((q) => { q.solution = ''; })).includes('solution'));
check('warnings: no hint', flagsOf(v((q) => { q.hint = ''; })).includes('NO_HINT'));
check('warnings: the answer gives itself away by its length', flagsOf(v((q) => { q.options[1].text = 'thirty six, which is fifteen per cent'; })).includes('LONG_ANSWER'));
check('warnings: no wrong option names a mistake', flagsOf(v((q) => { q.options.forEach((o, i) => { if (i !== 1) { o.mistakeCode = null; o.careless = true; } }); })).includes('NO_NAMED_MISTAKE'));
check('warnings: same wording already in the topic', flagsOf(R.validateQuestion(good(), { library, stems: new Set([R.sameText('what is 15% of 240?')]) })).includes('POSSIBLE_DUPLICATE'));
check('a draft may be unfinished', R.parseDraft('question', {}).options.length === 4);
let threw = false; try { R.parseDraft('question', { surprise: 1 }); } catch { threw = true; }
check('unknown fields are refused', threw);

// ---- misconceptions ----
const m = { code: 'PCT-01', title: 'Change on the new value', description: 'Works the percentage on the new value.', example: '400 to 500 gives 20%.', remedialLesson: 'Always divide by the starting value.' };
check('a complete mistake passes', R.validateMisconception(R.parseDraft('misconception', m)).errors.length === 0);
check('codes look like PCT-01 or RATIO_WRONG_PART', fields(R.validateMisconception(R.parseDraft('misconception', { ...m, code: 'pct 1' }))).includes('code') && R.parseDraft('misconception', { ...m, code: 'pct-01' }).code === 'PCT-01');
check('MC-01: description, example and remedial lesson are needed', fields(R.validateMisconception(R.parseDraft('misconception', { code: 'X1', title: 'Abc' }))).join() === 'description,example,remedialLesson');

// ---- lesson items ----
const png = `data:image/png;base64,${Buffer.from('89504e470d0a1a0a0000000d4948445200000001', 'hex').toString('base64')}`;
const lesson = (type, data) => R.validateLesson(type, R.parseDraft(type, data));
const note = { heading: 'Squares', text: 'A square is a number times itself, for example 13 x 13.', recallQuestion: 'What is 13 squared?', recallAnswer: '169', order: 1 };
check('a complete concept note passes', lesson('concept_note', note).errors.length === 0 && lesson('concept_note', note).flags.length === 0, lesson('concept_note', note));
check('it needs a heading and a real explanation', fields(lesson('concept_note', { heading: '', text: 'Short' })).join() === 'heading,text');
check('a chunk stays short', fields(lesson('concept_note', { ...note, text: 'x'.repeat(1600) })).includes('text') && flagsOf(lesson('concept_note', { ...note, text: 'x'.repeat(900) })).includes('LONG_CHUNK'));
check('a recall question needs its answer, and the other way round', fields(lesson('concept_note', { ...note, recallAnswer: '' })).includes('recallAnswer') && fields(lesson('concept_note', { ...note, recallQuestion: '' })).includes('recallQuestion'));
check('warning when a chunk has no recall question', flagsOf(lesson('concept_note', { ...note, recallQuestion: '', recallAnswer: '' })).includes('NO_RECALL'));
check('a picture with a description is accepted', lesson('concept_note', { ...note, diagram: { dataUrl: png, alt: 'A square of side 13' } }).errors.length === 0);
check('a picture needs a description (LN-06)', fields(lesson('concept_note', { ...note, diagram: { dataUrl: png, alt: '' } })).includes('diagram'));
check('only real PNG, JPEG or WebP pictures', !R.isPicture('data:image/svg+xml;base64,PHN2Zz4=') && !R.isPicture(`data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`) && !R.isPicture('https://example.com/a.png') && R.isPicture(png));
const fx = { formula: '(a+b)^2 = a^2 + 2ab + b^2', meaning: 'Square of a sum', example: '23^2 = 529', order: 1 };
check('a complete formula passes; maths braces in text are fine', lesson('formula_card', fx).errors.length === 0 && lesson('formula_card', { ...fx, formula: '\\frac{a}{b} \\times \\{x\\}' }).errors.length === 0, lesson('formula_card', { ...fx, formula: '\\frac{a}{b} \\times \\{x\\}' }));
check('unmatched braces are caught', fields(lesson('formula_card', { ...fx, formula: '\\frac{a}{b' })).includes('formula') && fields(lesson('formula_card', { ...fx, formula: 'a}{' })).includes('formula'));
check('a formula needs its meaning and an example', fields(lesson('formula_card', { formula: 'a' })).join() === 'meaning,example');
const ex = { problem: 'Find 51 squared.', steps: ['Write 51 as 50 + 1.', '2500 + 100 + 1 = 2601'], fadeStep: 1, whyPrompt: 'Why split it?' };
check('a complete solved example passes', lesson('solved_example', ex).errors.length === 0 && lesson('solved_example', ex).flags.length === 0);
check('at least two steps, none empty', fields(lesson('solved_example', { ...ex, steps: ['one'] })).includes('steps') && fields(lesson('solved_example', { ...ex, steps: ['one', ''] })).includes('steps'));
check('the step to fill in must be chosen and exist', fields(lesson('solved_example', { ...ex, fadeStep: null })).includes('fadeStep') && fields(lesson('solved_example', { ...ex, fadeStep: 5 })).includes('fadeStep'));
check('warning without a why question', flagsOf(lesson('solved_example', { ...ex, whyPrompt: '' })).includes('NO_WHY'));
check('what is sent to the lesson keeps the place number', R.toLesson({ type: 'concept_note', topicSlug: 't', version: 2, data: note }).position === 1);

// ---- who may do what ----
const author = { id: 'a', role: 'content_author' }, other = { id: 'b', role: 'content_author' }, reviewer = { id: 'r', role: 'content_reviewer' }, admin = { id: 'z', role: 'admin' };
const item = (o = {}) => ({ status: 'draft', createdBy: 'a', submittedBy: null, publishedVersion: null, ...o });
const yes = (a, i, u) => R.refuse(a, i, u) === null;
check('an author edits and submits their own draft; another author cannot', yes('edit', item(), author) && yes('submit', item(), author) && !yes('edit', item(), other) && !yes('submit', item(), other));
check('during review only a reviewer edits', !yes('edit', item({ status: 'in_review' }), author) && yes('edit', item({ status: 'in_review' }), reviewer));
check('an author can never approve', !yes('approve', item({ status: 'in_review', createdBy: 'x' }), author));
check('RA-02: nobody approves their own work', !yes('approve', item({ status: 'in_review', createdBy: 'r' }), reviewer) && !yes('approve', item({ status: 'in_review', submittedBy: 'r' }), reviewer) && !yes('approve', item({ status: 'in_review', createdBy: 'z' }), admin));
check('someone else approves', yes('approve', item({ status: 'in_review', submittedBy: 'a' }), reviewer) && yes('approve', item({ status: 'in_review' }), admin));
check('only an item in review is approved, sent back or rejected', !yes('approve', item(), reviewer) && !yes('send_back', item(), reviewer) && yes('reject', item({ status: 'in_review' }), reviewer) && !yes('send_back', item({ status: 'in_review' }), author));
check('approved content gets a new version instead of being edited', !yes('edit', item({ status: 'approved' }), author) && yes('revise', item({ status: 'approved' }), author) && !yes('revise', item({ status: 'approved' }), other));
check('only a reviewer withdraws, and only what students see', yes('withdraw', item({ status: 'approved', publishedVersion: 1 }), reviewer) && !yes('withdraw', item({ status: 'approved', publishedVersion: 1 }), author) && !yes('withdraw', item(), reviewer));
check('only an unpublished draft is deleted', yes('delete', item(), author) && !yes('delete', item({ publishedVersion: 1 }), author) && !yes('delete', item({ status: 'in_review' }), author));

// ---- publishing ----
const q = good(); q.dataSet = 'Sales: 2024 = 240';
const pub = R.toPublished({ data: q, version: 3, topicSlug: 'percentages' }, library);
check('published: keys A-D, data block first, correct key', pub.options.map((o) => o.key).join('') === 'ABCD' && pub.stem.startsWith('Sales: 2024 = 240\n\n') && pub.correctKey === 'B' && pub.version === 3);
check('published: explanation comes from the library when the option has none; careless slips name nothing', pub.options[0].why === 'Stops early.' && pub.options[2].mistake === null && pub.options[3].why.startsWith('240') && pub.options[1].mistake === null);
check('assessment-pool questions are kept out of practice', R.toPublished({ data: { ...q, pool: 'assessment' }, version: 1, topicSlug: 'x' }, library).active === false && pub.active === true);

// ---- Excel ----
(async () => {
  const t = await X.template();
  const read = await X.readWorkbook(t);
  check('the template reads back: one example row, the spec columns', read.rows.length === 1 && X.COLUMNS.join() === 'section,topic,difficulty,question,option_a,option_b,option_c,option_d,option_e,answer,misconception_a,misconception_b,misconception_c,misconception_d,misconception_e,solution,hint,shortcut,data_set_id,exam_tag', read);
  const ctx = { resolveTopic: (s) => (s === 'Q9' ? 'percentages' : null), dataSets: new Map([['D1', 'A table']]) };
  const ex = X.rowToQuestion(read.rows[0].values, ctx);
  check('the example row becomes a complete question', ex.ok && ex.topicSlug === 'percentages' && ex.data.answer === 'B' && ex.data.options.length === 4 && ex.data.options[0].mistakeCode === 'PCT_PARTIAL' && ex.data.options[2].careless && ex.data.level === 1 && ex.data.examTag === 'TCS', ex);
  const base = read.rows[0].values;
  const why = (o) => X.rowToQuestion({ ...base, ...o }, ctx).reason ?? '';
  check('missing required field reported', /Missing: option_d/.test(why({ option_d: '' })));
  check('invalid answer reported', /not one of the options/.test(why({ answer: 'E' })) && /not one of the options/.test(why({ answer: '36' })));
  check('unknown topic reported', /not a topic/.test(why({ topic: 'Astrology' })));
  check('unknown difficulty reported', /Difficulty/.test(why({ difficulty: 'Tricky' })));
  check('data set must be on the DataSets sheet', /DataSets/.test(why({ data_set_id: 'D9' })) && X.rowToQuestion({ ...base, data_set_id: 'D1' }, ctx).data.dataSet === 'A table');
  check('answer may be lower case; five options when option_e is filled', X.rowToQuestion({ ...base, answer: 'b', option_e: '40', misconception_e: 'careless slip' }, ctx).data.options.length === 5);
  const wb = new ExcelJS.Workbook(); wb.addWorksheet('Q').addRow(['topic', 'question']);
  let msg = ''; try { await X.readWorkbook(Buffer.from(await wb.xlsx.writeBuffer())); } catch (e) { msg = e.message; }
  check('a file without the needed columns is refused by name', /Missing: option_a/.test(msg), msg);
  msg = ''; try { await X.readWorkbook(Buffer.from('not a spreadsheet')); } catch (e) { msg = e.message; }
  check('something that is not an Excel file is refused', /could not be read/.test(msg), msg);
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
