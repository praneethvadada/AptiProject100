// R-04: pace stages Learning -> Steady (x1.5) -> Test pace (x1.0) -> Exam ready (x0.8), per student per topic.
// A student moves up on their own at 80% or better over 20 questions answered at the current stage (the settings
// say how many and how well). A trainer can set the stage by hand, with a reason.
const { STAGES, stageIndex } = require('./config');

const FIRST = STAGES[0].key;
const LAST = STAGES[STAGES.length - 1].key;
const label = (key) => STAGES[stageIndex(key)].label;
// "Steady pace", "Test pace", "Exam-ready pace": the label as it reads in a sentence.
const phrase = (key) => (key === 'test' ? 'Test pace' : key === 'exam_ready' ? 'Exam-ready pace' : `${label(key)} pace`);
const multiplierOf = (key, s) => s.pace.multipliers[key];
const limitSeconds = (targetSeconds, key, s) => Math.round(targetSeconds * multiplierOf(key, s));

// answers: correctness of the answers given at the current stage since the student entered it, newest first.
// Looks at the latest `window` of them, and only moves up when there are that many.
function nextStage({ stage, answers }, s) {
  const { accuracy, window } = s.pace.advance;
  const recent = answers.slice(0, window);
  const have = recent.length;
  const correct = recent.filter(Boolean).length;
  const acc = have ? correct / have : 0;
  const advance = stage !== LAST && have >= window && acc >= accuracy;
  return { advance, to: advance ? STAGES[stageIndex(stage) + 1].key : stage, have, accuracy: acc };
}

// What the student sees: where they are and how far they are from the next stage.
function progressToNext({ stage, answers }, s) {
  const { accuracy, window } = s.pace.advance;
  const recent = answers.slice(0, window);
  return {
    next: stage === LAST ? null : STAGES[stageIndex(stage) + 1].key,
    answered: recent.length, needed: window,
    accuracyPercent: recent.length ? Math.round((recent.filter(Boolean).length / recent.length) * 100) : 0, accuracyNeededPercent: Math.round(accuracy * 100),
  };
}

const isStage = (key) => STAGES.some((x) => x.key === key);

module.exports = { FIRST, LAST, label, phrase, multiplierOf, limitSeconds, nextStage, progressToNext, isStage };
