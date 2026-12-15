// Content studio through the gateway (stack must be running):  node e2e/studio.e2e.js
// Author writes, reviewer decides, a throwaway student practises the result; the Excel import is checked; everything made here is deleted.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const DUMMY = require('../../../scripts/dummy-accounts');
const ROOT = path.join(__dirname, '..', '..', '..');
const env = Object.fromEntries(fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const GW = 'http://localhost:18080';
let fails = 0;
const check = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + String(JSON.stringify(x)).slice(0, 600)}`); };
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 20e6 }).trim();
const psql = (svc, db, sql) => sh('docker', ['compose', 'exec', '-T', svc, 'psql', '-U', 'postgres', '-d', db, '-At', '-F', '|', '-c', sql]);
const call = async (url, { method = 'GET', token, body, cookie, form } = {}) => {
  const r = await fetch(GW + url, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: form ?? (body ? JSON.stringify(body) : undefined) });
  const type = r.headers.get('content-type') ?? '';
  return { status: r.status, type, json: type.includes('json') ? await r.json().catch(() => ({})) : {}, bytes: type.includes('json') ? null : Buffer.from(await r.arrayBuffer()), setCookie: r.headers.getSetCookie?.() ?? [] };
};
const login = async (email, password) => (await call('/api/auth/login', { method: 'POST', body: { email, password } })).json.accessToken;
const stamp = `e2e${Date.now().toString().slice(-7)}`;

(async () => {
  const ADMIN = await login(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
  // Temporary content-team accounts, so the test never depends on (or changes) anyone's password.
  const temp = [];
  const newStaff = async (role, name) => {
    const email = `${role}.${stamp}@apti.local`, password = `T!${crypto.randomBytes(9).toString('base64url')}9a`;
    const r = await call('/api/auth/admin/users', { method: 'POST', token: ADMIN, body: { role, fullName: `${name} ${stamp}`, email, password } });
    temp.push(r.json.user.id);
    return login(email, password);
  };
  const AUTHOR = await newStaff('content_author', 'Temp Author');
  const REVIEWER = await newStaff('content_reviewer', 'Temp Reviewer');
  const TRAINER = await login(DUMMY.STAFF.trainer, DUMMY.PASSWORDS.trainer);
  const S = (p, token, method = 'GET', body) => call(`/api/author-editing${p}`, { token, method, body });
  const act = (id, action, token, body = {}) => S(`/items/${id}/${action}`, token, 'POST', body);
  const quiz = (sql) => psql('quizpractice-service-db', 'quizpractice_db', sql);
  const made = new Set();
  let student = null;
  const mobile = `9${String(crypto.randomInt(0, 1e9)).padStart(9, '0')}`;
  const cleanup = () => {
    const mine = psql('author-editing-service-db', 'author_editing_db', `select id from content_items where data::text like '%${stamp}%' or data->>'code' like 'TST-${stamp.toUpperCase()}%'`).split('\n').filter(Boolean);
    for (const id of mine) made.add(id);
    if (student) {
      quiz(`delete from practice_sessions where user_id='${student}'`);
      psql('analyticsprogress-service-db', 'analyticsprogress_db', ['answer_log', 'topic_progress', 'activity', 'streaks', 'topic_pace', 'pace_changes', 'retention_checks', 'v1_topic_starts', 'v1_lesson_progress', 'topic_openings'].map((t) => t === 'topic_openings' ? `delete from topic_openings where scope_id='${student}'` : `delete from ${t} where user_id='${student}'`).join('; '));
      psql('auth-service-db', 'auth_db', `delete from refresh_tokens where user_id='${student}'; delete from users where id='${student}'; delete from otp_codes where target like '%${mobile}'`);
    }
    if (made.size) {
      const list = [...made].map((i) => `'${i}'`).join(',');
      quiz(`delete from questions where external_id in (${list})`);
      psql('assessment-service-db', 'assessment_db', `delete from questions where external_id in (${list})`);
      psql('content-service-db', 'content_db', `delete from lesson_items where external_id in (${list})`);
      psql('author-editing-service-db', 'author_editing_db', `delete from item_history where item_id in (${list}); delete from content_items where id in (${list})`);
    }
    quiz(`delete from mistake_codes where code like 'TST-${stamp.toUpperCase()}%'`);
    for (const id of temp) psql('auth-service-db', 'auth_db', `delete from refresh_tokens where user_id='${id}'; delete from users where id='${id}'`);
  };

  try {
    // ---- who may use the studio ----
    check('the studio needs a sign-in', (await S('/items')).status === 401);
    check('a trainer cannot use it', (await S('/items', TRAINER)).status === 403);
    let r = await S('/library', AUTHOR);
    check('the library starts with the approved sample mistakes', r.status === 200 && r.json.mistakes.length >= 38 && r.json.mistakes.every((m) => m.code && m.title && m.topicSlug), r.json.mistakes?.length);

    // ---- a new mistake in the library ----
    const code = `TST-${stamp}`.toUpperCase();
    r = await S('/items', AUTHOR, 'POST', { type: 'misconception', topicSlug: 'squares-cubes', data: { code: code.toLowerCase(), title: `Adds the squares ${stamp}` } });
    const mc = r.json.item;
    check('an author saves an unfinished mistake as a draft (code upper-cased)', r.status === 201 && mc.status === 'draft' && mc.data.code === code && r.json.problems.length >= 3, r.json);
    made.add(mc.id);
    check('another item cannot take the same code', (await S('/items', AUTHOR, 'POST', { type: 'misconception', topicSlug: 'squares-cubes', data: { code, title: 'x' } })).status === 409);
    r = await act(mc.id, 'submit', AUTHOR);
    check('an unfinished mistake cannot be submitted, and says what is missing', r.status === 422 && r.json.errors.some((e) => e.field === 'remedialLesson'), r.json);
    const mcData = { code, title: `Adds the squares ${stamp}`, description: 'Squares each part and adds them, leaving out the middle term.', example: '(20+3)² as 400+9', remedialLesson: 'Use (a+b)² = a² + 2ab + b².' };
    await S(`/items/${mc.id}`, AUTHOR, 'PUT', { data: mcData });
    r = await act(mc.id, 'submit', AUTHOR);
    check('complete: submitted for review', r.status === 200 && r.json.item.status === 'in_review', r.json);
    r = await act(mc.id, 'approve', AUTHOR);
    check('an author cannot approve', r.status === 403 && r.json.code === 'NOT_ALLOWED', r.json);
    r = await act(mc.id, 'approve', REVIEWER);
    check('a reviewer approves: it joins the library and practice learns its name', r.status === 200 && r.json.item.status === 'approved' && (await S('/library', AUTHOR)).json.mistakes.some((m) => m.code === code)
      && quiz(`select title from mistake_codes where code='${code}'`) === `adds the squares ${stamp}`, r.json.item?.status);

    // ---- a question, through the whole cycle ----
    const topic = 'squares-cubes';
    r = await S('/items', AUTHOR, 'POST', { type: 'question', topicSlug: topic, data: { stem: `What is 31 squared? ${stamp}` } });
    const qid = r.json.item.id; made.add(qid);
    check('a question draft may be unfinished', r.status === 201 && r.json.item.status === 'draft' && r.json.problems.length > 3);
    check('an unknown topic is refused', (await S('/items', AUTHOR, 'POST', { type: 'question', topicSlug: 'astrology', data: {} })).status === 400);
    r = await act(qid, 'submit', AUTHOR);
    check('it cannot be submitted yet', r.status === 422 && r.json.code === 'ITEM_INVALID', r.json);
    check('a reviewer cannot change someone else\'s draft', (await S(`/items/${qid}`, REVIEWER, 'PUT', { data: { stem: 'changed' } })).status === 409);
    const qData = (extra = {}) => ({ stem: `What is 31 squared? ${stamp}`, answer: 'A', solution: '30² + 2×30 + 1 = 961.', level: 3,
      options: [{ text: '961' }, { text: '901', mistakeCode: code }, { text: '62', mistakeCode: 'SQ_DOUBLE' }, { text: '931', careless: true }], ...extra });
    await S(`/items/${qid}`, AUTHOR, 'PUT', { data: qData() });
    r = await act(qid, 'submit', AUTHOR);
    check('submitted, with a warning that there is no hint', r.status === 200 && r.json.item.flags.some((f) => f.code === 'NO_HINT'), r.json.item?.flags);
    check('during review the author cannot change it', (await S(`/items/${qid}`, AUTHOR, 'PUT', { data: qData() })).status === 409);
    check('only a reviewer sees the review queue', (await S('/review-queue', AUTHOR)).status === 403);
    r = await S('/review-queue', REVIEWER);
    check('it is in the queue, and the reviewer may approve it', r.json.items.some((i) => i.id === qid && i.canApprove === true && i.createdByName), r.json.items?.find((i) => i.id === qid));
    check('sending back needs a reason', (await act(qid, 'send-back', REVIEWER)).status === 400);
    r = await act(qid, 'send-back', REVIEWER, { note: 'Add a hint, please.' });
    check('sent back with the reason', r.status === 200 && r.json.item.status === 'sent_back' && r.json.item.reviewNote === 'Add a hint, please.');
    await S(`/items/${qid}`, AUTHOR, 'PUT', { data: qData({ hint: 'Write 31 as 30 + 1.' }) });
    await act(qid, 'submit', AUTHOR);
    check('nothing unapproved reaches practice', quiz(`select count(*) from questions where external_id='${qid}'`) === '0');
    r = await act(qid, 'approve', REVIEWER);
    check('approved and published as version 1', r.status === 200 && r.json.item.publishedVersion === 1 && quiz(`select active, external_version, level, source from questions where external_id='${qid}'`) === 't|1|3|authored', r.json);

    // ---- a student practises it ----
    const ch = await call('/v1/auth/otp', { method: 'POST', body: { destination: mobile, channel: 'sms' } });
    const otp = (await call(`/v1/dev/last-otp?destination=${mobile}`)).json.code;
    const v = await call('/v1/auth/verify', { method: 'POST', body: { challengeId: ch.json.challengeId, code: otp } });
    const cookie = v.setCookie.map((c) => c.split(';')[0]).join('; ');
    student = psql('auth-service-db', 'auth_db', `select id from users where mobile like '%${mobile}'`);
    r = await call('/v1/practice/sessions', { method: 'POST', cookie, body: { topicId: topic, level: 3 } });
    const mineQ = r.json.questions?.find((x) => x.stem.includes(stamp));
    check('a student gets the new question in practice', r.status === 201 && !!mineQ, r.json.questions?.map((x) => x.stem));
    const wrong = mineQ.options.find((o) => o.text === '901');
    r = await call(`/v1/practice/sessions/${r.json.session.id}/answers`, { method: 'POST', cookie, body: { questionId: mineQ.id, optionKey: wrong.key, sure: true, seconds: 20 } });
    check('the mistake behind the wrong option is named and explained from the library', r.json.correct === false && r.json.mistake?.title === `adds the squares ${stamp}` && /middle term/.test(r.json.mistake?.why) && /961/.test(r.json.solution), r.json);

    // ---- a new version ----
    r = await act(qid, 'revise', AUTHOR);
    check('revising starts version 2 as a draft; students keep version 1', r.json.item.status === 'draft' && r.json.item.version === 2 && r.json.item.publishedVersion === 1 && quiz(`select count(*) from questions where external_id='${qid}' and active`) === '1', r.json.item);
    await S(`/items/${qid}`, AUTHOR, 'PUT', { data: qData({ stem: `What is the square of 31? ${stamp}`, hint: 'Write 31 as 30 + 1.' }) });
    await act(qid, 'submit', AUTHOR); await act(qid, 'approve', REVIEWER);
    check('version 2 replaces version 1; the old row is kept but switched off', quiz(`select external_version||':'||active from questions where external_id='${qid}' order by external_version`) === '1:false\n2:true', quiz(`select external_version, active from questions where external_id='${qid}'`));

    // ---- withdrawing ----
    r = await act(mc.id, 'withdraw', REVIEWER, { note: 'Testing' });
    check('a mistake that shown questions name cannot be withdrawn', r.status === 409 && r.json.code === 'MISTAKE_IN_USE', r.json);
    r = await act(qid, 'withdraw', REVIEWER, { note: 'Wording to improve' });
    check('withdrawing takes it away from students', r.json.item.status === 'sent_back' && r.json.item.publishedVersion === null && quiz(`select count(*) from questions where external_id='${qid}' and active`) === '0', r.json.item);

    // ---- separation of duties and rights ----
    r = await S('/items', REVIEWER, 'POST', { type: 'misconception', topicSlug: topic, data: { ...mcData, code: `${code}-2` } });
    const own = r.json.item.id; made.add(own);
    await act(own, 'submit', REVIEWER);
    r = await act(own, 'approve', REVIEWER);
    check('RA-02: a reviewer cannot approve their own work', r.status === 403 && /own work/.test(r.json.error), r.json);
    check('another approver can', (await act(own, 'approve', ADMIN)).status === 200);
    r = await S('/items', AUTHOR, 'POST', { type: 'question', topicSlug: topic, rights: 'reference_only', data: qData({ stem: `Reference only question ${stamp}` }) });
    const ref = r.json.item.id; made.add(ref); await act(ref, 'submit', AUTHOR);
    r = await act(ref, 'approve', REVIEWER);
    check('RA-03: reference-only material is never approved or published', r.status === 422 && r.json.code === 'REFERENCE_ONLY' && quiz(`select count(*) from questions where external_id='${ref}'`) === '0', r.json);
    check('it can be rejected, with a reason', (await act(ref, 'reject', REVIEWER, { note: 'Not ours to use' })).json.item.status === 'rejected');
    r = await S('/items', AUTHOR, 'POST', { type: 'question', topicSlug: topic, data: qData({ stem: `Held for tests ${stamp}`, pool: 'assessment' }) });
    const held = r.json.item.id; made.add(held); await act(held, 'submit', AUTHOR); await act(held, 'approve', REVIEWER);
    check('an assessment-pool question stays out of practice', quiz(`select active from questions where external_id='${held}'`) === 'f');
    const tests = () => psql('assessment-service-db', 'assessment_db', `select external_version, active, section, topic_code, source from questions where external_id='${held}' order by external_version`);
    check('and goes to the tests, filed under its section', tests() === '1|t|foundations|F2|authored', tests());
    await act(held, 'revise', AUTHOR);
    await S(`/items/${held}`, AUTHOR, 'PUT', { data: qData({ stem: `Held for tests ${stamp}`, pool: 'practice' }) });
    await act(held, 'submit', AUTHOR);
    r = await act(held, 'approve', REVIEWER);
    check('moved to the practice pool, it leaves the tests and joins practice', r.status === 200 && tests() === '1|f|foundations|F2|authored\n2|f|foundations|F2|authored' && quiz(`select external_version from questions where external_id='${held}' and active`) === '2', [r.json, tests()]);

    // ---- change log, delete ----
    r = await S(`/items/${qid}`, REVIEWER);
    const actions = r.json.history.map((h) => h.action).reverse();
    check('every step is in the change log, with who did it', actions.join(',') === 'created,edited,submitted,sent_back,edited,submitted,approved,new_version,edited,submitted,approved,withdrawn' && r.json.history.every((h) => h.byName), actions);
    r = await S('/items', AUTHOR, 'POST', { type: 'question', topicSlug: topic, data: { stem: `Throwaway ${stamp}` } });
    const gone = r.json.item.id; made.add(gone);
    check('a draft can be deleted by its writer, and the log keeps the record', (await S(`/items/${gone}`, AUTHOR, 'DELETE')).status === 204 && (await S('/history?limit=5', REVIEWER)).json.entries.some((e) => e.itemId === gone && e.action === 'deleted'));
    r = await S(`/items?search=${stamp}&limit=50`, AUTHOR);
    check('the list can be searched and filtered', r.status === 200 && r.json.total >= 4 && (await S(`/items?search=${stamp}&status=approved`, AUTHOR)).json.items.every((i) => i.status === 'approved'), r.json.total);

    // ---- Excel import ----
    r = await call('/api/author-editing/import/template', { token: AUTHOR });
    check('the Excel template downloads', r.status === 200 && r.bytes.length > 3000 && r.bytes.subarray(0, 2).toString() === 'PK', r.status);
    const file = sh('docker', ['compose', 'exec', '-T', 'author-editing-service', 'node', '-e', `
      const E=require('exceljs'),{COLUMNS}=require('./src/lib/excel');(async()=>{const w=new E.Workbook(),q=w.addWorksheet('Questions');q.addRow(COLUMNS);
      const row=(o)=>q.addRow(COLUMNS.map((c)=>o[c]??''));
      const base={section:'Quant',topic:'F2',difficulty:'Medium',option_a:'144',option_b:'24',option_c:'124',option_d:'154',answer:'A',misconception_b:'SQ_DOUBLE',misconception_c:'careless',misconception_d:'careless slip',solution:'12 x 12 = 144.',hint:'12 x 12',exam_tag:'TCS'};
      row({...base,question:'Excel one ${stamp}'});
      row({...base,question:'Excel two ${stamp}',topic:'Tables, squares and cubes',misconception_b:'NOT_A_CODE'});
      row({...base,question:'Excel three ${stamp}',answer:''});
      row({...base,question:'Excel four ${stamp}',topic:'Astronomy'});
      row({...base,question:'Excel one ${stamp}'});
      row({...base,question:'Excel six ${stamp}',data_set_id:'T1',topic:'D1'});
      row({...base,question:'Excel seven ${stamp}',data_set_id:'T9'});
      const d=w.addWorksheet('DataSets');d.addRow(['data_set_id','data']);d.addRow(['T1','Sales ${stamp}: 2024 = 240']);
      console.log(Buffer.from(await w.xlsx.writeBuffer()).toString('base64'))})()`]);
    const upload = async (bytes, token, name = 'bank.xlsx') => { const form = new FormData(); form.append('file', new Blob([bytes]), name); return call('/api/author-editing/import', { method: 'POST', token, form }); };
    r = await upload(Buffer.from(file, 'base64'), AUTHOR);
    const rep = r.json;
    check('import: good rows in, bad rows reported with their row number and reason', r.status === 201 && rep.total === 7 && rep.imported === 3 && rep.needFix === 1
      && rep.skipped.map((s) => s.row).join() === '4,5,6,8' && /answer/.test(rep.skipped[0].reason) && /not a topic/.test(rep.skipped[1].reason) && /already/.test(rep.skipped[2].reason) && /DataSets/.test(rep.skipped[3].reason), rep);
    r = await S(`/items?search=${stamp}&status=in_review&limit=50`, REVIEWER);
    const imported = r.json.items.filter((i) => i.origin === 'excel');
    for (const i of imported) made.add(i.id);
    check('imported questions wait in the review queue', imported.length === 3, imported.map((i) => i.title));
    r = await S('/review-queue', REVIEWER);
    check('flagged ones come first', r.json.items[0].flags.length > 0 && r.json.items.some((i) => i.flags.some((f) => f.code === 'NEEDS_FIX')), r.json.items.slice(0, 3).map((i) => i.flags));
    const broken = imported.find((i) => i.title.includes('two'));
    r = await act(broken.id, 'approve', REVIEWER);
    check('one that names an unknown mistake cannot be approved as it is', r.status === 422 && /NOT_A_CODE/.test(r.json.error), r.json);
    const fine = imported.find((i) => i.title.includes('one'));
    check('the reviewer (not the importer) can approve a good one', (await act(fine.id, 'approve', REVIEWER)).status === 200 && quiz(`select active, topic_slug from questions where external_id='${fine.id}'`) === 't|squares-cubes');
    const data = imported.find((i) => i.title.includes('six'));
    await act(data.id, 'approve', REVIEWER);
    check('a data-set question shows its data first', quiz(`select stem from questions where external_id='${data.id}'`).startsWith(`Sales ${stamp}: 2024 = 240`));
    check('a file that is not Excel is refused', (await upload(Buffer.from('hello'), AUTHOR, 'x.txt')).status === 400);

    // ---- lessons: concept notes, formulas and a solved example become a student's lesson ----
    const lt = 'averages';   // a topic without a lesson
    const cookieNow = cookie;
    const sget = (u) => call(u, { cookie: cookieNow });
    check('(set-up) the topic has no lesson yet', (await sget(`/v1/content/topics/${lt}/lesson`)).json.status === 'in_preparation');
    const png = `data:image/png;base64,${Buffer.from('89504e470d0a1a0a0000000d4948445200000001', 'hex').toString('base64')}`;
    const write = async (type, data) => {
      const c = await S('/items', AUTHOR, 'POST', { type, topicSlug: lt, data });
      made.add(c.json.item.id);
      const sub = await act(c.json.item.id, 'submit', AUTHOR);
      return { id: c.json.item.id, submitted: sub };
    };
    const ok = (id) => act(id, 'approve', REVIEWER);
    const noteData = (n, extra = {}) => ({ heading: `Idea ${n} ${stamp}`, text: `Explanation number ${n}: the average is the total divided by how many.`, recallQuestion: n < 3 ? `Recall ${n}?` : '', recallAnswer: n < 3 ? `Answer ${n}` : '', order: n, ...extra });
    let bad = await write('concept_note', { heading: 'x', text: 'short' });
    check('an unfinished lesson item cannot be submitted', bad.submitted.status === 422 && bad.submitted.json.errors.some((e) => e.field === 'text'), bad.submitted.json);
    const f1 = await write('formula_card', { formula: '\\bar{x} = \\frac{\\text{total}}{n}', meaning: `Average ${stamp}`, example: '(2+4+6)/3 = 4', order: 1 });
    await ok(f1.id);
    check('a formula alone does not make a lesson', (await sget(`/v1/content/topics/${lt}/lesson`)).json.status === 'in_preparation');
    const n1 = await write('concept_note', noteData(1)), n2 = await write('concept_note', noteData(2));
    const n3 = await write('concept_note', noteData(3, { diagram: { dataUrl: png, alt: `Number line ${stamp}` } }));
    const e1 = await write('solved_example', { problem: `Average of 10 and 20? ${stamp}`, steps: ['Add them: 30.', 'Divide by 2: 15.'], fadeStep: 1, fadeAnswer: '15', whyPrompt: 'Why divide by 2?', order: 1 });
    check('nothing unapproved is shown', (await sget(`/v1/content/topics/${lt}/lesson`)).json.status === 'in_preparation');
    for (const x of [n1, n2, n3, e1]) await ok(x.id);
    r = await sget(`/v1/content/topics/${lt}/lesson`);
    const parts = r.json.chunks ?? [];
    check('the lesson: chunks in order, recall after two, formula card, solved example', r.json.status === 'published' && parts.map((x) => x.kind).join() === 'concept,concept,check,concept,formula,example', parts.map((x) => x.kind));
    check('recall asks about the two chunks; the diagram carries its description', parts[2].recall.length === 2 && parts[3].diagram.alt === `Number line ${stamp}` && parts[3].diagram.src.startsWith('data:image/png'), [parts[2], parts[3]?.diagram?.alt]);
    check('formula card and the step to fill in arrive', parts[4].formulas[0].tex.includes('frac') && parts[5].example.fadeStep === 1 && parts[5].example.fadeAnswer === '15' && parts[5].example.whyPrompt === 'Why divide by 2?', [parts[4], parts[5]]);
    r = await sget('/v1/content/topics');
    const card = r.json.find((t) => t.id === lt);
    check('the lessons list and the roadmap show it as ready, with six parts', card.lessonStatus === 'published' && card.chunksTotal === 6 && (await sget('/v1/roadmap')).json.topics.find((t) => t.id === lt).lessonStatus === 'published', card);
    const prog = (chunkOrder, completed = false) => call(`/v1/content/topics/${lt}/progress`, { method: 'POST', cookie: cookieNow, body: { chunkOrder, completed } });
    check('reading progress covers every part and no more', (await prog(5, true)).status === 200 && (await prog(6)).status === 400);
    r = await call(`/api/content/topics/${lt}/lesson`, { token: ADMIN });
    check('older screens can still read it', r.json.ready === true && r.json.chunks.length === 6 && r.json.chunks[0].blocks[0].type === 'p', r.json);

    await act(n1.id, 'revise', AUTHOR);
    await S(`/items/${n1.id}`, AUTHOR, 'PUT', { data: noteData(1, { heading: `Better idea ${stamp}` }) });
    await act(n1.id, 'submit', AUTHOR);
    check('students keep the approved version while a new one is in review', (await sget(`/v1/content/topics/${lt}/lesson`)).json.chunks[0].title === `Idea 1 ${stamp}`);
    await ok(n1.id);
    check('and see the new one once approved', (await sget(`/v1/content/topics/${lt}/lesson`)).json.chunks[0].title === `Better idea ${stamp}`);
    await act(n3.id, 'withdraw', REVIEWER, { note: 'Redo the picture' });
    check('withdrawing a chunk removes it from the lesson', (await sget(`/v1/content/topics/${lt}/lesson`)).json.chunks.map((x) => x.kind).join() === 'concept,concept,check,formula,example');
    await act(n1.id, 'withdraw', REVIEWER, { note: 'x again' }); await act(n2.id, 'withdraw', REVIEWER, { note: 'x again' });
    check('with no concept chunk the topic goes back to "in preparation"', (await sget(`/v1/content/topics/${lt}/lesson`)).json.status === 'in_preparation');
    r = await sget('/v1/content/topics/percentages/lesson');
    check('the older sample lessons are untouched', r.json.status === 'published' && r.json.chunks.length === 5 && r.json.chunks.every((x) => !x.recall), r.json.chunks?.map((x) => x.kind));
  } finally {
    cleanup();
  }
  const left = [psql('author-editing-service-db', 'author_editing_db', `select count(*) from content_items where data::text like '%${stamp}%'`), psql('quizpractice-service-db', 'quizpractice_db', `select count(*) from questions where stem like '%${stamp}%'`),
    psql('content-service-db', 'content_db', `select count(*) from lesson_items where data::text like '%${stamp}%'`)].join('/');
  check('everything made by the test is gone', left === '0/0/0', left);
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
