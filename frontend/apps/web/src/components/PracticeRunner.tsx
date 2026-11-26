'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { firstUnanswered, timerState, type AnswerFeedback, type OptionKey, type PracticeResult, type PracticeSession } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { Banner, Button, Card, cls } from './ui';
import { Icon } from './Icon';

const LEVEL_WORD: Record<number, string> = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };

/** One question at a time: choose, say how sure you are, then see why. Answers are saved one by one, so closing the page loses nothing. */
export function PracticeRunner({ initial }: { initial: PracticeSession }) {
  const router = useRouter();
  const { session, questions, topic } = initial;
  const startAt = firstUnanswered(questions.map((q) => q.id), initial.answers);
  const [index, setIndex] = useState(startAt === -1 ? questions.length : startAt);
  const [chosen, setChosen] = useState<OptionKey | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [hint, setHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const shownAt = useRef(Date.now());
  const heading = useRef<HTMLHeadingElement>(null);

  const q = questions[index];
  const limit = q?.limitSeconds ?? null;
  const oneTopic = session.kind === 'topic';
  const back = oneTopic ? `/practice/${topic.id}` : '/review';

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

  const answer = useCallback(async (sure: boolean) => {
    if (!q || !chosen) return;
    setBusy(true); setError(null);
    const seconds = Math.min(3600, Math.max(0, Math.round((Date.now() - shownAt.current) / 1000)));
    try {
      setFeedback(await api<AnswerFeedback>(`/v1/practice/sessions/${session.id}/answers`, { body: { questionId: q.id, optionKey: chosen, sure, seconds } }));
      setElapsed(seconds);
    } catch (e) {
      // Answered already (for example in another tab): move on to the next one.
      if (e instanceof ApiFailure && e.code === 'already_answered') { setChosen(null); setIndex((i) => i + 1); }
      else if (e instanceof ApiFailure && e.code === 'session_completed') router.replace(`/practice/results/${session.id}`);
      else setError(e instanceof ApiFailure ? e.message : 'Your answer was not saved. Please try again.');
    } finally { setBusy(false); }
  }, [q, chosen, session.id, router]);

  async function finish() {
    setBusy(true); setError(null);
    try {
      await api<PracticeResult>(`/v1/practice/sessions/${session.id}/finish`, { method: 'POST' });
      router.push(`/practice/results/${session.id}`);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : 'Your results are not ready yet. Please try again.');
      setBusy(false);
    }
  }

  const next = () => { setChosen(null); setFeedback(null); setHint(false); setError(null); setIndex((i) => i + 1); };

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
        <Link href={back} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-violet"><Icon name="back" size={18} />Stop</Link>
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
