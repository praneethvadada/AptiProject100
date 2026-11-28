'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { firstUnanswered, markOnPhone, sendOutcome, timerState, withWaiting, type AnswerFeedback, type OptionKey, type PracticeResult, type SessionPack } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { flush, hold, saveSession, savedSession, updateSaved, waiting } from '@/lib/outbox';
import { useStudent, useWaiting } from './Offline';
import { Banner, Button, ButtonLink, Card, cls } from './ui';
import { Icon } from './Icon';
import { ReportProblem } from './ReportProblem';

const LEVEL_WORD: Record<number, string> = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
// Longer than this and the connection is treated as gone: the answer is kept on the phone and sent later.
const ANSWER_TIMEOUT = 8_000;
const NOT_KEPT = 'Your answer could not be sent, and this phone could not keep it. Check your connection and try again.';
/** Worth keeping and sending later: no connection, a slow one, or a service that is briefly unwell. */
const later = (e: unknown) => e instanceof ApiFailure && ['offline', 'retry'].includes(sendOutcome(e.status, e.code)) && e.status !== 401;

/**
 * One question at a time: choose, say how sure you are, then see why. Answers are saved one by one, so closing the page loses nothing.
 * Without a connection the phone marks them itself and sends them later (wireframe L7-S3). On the saved-practice page `onLeave` goes back to the list.
 */
export function PracticeRunner({ initial, onLeave }: { initial: SessionPack; onLeave?: () => void }) {
  const router = useRouter();
  const userId = useStudent();
  const { ops } = useWaiting();
  const { session, questions, topic, key } = initial;
  const startAt = firstUnanswered(questions.map((q) => q.id), initial.answers);
  const [index, setIndex] = useState(startAt === -1 ? questions.length : startAt);
  const [chosen, setChosen] = useState<OptionKey | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [hint, setHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const shownAt = useRef(Date.now());
  // Answers known to this screen (sent or waiting), and whether the finish itself is waiting on the phone.
  const answers = useRef(initial.answers);
  const [keptFinish, setKeptFinish] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const q = questions[index];
  const limit = q?.limitSeconds ?? null;
  const oneTopic = session.kind === 'topic';
  const back = oneTopic ? `/practice/${topic.id}` : session.kind === 'warmup' ? '/home' : '/review';
  const isRight = (questionId: string, chosenKey: OptionKey) => key[questionId]?.correctKey === chosenKey;

  // Keep this session on the phone, and take account of answers still waiting to be sent.
  useEffect(() => {
    const kept = savedSession(userId, session.id)?.pack;
    const mine = withWaiting({ ...initial, answers: [...initial.answers] }, waiting(userId), isRight);
    const have = new Set(mine.answers.map((a) => a.questionId));
    answers.current = [...mine.answers, ...(kept?.answers.filter((a) => !have.has(a.questionId)) ?? [])];
    saveSession(userId, { ...initial, answers: answers.current });
    if (waiting(userId).some((o) => o.type === 'finish' && o.sessionId === session.id)) setKeptFinish(true);
    const at = firstUnanswered(questions.map((q) => q.id), answers.current);
    setIndex(at === -1 ? questions.length : at);
    // Once, when the session opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The clock runs only while a question is waiting for an answer.
  useEffect(() => {
    shownAt.current = Date.now(); setElapsed(0);
    heading.current?.focus();
    window.scrollTo({ top: 0 });
  }, [index]);
  useEffect(() => {
    if (feedback || !q) return;
    const t = setInterval(() => setElapsed(Math.round((Date.now() - shownAt.current) / 1000)), 500);
    return () => clearInterval(t);
  }, [feedback, q, index]);

  const remember = (questionId: string, optionKey: OptionKey, sure: boolean, seconds: number) => {
    answers.current = [...answers.current.filter((a) => a.questionId !== questionId), { questionId, optionKey, correct: isRight(questionId, optionKey), sure, seconds }];
    updateSaved(userId, session.id, (p) => ({ ...p, answers: answers.current }));
  };
  const hasWaiting = () => waiting(userId).some((o) => (o.type === 'answer' || o.type === 'finish') && o.sessionId === session.id);

  const answer = useCallback(async (sure: boolean) => {
    if (!q || !chosen) return;
    setBusy(true); setError(null);
    const seconds = Math.min(3600, Math.max(0, Math.round((Date.now() - shownAt.current) / 1000)));
    const body = { questionId: q.id, optionKey: chosen, sure, seconds };
    const keep = () => {
      const k = key[q.id];
      if (!k || !hold(userId, { type: 'answer', sessionId: session.id, body: { ...body, answeredAt: new Date().toISOString() } })) return setError(NOT_KEPT);
      remember(q.id, chosen, sure, seconds);
      setFeedback(markOnPhone(k, chosen, seconds, q.limitSeconds, answers.current.length, questions.length));
      setElapsed(seconds);
      void flush(userId);
    };
    try {
      // Earlier answers still waiting go first, so this one joins the queue behind them.
      if (!navigator.onLine || hasWaiting()) return keep();
      const fb = await api<AnswerFeedback>(`/v1/practice/sessions/${session.id}/answers`, { body, timeoutMs: ANSWER_TIMEOUT });
      remember(q.id, chosen, sure, seconds);
      setFeedback(fb);
      setElapsed(seconds);
    } catch (e) {
      if (later(e)) keep();
      // Answered already (for example in another tab): move on to the next one.
      else if (e instanceof ApiFailure && e.code === 'already_answered') { setChosen(null); setIndex((i) => i + 1); }
      else if (e instanceof ApiFailure && e.code === 'session_completed') router.replace(`/practice/results/${session.id}`);
      else setError(e instanceof ApiFailure ? e.message : 'Your answer was not saved. Please try again.');
    } finally { setBusy(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, chosen, session.id, userId, router]);

  async function finish() {
    setBusy(true); setError(null);
    const done = () => updateSaved(userId, session.id, (p) => ({ ...p, session: { ...p.session, completed: true } }));
    const keep = () => {
      if (!hold(userId, { type: 'finish', sessionId: session.id })) { setError(NOT_KEPT); return; }
      done(); setKeptFinish(true); window.scrollTo({ top: 0 });
      void flush(userId);
    };
    try {
      if (!navigator.onLine || hasWaiting()) { keep(); setBusy(false); return; }
      await api<PracticeResult>(`/v1/practice/sessions/${session.id}/finish`, { method: 'POST', timeoutMs: 15_000 });
      done();
      router.push(`/practice/results/${session.id}`);
    } catch (e) {
      if (later(e)) keep();
      else setError(e instanceof ApiFailure ? e.message : 'Your results are not ready yet. Please try again.');
      setBusy(false);
    }
  }

  const next = () => { setChosen(null); setFeedback(null); setHint(false); setError(null); setIndex((i) => i + 1); };

  const unsent = ops.filter((o) => (o.type === 'answer' || o.type === 'finish') && o.sessionId === session.id);
  if (keptFinish) {
    const mine = answers.current;
    return (
      <div className="flex flex-col gap-4">
        <h1 className="m-0 text-[24px] font-bold">{mine.filter((a) => a.correct).length} of {mine.length} right</h1>
        {unsent.length
          ? <Banner kind="off" title="Saved on your phone">This practice will be sent when you are back online. Your level and full results appear then.</Banner>
          : <Banner kind="ok" title="Sent">Your answers have arrived and your progress is up to date.</Banner>}
        {unsent.length ? <Button full variant="secondary" icon="refresh" onClick={() => void flush(userId)}>Try sending now</Button>
          : <ButtonLink full href={`/practice/results/${session.id}`}>See full results</ButtonLink>}
        {onLeave ? <Button full variant={unsent.length ? 'primary' : 'secondary'} onClick={onLeave}>Back to saved practice</Button>
          : <ButtonLink full variant={unsent.length ? 'primary' : 'secondary'} href="/home">Back to home</ButtonLink>}
      </div>
    );
  }

  if (!q) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="m-0 text-[24px] font-bold">All {questions.length} questions answered</h1>
        {error && <Banner kind="err" title="Not finished yet">{error}</Banner>}
        <Button full loading={busy} icon="check" onClick={() => void finish()}>See my results</Button>
      </div>
    );
  }

  const timer = timerState(elapsed, limit);
  const last = index === questions.length - 1;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        {onLeave ? <button type="button" onClick={onLeave} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-violet"><Icon name="back" size={18} />Stop</button>
          : <Link href={back} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-violet"><Icon name="back" size={18} />Stop</Link>}
        <span role="timer" aria-live="off" className={cls('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[14px] font-semibold', timer.over ? 'bg-warn-bg text-warn' : 'bg-lav text-violet')}>
          <Icon name="clock" size={15} />{timer.text}
        </span>
      </div>
      <div>
        {/* A mixed session does not say which topic a question is from until it is answered: recognising the method is the point (LP-09). */}
        <p className="m-0 text-[13px] text-slate">{topic.code ? `${topic.code} · ` : ''}{topic.name}</p>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true"><div className="h-full rounded-full bg-violet transition-all" style={{ width: `${((index + (feedback ? 1 : 0)) / questions.length) * 100}%` }} /></div>
        <p className="m-0 mt-1 text-[13px] text-slate" aria-live="polite">Question {index + 1} of {questions.length} · {LEVEL_WORD[q.level] ?? 'Easy'}</p>
      </div>

      <Card className="flex flex-col gap-4">
        <h1 ref={heading} tabIndex={-1} className="m-0 text-[20px] font-bold outline-none">{q.stem}</h1>
        <div role="radiogroup" aria-label="Choose one answer" className="flex flex-col gap-2">
          {q.options.map((o) => {
            const isChosen = chosen === o.key;
            const right = !!feedback && o.key === feedback.correctKey;
            const wrong = !!feedback && o.key === feedback.chosenKey && !feedback.correct;
            return (
              <button key={o.key} type="button" role="radio" aria-checked={isChosen} disabled={!!feedback} onClick={() => setChosen(o.key)}
                className={cls('flex min-h-14 w-full items-center gap-3 rounded-[12px] border-[1.5px] px-4 py-3 text-left text-[17px] disabled:cursor-default',
                  right ? 'border-ok bg-ok-bg' : wrong ? 'border-err bg-err-bg' : isChosen ? 'border-violet bg-lav' : 'border-control bg-white hover:border-violet')}>
                <span className={cls('flex h-8 w-8 flex-none items-center justify-center rounded-full text-[14px] font-bold', right ? 'bg-ok text-white' : wrong ? 'bg-err text-white' : isChosen ? 'bg-violet text-white' : 'bg-[#F1F5F9] text-ink')}>
                  {right ? <Icon name="check" size={16} strokeWidth={2.6} /> : wrong ? <Icon name="x" size={16} strokeWidth={2.6} /> : o.key}
                </span>
                <span className="min-w-0 break-words">{o.text}</span>
                {right && <span className="sr-only">, the right answer</span>}{wrong && <span className="sr-only">, your answer, which is not right</span>}
              </button>
            );
          })}
        </div>
        {!feedback && q.hint && (hint
          ? <p className="m-0 rounded-lg bg-info-bg px-3 py-2 text-[15px] text-ink"><span className="font-semibold text-info">Hint: </span>{q.hint}</p>
          : <button type="button" onClick={() => setHint(true)} className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-violet"><Icon name="help" size={18} />Show a hint</button>)}
      </Card>

      <ReportProblem key={q.id} sessionId={session.id} questionId={q.id} />

      {error && <Banner kind="err" title="Something went wrong">{error}</Banner>}

      {!feedback ? (
        <div className="sticky bottom-16 z-10 flex flex-col gap-2 bg-bg/95 py-2 md:bottom-0">
          <p className="m-0 text-[14px] text-slate">{chosen ? 'How sure are you? Choose one to check your answer.' : 'Choose an answer first.'}</p>
          <div className="flex gap-2">
            <Button full disabled={!chosen} loading={busy} onClick={() => void answer(true)}>I’m sure</Button>
            <Button full variant="secondary" disabled={!chosen || busy} onClick={() => void answer(false)}>Not sure</Button>
          </div>
        </div>
      ) : (
        <>
          <div aria-live="polite" className="flex flex-col gap-3">
            <Banner kind={feedback.correct ? 'ok' : 'err'} title={feedback.correct ? 'Right' : `Not quite. The answer is ${feedback.correctKey}.`}>
              {!feedback.correct && feedback.mistake?.title && <p className="m-0"><b>The mistake:</b> {feedback.mistake.title}.</p>}
              {!feedback.correct && feedback.mistake?.why && <p className="m-0 mt-1">{feedback.mistake.why}</p>}
              {!feedback.correct && !feedback.mistake && <p className="m-0">This looks like a careless slip. Check the working below.</p>}
              {feedback.overTime && <p className="m-0 mt-1">You took longer than the {q.limitSeconds} seconds for this pace.</p>}
              {!oneTopic && q.topic && <p className="m-0 mt-1 text-[14px] text-slate">From {q.topic.code ? `${q.topic.code} ` : ''}{q.topic.name}.</p>}
            </Banner>
            {feedback.remedials.map((e) => e.type === 'opened'
              ? <Banner key={e.id} kind="warn" title="A short lesson is waiting for you">You have repeated this mistake: {e.title}. Open it from Review after this session.</Banner>
              : <Banner key={e.id} kind="ok" title="Mistake cleared">You have stopped making this one: {e.title}.</Banner>)}
            {unsent.some((o) => o.type === 'answer' && o.body.questionId === q.id) && <Banner kind="off" title="Saved on your phone">Your answer will be sent when you are back online. Keep going.</Banner>}
            {(feedback.solution || feedback.shortcut) && (
              <Card className="flex flex-col gap-2">
                {feedback.solution && <p className="m-0 text-[15px]"><span className="font-semibold">Worked solution: </span>{feedback.solution}</p>}
                {feedback.shortcut && <p className="m-0 flex items-start gap-2 text-[15px]"><Icon name="bolt" size={18} className="mt-0.5 flex-none text-violet" /><span><span className="font-semibold">Shortcut: </span>{feedback.shortcut}</span></p>}
              </Card>
            )}
          </div>
          <div className="sticky bottom-16 z-10 bg-bg/95 py-2 md:bottom-0">
            {last ? <Button full loading={busy} icon="check" onClick={() => void finish()}>See my results</Button> : <Button full icon="arrow" onClick={next}>Next question</Button>}
          </div>
        </>
      )}
    </div>
  );
}
