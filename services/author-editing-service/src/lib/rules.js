// Content studio rules (A-13, A-14, MC-01/02/03, RA-02/03). Pure functions: no database, easy to test.
const { z } = require('zod');

const LESSON_TYPES = ['concept_note', 'formula_card', 'solved_example'];   // spec section 18; published to content-service
const TYPES = ['question', 'misconception', ...LESSON_TYPES];
const STATUSES = ['draft', 'in_review', 'sent_back', 'approved', 'rejected'];
const RIGHTS = ['owned', 'licensed', 'reference_only'];      // reference-only material can never reach students
const KEYS = ['A', 'B', 'C', 'D', 'E'];
const CODE = /^[A-Z][A-Z0-9]*([_-][A-Z0-9]+)*$/;

const text = (max) => z.string().max(max).default('');

// A draft may be incomplete; these only fix the shape. validate* below say what is still missing.
const questionDraft = z.object({
  stem: text(3000),
  options: z.array(z.object({
    text: text(500), mistakeCode: z.string().max(32).nullable().default(null), careless: z.boolean().default(false), why: text(1000),
  }).strict()).min(2).max(5).default([{}, {}, {}, {}]),
  answer: z.enum(KEYS).nullable().default(null),
  solution: text(3000),
  hint: text(500),
  shortcut: text(500),
  level: z.number().int().min(1).max(3).default(1),
  targetSeconds: z.number().int().min(5).max(900).nullable().default(null),
  examTag: text(60),
  campusRelevance: z.enum(['high', 'medium', 'low']).nullable().default(null),
  pool: z.enum(['practice', 'assessment']).default('practice'),
  dataSet: text(4000),                                       // the data block of a data-interpretation question
}).strict();

const misconceptionDraft = z.object({
  code: z.string().trim().toUpperCase().max(32).default(''),
  title: text(120),
  description: text(1000),
  example: text(1000),
  remedialLesson: text(4000),
}).strict();

// ---- lesson items (spec section 18, LN-02..06) ----
const order = z.number().int().min(1).max(99).default(1);                    // place inside the topic's lesson
const conceptDraft = z.object({
  heading: text(150), text: text(3000), order,
  recallQuestion: text(300), recallAnswer: text(600),                       // asked after every two or three chunks (LN-02)
  diagram: z.object({ dataUrl: z.string().max(420_000), alt: text(200) }).strict().nullable().default(null),   // LN-06
}).strict();
const formulaDraft = z.object({ formula: text(500), meaning: text(500), example: text(600), order }).strict();   // one formula of the topic's card (LN-03)
const exampleDraft = z.object({
  problem: text(1500), steps: z.array(text(600)).max(10).default(['', '']),
  fadeStep: z.number().int().min(0).max(9).nullable().default(null), fadeAnswer: text(100),                       // the step students fill in (LN-04)
  whyPrompt: text(400), shortcut: text(400), order,                                                              // LN-05
}).strict();
const DRAFTS = { question: questionDraft, misconception: misconceptionDraft, concept_note: conceptDraft, formula_card: formulaDraft, solved_example: exampleDraft };
const parseDraft = (type, data) => DRAFTS[type].parse(data ?? {});

// A diagram must really be a small picture: the first bytes are checked, not just the label. (SVG is not accepted: it can run script.)
const IMAGE = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+=*)$/;
function isPicture(dataUrl) {
  const m = IMAGE.exec(dataUrl);
  if (!m) return false;
  const b = Buffer.from(m[2].slice(0, 24), 'base64');
  if (m[1] === 'png') return b.subarray(0, 4).toString('hex') === '89504e47';
  if (m[1] === 'jpeg') return b.subarray(0, 3).toString('hex') === 'ffd8ff';
  return b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP';
}
const balanced = (tex) => { let d = 0; for (let i = 0; i < tex.length; i++) { if (tex[i] === '\\') { i++; continue; } if (tex[i] === '{') d++; if (tex[i] === '}' && --d < 0) return false; } return d === 0; };

function validateLesson(type, d) {
  const errors = [], flags = [];
  const err = (field, message) => errors.push({ field, message });
  const flag = (code, message) => flags.push({ code, message });
  if (type === 'concept_note') {
    if (d.heading.trim().length < 3) err('heading', 'Give the chunk a heading.');
    if (d.text.trim().length < 20) err('text', 'Explain the idea (at least a sentence).');
    if (d.text.length > 1500) err('text', 'Keep a chunk short: at most 1,500 characters. Split it into two notes.');
    if (!!d.recallQuestion.trim() !== !!d.recallAnswer.trim()) err(d.recallQuestion.trim() ? 'recallAnswer' : 'recallQuestion', 'A recall question needs both the question and its answer.');
    if (d.diagram) {
      if (!isPicture(d.diagram.dataUrl)) err('diagram', 'The diagram must be a PNG, JPEG or WebP picture of at most 300 KB.');
      if (d.diagram.alt.trim().length < 3) err('diagram', 'Describe the diagram in words, for students who cannot see it.');
    }
    if (!d.recallQuestion.trim()) flag('NO_RECALL', 'No recall question. Students are asked one after every two or three chunks.');
    if (d.text.length > 700) flag('LONG_CHUNK', 'This chunk is long. Short chunks are easier to remember.');
  } else if (type === 'formula_card') {
    if (!d.formula.trim()) err('formula', 'Write the formula.');
    else if (!balanced(d.formula)) err('formula', 'The formula has unmatched braces { }.');
    if (d.meaning.trim().length < 3) err('meaning', 'Say in plain words what the formula means.');
    if (d.example.trim().length < 3) err('example', 'Give a short example.');
  } else {
    if (d.problem.trim().length < 5) err('problem', 'Write the problem.');
    if (d.steps.length < 2 || d.steps.some((s) => !s.trim())) err('steps', 'Give at least two solution steps, with no empty step.');
    if (d.fadeStep === null || d.fadeStep >= d.steps.length) err('fadeStep', 'Choose the step students fill in themselves.');
    if (!d.whyPrompt.trim()) flag('NO_WHY', 'No "why" question to make the student think about the method.');
  }
  return { errors, flags };
}

// Two options that a student would read as the same.
const sameText = (s) => String(s).trim().toLowerCase().replace(/(\d),(?=\d)/g, '$1').replace(/\s+/g, ' ');

// library: Map(code -> { title, description }) of approved mistakes. stems: normalised stems of the topic's other questions.
// errors stop submitting and approving; flags are warnings a reviewer sees first.
function validateQuestion(q, { library = new Map(), stems = new Set() } = {}) {
  const errors = [], flags = [];
  const err = (field, message) => errors.push({ field, message });
  const flag = (code, message) => flags.push({ code, message });
  if (q.stem.trim().length < 5) err('stem', 'Write the question.');
  if (q.options.length < 4 || q.options.length > 5) err('options', 'A question has four or five options.');
  const seen = new Map();
  q.options.forEach((o, i) => {
    const k = KEYS[i];
    if (!o.text.trim()) { err(`options.${i}.text`, `Option ${k} is empty.`); return; }
    const t = sameText(o.text);
    if (seen.has(t)) err(`options.${i}.text`, `Options ${seen.get(t)} and ${k} say the same thing.`);
    else seen.set(t, k);
  });
  const right = q.answer ? KEYS.indexOf(q.answer) : -1;
  if (right < 0 || right >= q.options.length) err('answer', 'Mark which option is correct.');
  q.options.forEach((o, i) => {
    const k = KEYS[i];
    if (i === right) {
      if (o.mistakeCode || o.careless) err(`options.${i}.mistakeCode`, `Option ${k} is the correct answer, so it cannot name a mistake.`);
      return;
    }
    if (right < 0) return;
    // MC-02: every wrong option names a mistake or is marked as a careless slip.
    if (o.mistakeCode && o.careless) err(`options.${i}.mistakeCode`, `Option ${k}: choose a mistake or "careless slip", not both.`);
    else if (!o.mistakeCode && !o.careless) err(`options.${i}.mistakeCode`, `Option ${k}: choose the mistake behind it, or mark it as a careless slip.`);
    else if (o.mistakeCode && !library.has(o.mistakeCode)) err(`options.${i}.mistakeCode`, `Option ${k}: the mistake ${o.mistakeCode} is not in the approved library.`);
    else if (o.mistakeCode && !o.why.trim() && !library.get(o.mistakeCode).description?.trim()) err(`options.${i}.why`, `Option ${k}: explain the mistake.`);
  });
  if (q.solution.trim().length < 5) err('solution', 'Write the worked solution: students see it after answering.');

  if (!q.hint.trim()) flag('NO_HINT', 'No hint.');
  if (right >= 0 && q.options[right]) {
    const wrong = q.options.filter((_, i) => i !== right);
    const average = wrong.reduce((n, o) => n + o.text.length, 0) / Math.max(1, wrong.length);
    if (q.options[right].text.length > 15 && q.options[right].text.length > average * 1.8) flag('LONG_ANSWER', 'The correct option is much longer than the others, which gives it away.');
    if (wrong.length && wrong.every((o) => o.careless)) flag('NO_NAMED_MISTAKE', 'No wrong option names a mistake.');
  }
  if (stems.has(sameText(q.stem))) flag('POSSIBLE_DUPLICATE', 'Another question in this topic has the same wording.');
  return { errors, flags };
}

function validateMisconception(m) {
  const errors = [];
  const err = (field, message) => errors.push({ field, message });
  if (!CODE.test(m.code)) err('code', 'Give a code in capitals, for example PCT-01 or RATIO_WRONG_PART.');
  if (m.title.trim().length < 3) err('title', 'Name the mistake.');
  if (m.description.trim().length < 10) err('description', 'Describe what the student does wrong.');
  if (m.example.trim().length < 3) err('example', 'Give an example of the mistake.');
  if (m.remedialLesson.trim().length < 10) err('remedialLesson', 'Write the short lesson that puts it right.');
  return { errors, flags: [] };
}

const validate = (type, data, ctx) => (type === 'question' ? validateQuestion(data, ctx) : type === 'misconception' ? validateMisconception(data) : validateLesson(type, data));

// What a published lesson item looks like to content-service.
const toLesson = (item) => ({ kind: item.type, topicSlug: item.topicSlug, version: item.version, position: item.data.order, data: item.data });

// Who may do what (RA-02: nobody approves their own work). Returns null when allowed, else the reason in plain words.
function refuse(action, item, user) {
  const role = user.role;
  const reviewer = role === 'content_reviewer' || role === 'admin';
  const writer = role === 'content_author' || role === 'content_reviewer' || role === 'admin';
  const own = item.createdBy === user.id;
  const mine = own || role === 'admin';
  const st = item.status;
  switch (action) {
    case 'edit':
      if (st === 'draft' || st === 'sent_back') return mine && writer ? null : 'Only the person who wrote it can change it now.';
      if (st === 'in_review') return reviewer ? null : 'It is being reviewed, so only a reviewer can change it.';
      return st === 'approved' ? 'Start a new version to change approved content.' : 'Rejected content cannot be changed.';
    case 'submit':
      if (!(st === 'draft' || st === 'sent_back')) return 'Only a draft or sent-back item can be submitted.';
      return mine && writer ? null : 'Only the person who wrote it can submit it.';
    case 'approve':
      if (!reviewer) return 'Only a reviewer can approve content.';
      if (st !== 'in_review') return 'Only an item in review can be approved.';
      if (own || item.submittedBy === user.id) return 'You cannot approve your own work. Another reviewer must approve it.';
      return null;
    case 'send_back':
    case 'reject':
      if (!reviewer) return 'Only a reviewer can do this.';
      return st === 'in_review' ? null : 'Only an item in review can be sent back or rejected.';
    case 'revise':
      if (st !== 'approved') return 'Only approved content gets a new version.';
      return writer && (mine || reviewer) ? null : 'Only the person who wrote it, or a reviewer, can start a new version.';
    case 'withdraw':
      if (!reviewer) return 'Only a reviewer can withdraw content from students.';
      return item.publishedVersion ? null : 'This is not shown to students.';
    case 'delete':
      if (st !== 'draft' || item.publishedVersion) return 'Only a draft that was never published can be deleted.';
      return mine && writer ? null : 'Only the person who wrote it can delete it.';
    default: return 'Unknown action.';
  }
}
const ACTIONS = ['edit', 'submit', 'approve', 'send_back', 'reject', 'revise', 'withdraw', 'delete'];
const allowedActions = (item, user) => ACTIONS.filter((a) => refuse(a, item, user) === null);

// What a published question looks like to quizpractice. `library` supplies the explanation when an option has none of its own.
function toPublished(item, library) {
  const q = item.data;
  const right = KEYS.indexOf(q.answer);
  return {
    version: item.version,
    topicSlug: item.topicSlug,
    stem: q.dataSet.trim() ? `${q.dataSet.trim()}\n\n${q.stem.trim()}` : q.stem.trim(),
    options: q.options.map((o, i) => ({
      key: KEYS[i], text: o.text.trim(),
      mistake: i === right || o.careless ? null : o.mistakeCode,
      why: i === right || o.careless ? (o.why.trim() || null) : (o.why.trim() || library.get(o.mistakeCode)?.description || null),
    })),
    correctKey: q.answer,
    shortcut: q.shortcut.trim() || null, hint: q.hint.trim() || null, solution: q.solution.trim() || null,
    level: q.level,
    active: q.pool === 'practice',          // assessment-pool questions are kept out of practice (IQ-06)
  };
}

module.exports = { TYPES, LESSON_TYPES, STATUSES, RIGHTS, KEYS, ACTIONS, parseDraft, validate, validateQuestion, validateMisconception, validateLesson, isPicture, refuse, allowedActions, sameText, toPublished, toLesson };
