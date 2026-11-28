'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { bestText, clockText, listText, sendOutcome, type DrillAnswer, type DrillItem, type DrillRun } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { flush, hold } from '@/lib/outbox';
import { useStudent, useWaiting } from './Offline';
import { FRESH_DRILL, useStartDrill } from './StartDrill';
import { Banner, Button, ButtonLink, Card, cls } from './ui';
import { Icon } from './Icon';

const MAX_DIGITS = 10;

/** One run of a drill. It is played entirely on the phone, so a weak connection never slows anyone; the result is sent at the end. */
export function DrillRunner({ run }: { run: DrillRun }) {
  const userId = useStudent();
  const { ops } = useWaiting();
  const [state, setState] = useState<'checking' | 'playing' | 'sending' | 'kept' | 'done' | 'interrupted'>(run.finished ? 'done' : 'checking');
  const [done, setDone] = useState<DrillRun>(run);
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState('');
  const [correct, setCorrect] = useState(0);
  const [now, setNow] = useState(0);
  const [shown, setShown] = useState<{ right: boolean } | null>(null);      // shortcut and recognition: the answer, shown
  const [topic, setTopic] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const answers = useRef<DrillAnswer[]>([]);
  const started = useRef(0);
  const asked = useRef(0);
  const sent = useRef(false);
  const early = useRef(false);                 // a sprint ended by the student before its minute was up

  const item: DrillItem | undefined = run.items[index];
  const sprint = run.kind === 'sprint', recognition = run.kind === 'recognition', explains = run.kind === 'shortcut' || recognition;
  const left = sprint ? Math.max(0, Math.ceil((run.seconds ?? 60) - now / 1000)) : null;

  // The clock starts only when the run was opened by pressing Start; after a refresh the student chooses to start again.
  useEffect(() => {
    if (run.finished) return;
    let fresh = false;
    try { fresh = sessionStorage.getItem(FRESH_DRILL) === run.id; if (fresh) sessionStorage.removeItem(FRESH_DRILL); } catch { /* storage blocked */ }
    started.current = asked.current = performance.now();
    setState((s) => (fresh ? 'playing' : s === 'playing' ? s : 'interrupted'));
  }, [run.id, run.finished]);

  const send = useCallback(async () => {
    setState('sending'); setError(null);
    if (!answers.current.length) { setState('interrupted'); return; }
    try { setDone(await api<DrillRun>(`/v1/drills/${run.id}/finish`, { body: { answers: answers.current }, timeoutMs: 12_000 })); setState('done'); }
    catch (e) {
      // No connection: the phone keeps the answers and sends them when it can (R-16).
      if (e instanceof ApiFailure && ['offline', 'retry'].includes(sendOutcome(e.status, e.code)) && hold(userId, { type: 'drill', runId: run.id, body: { answers: answers.current } })) { setState('kept'); void flush(userId); return; }
      setError(e instanceof ApiFailure ? e.message : 'Your result is not saved yet. Try again.');
    }
  }, [run.id, userId]);
  const finish = useCallback(() => {
    if (sent.current) return;
    sent.current = true; early.current = performance.now() - started.current < (run.seconds ?? 0) * 1000 - 500;
    void send();
  }, [send, run.seconds]);

  useEffect(() => {
    if (state !== 'playing') return;
    const t = setInterval(() => setNow(performance.now() - started.current), 200);
    return () => clearInterval(t);
  }, [state]);
  useEffect(() => { if (state === 'playing' && left === 0) finish(); }, [left, state, finish]);

  const record = useCallback((a: Omit<DrillAnswer, 'n' | 'ms'>) => {
    if (!item) return false;
    answers.current.push({ n: item.n, ...a, ms: Math.round(performance.now() - asked.current) });
    const right = recognition ? a.topic === item.topic && a.step === item.step : a.value === item.answer;
    if (right) setCorrect((c) => c + 1);
    return right;
  }, [item, recognition]);

  const next = useCallback(() => {
    setShown(null); setTyped(''); setTopic(null); setStep(null);
    asked.current = performance.now();
    if (index + 1 >= run.items.length) finish(); else setIndex(index + 1);
  }, [index, run.items.length, finish]);

  const ok = useCallback(() => {
    if (state !== 'playing' || shown || !typed) return;
    const right = record({ value: Number(typed) });
    if (explains) setShown({ right }); else next();
  }, [state, shown, typed, record, explains, next]);
  const press = useCallback((k: string) => { if (!shown) setTyped((t) => (k === 'back' ? t.slice(0, -1) : (t + k).slice(0, MAX_DIGITS))); }, [shown]);

  // A real keyboard works too.
  useEffect(() => {
    if (state !== 'playing' || recognition) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') { e.preventDefault(); press('back'); }
      else if (e.key === 'Enter') { e.preventDefault(); if (shown) next(); else ok(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, recognition, press, ok, next, shown]);

  if (state === 'done' && done.result) return <Result run={done} early={early.current} />;
  if (state === 'kept') {
    const unsent = ops.some((o) => o.type === 'drill' && o.runId === run.id);
    return (
      <div className="flex flex-col gap-4">
        <h1 className="m-0 text-[28px] font-bold leading-tight">{correct} correct</h1>
        {unsent ? <Banner kind="off" title="Saved on your phone">Your result will be sent when you are back online.</Banner> : <Banner kind="ok" title="Sent">Your result has arrived.</Banner>}
        {unsent ? <Button full variant="secondary" icon="refresh" onClick={() => void flush(userId)}>Try sending now</Button> : <ButtonLink href={`/drills/${run.id}`} full variant="secondary">See the full result</ButtonLink>}
        <ButtonLink href="/home" full>Back to home</ButtonLink>
      </div>
    );
  }
  if (state === 'checking') return <p role="status" className="m-0 text-slate">Opening your drill…</p>;
  if (state === 'interrupted') return <Interrupted run={run} />;
  if (state === 'sending' || !item) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="m-0 text-[22px] font-bold">{sprint ? 'Time' : 'Done'}</h1>
        {error ? <><Banner kind="err" title="Not saved yet">{error} Your answers are kept on this page.</Banner><Button full icon="refresh" onClick={() => void send()}>Send my result</Button></>
          : <p role="status" className="m-0 text-slate">Marking your answers…</p>}
      </div>
    );
  }

  const look = run.recognitionSeconds ? Math.max(0, Math.ceil(run.recognitionSeconds - (performance.now() - asked.current) / 1000)) : 0;
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div>
        <h1 className="m-0 text-[20px] font-bold">{run.title}</h1>
        <p className="m-0 text-[14px] text-slate">{sprint ? (run.best ? `Best: ${run.best.correct} in ${run.seconds} seconds` : `${run.seconds} seconds: as many as you can`) : `Question ${index + 1} of ${run.items.length}`}</p>
      </div>
      <p role="timer" aria-label={sprint ? 'Time left' : 'Time taken'} className={cls('m-0 text-center font-bold tabular-nums text-violet', sprint ? 'text-[56px] leading-none' : 'text-[24px]')}>
        {recognition ? (shown ? ' ' : look > 0 ? `Look: ${look}` : 'Time to answer') : clockText(sprint ? left! : Math.floor(now / 1000))}
      </p>
      <p role="status" className="sr-only">{left === 10 ? '10 seconds left' : ''}</p>

      {recognition ? (
        <Recognise item={item} hidden={look === 0 && !shown} topic={topic} step={step} onTopic={setTopic} onStep={setStep} shown={shown}
          onCheck={() => { const right = record({ topic: topic!, step: step! }); setShown({ right }); }} onNext={next} last={index + 1 >= run.items.length} />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-center gap-3 py-2 text-[40px] font-bold leading-tight">
            <span>{item.prompt} =</span>
            <output aria-label="Your answer" className="min-w-[3.5ch] border-b-4 border-violet text-center tabular-nums">{typed || ' '}</output>
          </div>
          <p role="status" className="m-0 text-center text-[16px] text-slate">{correct} correct so far</p>
          {shown ? (
            <div className="flex flex-col gap-3">
              <Banner kind={shown.right ? 'ok' : 'err'} title={shown.right ? 'Right' : `The answer is ${item.answer}`}>{item.method}</Banner>
              <Button full icon="arrow" onClick={next}>{index + 1 >= run.items.length ? 'See my result' : 'Next'}</Button>
            </div>
          ) : (
            <div className="mt-auto grid grid-cols-3 gap-2" role="group" aria-label="Number keys">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'].map((k) => (
                <button key={k} type="button" onClick={() => (k === 'ok' ? ok() : press(k))} disabled={k === 'ok' && !typed} aria-label={k === 'back' ? 'Delete' : k === 'ok' ? 'OK' : undefined}
                  className="flex min-h-14 select-none items-center justify-center rounded-[14px] border border-line bg-white text-[24px] font-bold active:bg-lav disabled:text-slate">
                  {k === 'back' ? '⌫' : k === 'ok' ? 'OK' : k}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <button type="button" onClick={finish} disabled={!answers.current.length} className="min-h-11 self-center font-semibold text-violet disabled:text-slate">{sprint ? 'End sprint' : 'Stop here'}</button>
    </div>
  );
}

function Recognise({ item, hidden, topic, step, onTopic, onStep, shown, onCheck, onNext, last }: {
  item: DrillItem; hidden: boolean; topic: string | null; step: string | null; onTopic: (v: string) => void; onStep: (v: string) => void;
  shown: { right: boolean } | null; onCheck: () => void; onNext: () => void; last: boolean;
}) {
  const group = (label: string, options: { id: string; name: string }[], value: string | null, set: (v: string) => void, answer?: string) => (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-1 font-semibold">{label}</legend>
      {options.map((o) => {
        const right = !!shown && o.id === answer, wrong = !!shown && value === o.id && o.id !== answer;
        return (
          <button key={o.id} type="button" role="radio" aria-checked={value === o.id} disabled={!!shown} onClick={() => set(o.id)}
            className={cls('flex min-h-12 w-full items-center justify-between gap-2 rounded-[12px] border-[1.5px] px-3.5 py-2 text-left text-[15px] disabled:cursor-default',
              right ? 'border-ok bg-ok-bg' : wrong ? 'border-err bg-err-bg' : value === o.id ? 'border-violet bg-lav' : 'border-control bg-white')}>
            <span>{o.name}</span>{right && <><Icon name="check" size={17} className="flex-none text-ok" /><span className="sr-only">, the right answer</span></>}{wrong && <><Icon name="x" size={17} className="flex-none text-err" /><span className="sr-only">, not right</span></>}
          </button>
        );
      })}
    </fieldset>
  );
  return (
    <div className="flex flex-col gap-3">
      <Card><p className={cls('m-0 text-[18px]', hidden && 'italic text-slate')}>{hidden ? 'The question is hidden now. Answer from memory.' : item.question}</p></Card>
      <p className="m-0 text-[14px] text-slate">Do not solve it. What is it about, and how would you begin?</p>
      {group('Topic', item.topics ?? [], topic, onTopic, item.topic)}
      {group('First step', (item.steps ?? []).map((s) => ({ id: s, name: s })), step, onStep, item.step)}
      {shown ? <Button full icon="arrow" onClick={onNext}>{last ? 'See my result' : 'Next'}</Button> : <Button full disabled={!topic || !step} onClick={onCheck}>Check</Button>}
    </div>
  );
}

function Interrupted({ run }: { run: DrillRun }) {
  const { start, busy, error } = useStartDrill();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="m-0 text-[22px] font-bold">{run.title}</h1>
      <p className="m-0 text-slate">This round is not running any more. Start a new one when you are ready{run.seconds ? `: the ${run.seconds} seconds begin at once` : ''}.</p>
      {error && <Banner kind="err" title="The drill did not start">{error}</Banner>}
      <Button full loading={busy} icon="bolt" onClick={() => void start(run.kind, run.skill)}>Start</Button>
      <ButtonLink href="/drills" variant="secondary" full>Choose another drill</ButtonLink>
    </div>
  );
}

/** The finished drill (wireframe L11-S1). */
function Result({ run, early }: { run: DrillRun; early: boolean }) {
  const { start, busy, error } = useStartDrill();
  useEffect(() => { window.scrollTo({ top: 0 }); }, []);
  const r = run.result!;
  const sprint = run.kind === 'sprint', numbers = run.kind !== 'recognition';
  const missed = r.wrong.map((w) => (sprint || w.answer === null ? w.prompt : `${w.prompt} = ${w.answer}`));
  const row = (label: string, value: string) => <div className="flex items-start justify-between gap-4 py-2"><dt>{label}</dt><dd className="m-0 text-right text-slate">{value}</dd></div>;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <span className="text-amber"><Icon name="bolt" size={44} /></span>
      <h1 className="m-0 text-[28px] font-bold leading-tight">{sprint ? `${r.correct} correct${early ? '' : ` in ${run.seconds} seconds`}` : `${r.correct} of ${r.answered} right in ${r.seconds} seconds`}</h1>
      <p className="m-0 text-[16px] text-slate">{bestText(r, run.title, sprint)}</p>
      <Card><dl className="m-0 text-[16px]">
        {row('Correct', String(r.correct))}
        {row('Wrong', r.wrong.length === 0 ? 'None' : numbers ? `${r.wrong.length}: ${listText(missed)}` : String(r.wrong.length))}
        {r.medianSeconds !== null && row('Median time per answer', `${r.medianSeconds} seconds`)}
      </dl></Card>
      {sprint && r.wrong.length > 0 && <p className="m-0 text-[15px] text-slate">{listText(missed)} {r.wrong.length === 1 ? 'comes' : 'come'} first in your next sprint, and this skill gets more room in your warm-up.</p>}
      {error && <Banner kind="err" title="The drill did not start">{error}</Banner>}
      <div className="mt-auto flex flex-col gap-2">
        <Button full variant="secondary" loading={busy} onClick={() => void start(run.kind, run.skill)}>Try again</Button>
        <ButtonLink href="/home" full>Back to today’s plan</ButtonLink>
      </div>
    </div>
  );
}
