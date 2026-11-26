'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clockText, mergeAnswers, reviewSummary, secondsLeft, stillWaiting, type OptionKey, type TestAnswer, type TestChange, type TestQuestion, type TestSaveReply, type TestView } from '@nebriqo/shared';
import { api, ApiFailure, newKey } from '@/lib/api';
import { Banner, Button, Card, cls } from './ui';
import { Icon } from './Icon';
import { Modal } from './Modal';

const HEARTBEAT_MS = 15_000, RETRY_MS = 5_000, CLOCK_OFF_MS = 120_000;

type Held = { stage: number; index: number; waiting: Record<string, TestChange> };
const read = (key: string): Held | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, v: Held) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked: answers are still sent at once */ } };
/** One id for this tab: it survives a refresh, and a second tab or phone counts as another device. */
function deviceId() {
  try {
    let id = sessionStorage.getItem('nbq.test.device');
    if (!id) { id = newKey(); sessionStorage.setItem('nbq.test.device', id); }
    return id;
  } catch { return newKey(); }
}

/**
 * The exam screen. The server keeps the clock. Every answer is saved at once; without a connection it waits on the phone and is
 * sent later. A refresh brings everything back; only one device can write at a time; the part ends by itself when time is over.
 */
export function TestRunner({ initial }: { initial: TestView }) {
  const router = useRouter();
  const key = `nbq.test.${initial.id}`;
  const [view, setView] = useState(initial);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, TestAnswer>>(() => mergeAnswers(initial.part?.answers ?? [], {}));
  const [waitingCount, setWaitingCount] = useState(0);
  const [offline, setOffline] = useState(false);
  const [elsewhere, setElsewhere] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [clockOff, setClockOff] = useState(0);
  const [welcome, setWelcome] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const device = useRef('');
  const waiting = useRef<Record<string, TestChange>>({});
  const waitingStage = useRef(initial.part?.stage ?? 1);      // the part the waiting changes belong to
  const confirmed = useRef<Record<string, Pick<TestAnswer, 'optionKey' | 'flagged'>>>(Object.fromEntries((initial.part?.answers ?? []).map((a) => [a.questionId, a])));
  /** Has this question an answer or flag the server does not have yet? (Time spent alone does not count.) */
  const unsent = (id: string) => {
    const w = waiting.current[id], c = confirmed.current[id];
    return !!w && (w.optionKey !== (c?.optionKey ?? null) || w.flagged !== (c?.flagged ?? false));
  };
  const elsewhereRef = useRef(elsewhere); elsewhereRef.current = elsewhere;
  const answersRef = useRef(answers); answersRef.current = answers;
  const viewRef = useRef(view); viewRef.current = view;
  const indexRef = useRef(index); indexRef.current = index;
  const clock = useRef({ server: Date.parse(initial.serverNow), perf: 0 });
  const shown = useRef({ since: 0, spent: {} as Record<string, number> });
  const sending = useRef<Promise<boolean> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const part = view.part;
  const q: TestQuestion | undefined = part?.questions[index];
  const timeUp = left === 0;

  // The server's time, carried forward by a clock that changing the phone's time cannot move.
  const serverNow = () => clock.current.server + (performance.now() - clock.current.perf);
  const sync = (iso: string) => {
    clock.current = { server: Date.parse(iso), perf: performance.now() };
    setClockOff(Math.abs(Date.now() - Date.parse(iso)) > CLOCK_OFF_MS ? Math.round(Math.abs(Date.now() - Date.parse(iso)) / 60_000) : 0);
  };
  const keep = () => {
    write(key, { stage: waitingStage.current, index: indexRef.current, waiting: waiting.current });
    setWaitingCount(Object.keys(waiting.current).filter(unsent).length);
  };

  // Sends what is waiting (or just says "still here"). True when nothing is left waiting.
  const flush = useCallback((): Promise<boolean> => {
    sending.current ??= (async () => {
      try {
        for (;;) {
          const sent = Object.values(waiting.current);
          const reply = await api<TestSaveReply>('/v1/baseline/answers', { method: 'PUT', body: { deviceId: device.current, stage: waitingStage.current, changes: sent } });
          sync(reply.serverNow);
          setOffline(false); setElsewhere(false);
          for (const c of sent) if (reply.saved.includes(c.questionId)) confirmed.current[c.questionId] = { optionKey: c.optionKey, flagged: c.flagged };
          waiting.current = stillWaiting(waiting.current, sent, reply);
          if (reply.saved.length) setSavedAt(performance.now());
          keep();
          if (!Object.keys(waiting.current).length) return true;
          // Something was added while this was on its way: send that too. Stop if the server took no notice of what was sent.
          if (sent.length && !reply.saved.length && !reply.rejected.length) return false;
        }
      } catch (e) {
        if (e instanceof ApiFailure && e.code === 'other_device') setElsewhere(true);
        else if (e instanceof ApiFailure && e.code === 'part_not_found') { waiting.current = {}; keep(); return true; }
        else if (e instanceof ApiFailure && (e.status === 0 || e.status >= 500 || e.status === 429)) setOffline(true);
        else setError(e instanceof ApiFailure ? e.message : 'Your answer is not saved yet. We will keep trying.');
        return false;
      } finally { sending.current = null; }
    })();
    return sending.current;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Takes the server's view of the test: after loading, a part ending, or another device letting go. */
  const adopt = useCallback((next: TestView, first = false) => {
    sync(next.serverNow);
    if (next.status === 'finished') { try { localStorage.removeItem(key); } catch { /* ignore */ } router.replace('/baseline/result'); return; }
    const held = read(key);
    const samePart = !!next.part && held?.stage === next.part.stage;
    if (next.part) {
      if (waitingStage.current !== next.part.stage) { waiting.current = {}; waitingStage.current = next.part.stage; }
      confirmed.current = Object.fromEntries(next.part.answers.map((a) => [a.questionId, a]));
      const merged = mergeAnswers(next.part.answers, waiting.current);
      setAnswers(merged); answersRef.current = merged;
      if (first || next.part.stage !== viewRef.current.part?.stage) {
        const resume = samePart ? Math.min(held!.index, next.part.questions.length - 1) : Math.max(0, next.part.questions.findIndex((x) => !merged[x.id]?.optionKey));
        setIndex(resume); indexRef.current = resume;
        shown.current = { since: performance.now(), spent: Object.fromEntries(Object.values(merged).map((a) => [a.questionId, a.seconds])) };
        setLeft(secondsLeft(next.part.deadlineAt, Date.parse(next.serverNow)));
        if (first && (Object.keys(merged).length > 0 || (samePart && held!.index > 0))) setWelcome(true);
      }
    } else { setLeft(null); setSheet(false); }
    setView(next); viewRef.current = next;
    setElsewhere(next.otherDevice);
  }, [key, router]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async (first = false) => {
    // Only a successful save says the connection is back (see flush): reading alone must not slow the retries down.
    try { adopt(await api<TestView>(`/v1/baseline/attempt?deviceId=${encodeURIComponent(device.current)}`), first); setReady(true); }
    catch (e) { if (e instanceof ApiFailure && (e.status === 0 || e.status >= 500)) setOffline(true); else setError(e instanceof ApiFailure ? e.message : 'The test could not be opened.'); }
  }, [adopt]);

  // On opening: bring back anything this phone was still holding, send it, then take the server's view.
  useEffect(() => {
    device.current = deviceId();
    window.scrollTo({ top: 0 });                  // the clock must be in sight when the test opens
    clock.current.perf = performance.now();
    shown.current.since = performance.now();
    const held = read(key);
    if (held && Object.keys(held.waiting ?? {}).length) { waiting.current = held.waiting; waitingStage.current = held.stage; }
    void (async () => { if (Object.keys(waiting.current).length) await flush(); await refresh(true); keep(); })();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Time spent on the question in front of the student (only while the page is visible; `leaving` counts the time up to hiding it).
  const countTime = (leaving = false) => {
    const cur = viewRef.current.part?.questions[indexRef.current];
    const now = performance.now();
    if (cur && (leaving || document.visibilityState === 'visible')) shown.current.spent[cur.id] = (shown.current.spent[cur.id] ?? 0) + (now - shown.current.since) / 1000;
    shown.current.since = now;
    return cur;
  };

  /** Records the current question's answer, flag and time, to be saved. */
  const record = useCallback((patch: Partial<Pick<TestAnswer, 'optionKey' | 'flagged'>> = {}) => {
    const p = viewRef.current.part;
    if (!p || secondsLeft(p.deadlineAt, serverNow()) === 0) return;
    const cur = countTime();
    if (!cur) return;
    const before = answersRef.current[cur.id] ?? { questionId: cur.id, optionKey: null, flagged: false, seconds: 0 };
    waitingStage.current = p.stage;
    const next = { ...before, ...patch, seconds: Math.min(p.secondsAllowed, Math.round(shown.current.spent[cur.id] ?? 0)) };
    const all = { ...answersRef.current, [cur.id]: next };
    setAnswers(all); answersRef.current = all;
    waiting.current = { ...waiting.current, [cur.id]: { ...next, at: Math.round(serverNow()) } };
    keep();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The clock, the heartbeat, retries and coming back online.
  useEffect(() => {
    if (!part) return;
    const tick = setInterval(() => setLeft(secondsLeft(part.deadlineAt, serverNow())), 500);
    return () => clearInterval(tick);
  }, [part?.stage, part?.deadlineAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const beat = setInterval(() => {
      const p = viewRef.current.part;
      if (elsewhereRef.current || (!p && !Object.keys(waiting.current).length)) return;
      if (p && answersRef.current[p.questions[indexRef.current]?.id ?? '']) record();
      void flush();
    }, offline ? RETRY_MS : HEARTBEAT_MS);
    const online = () => void flush().then(() => refresh());
    const gone = () => setOffline(true);
    const visibility = () => { if (document.visibilityState === 'visible') { shown.current.since = performance.now(); void flush().then(() => refresh()); } else { countTime(true); } };
    window.addEventListener('online', online);
    window.addEventListener('offline', gone);
    document.addEventListener('visibilitychange', visibility);
    return () => { clearInterval(beat); window.removeEventListener('online', online); window.removeEventListener('offline', gone); document.removeEventListener('visibilitychange', visibility); };
  }, [offline, flush, refresh, record]); // eslint-disable-line react-hooks/exhaustive-deps

  // When the time is over: send what was answered, then ask until the server has closed the part.
  useEffect(() => {
    if (!timeUp || !part) return;
    setSheet(false);
    let stop = false;
    const ask = async () => { if (stop) return; await flush(); await refresh(); if (!stop) timer = setTimeout(ask, RETRY_MS); };
    let timer = setTimeout(ask, 3500);
    return () => { stop = true; clearTimeout(timer); };
  }, [timeUp, part?.stage]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (ready) { heading.current?.focus(); window.scrollTo({ top: 0 }); } }, [index, view.part?.stage]); // eslint-disable-line react-hooks/exhaustive-deps

  function go(to: number) {
    if (!part || to < 0 || to >= part.questions.length || to === index) return;
    record();                                   // keeps the time spent on the question being left
    setIndex(to); indexRef.current = to; setWelcome(false); keep();
    shown.current.since = performance.now();
    void flush();
  }
  const choose = (optionKey: OptionKey) => { record({ optionKey }); void flush(); };
  const flag = () => { if (!q) return; record({ flagged: !answers[q.id]?.flagged }); void flush(); };

  async function post(path: string) {
    setBusy(true); setError(null);
    try { adopt(await api<TestView>(path, { body: { deviceId: device.current } })); setReady(true); return true; }
    catch (e) {
      if (e instanceof ApiFailure && e.code === 'other_device') setElsewhere(true);
      else setError(e instanceof ApiFailure ? e.message : 'That did not work. Please try again.');
      return false;
    } finally { setBusy(false); }
  }
  async function submit() {
    record();
    setBusy(true); setError(null);
    const sent = await flush();
    setBusy(false);
    if (!sent) { setError('Your latest answers have not reached us yet. They are saved on this phone. Submit when you are connected; the part also ends by itself when its time is over.'); return; }
    if (await post(`/v1/baseline/parts/${part!.stage}/submit`)) setSheet(false);
  }
  const startNext = async () => { await flush(); await post(`/v1/baseline/parts/${view.next!.stage}/start`); };
  async function takeOver() { if (await post('/v1/baseline/take')) { setElsewhere(false); void flush(); } }

  const banners = (
    <>
      {offline && <Banner kind="off" title="Connection lost. Your test continues.">{waitingCount > 0 ? `${waitingCount} answer${waitingCount === 1 ? ' is' : 's are'} saved on this phone and will be sent when you reconnect. ` : 'Your answers will be saved on this phone and sent when you reconnect. '}The timer follows NEBRIQO’s clock.</Banner>}
      {elsewhere && <Banner kind="warn" title="This test is open on another device" action={<Button variant="secondary" loading={busy} onClick={() => void takeOver()}>Continue on this phone</Button>}>Answers are only saved from one device at a time.</Banner>}
      {clockOff > 0 && <Banner kind="warn" title={`Your phone’s clock is ${clockOff} minute${clockOff === 1 ? '' : 's'} off`}>That is fine. The timer follows NEBRIQO’s clock, not your phone’s.</Banner>}
      {error && !sheet && <Banner kind="err" title="Something went wrong">{error}</Banner>}
    </>
  );

  if (view.status === 'between_parts' && view.next) {
    return (
      <div className="flex flex-col gap-4">
        {banners}
        <h1 className="m-0 text-[24px] font-bold">{view.closed?.byTime ? `Time is up for part ${view.closed.stage}` : `Part ${view.closed?.stage} is done`}</h1>
        {view.closed?.byTime && <p className="m-0 text-slate">The answers you gave in time have been saved.</p>}
        <Card className="flex flex-col gap-2">
          <h2 className="m-0 text-lg font-semibold">Part {view.next.stage} of {view.parts}: {view.next.title}</h2>
          <p className="m-0 text-[15px]">{view.next.questions} questions, {view.next.minutes} minutes. Its timer starts when you press the button, so take a short break first if you need one.</p>
        </Card>
        {waitingCount > 0 && <Banner kind="warn" title="Some answers are still on this phone">Connect before starting the next part, or they cannot be counted.</Banner>}
        <Button full loading={busy} icon="arrow" disabled={!ready || waitingCount > 0} onClick={() => void startNext()}>{`Start part ${view.next.stage}`}</Button>
      </div>
    );
  }
  if (!part || !q) return <div className="flex flex-col gap-4">{banners}<p role="status" className="m-0 text-slate">Opening your test…</p></div>;

  const answer = answers[q.id];
  const pending = unsent(q.id);
  const ago = savedAt === null ? null : Math.max(0, Math.round((performance.now() - savedAt) / 1000));
  const sectionQs = part.questions.filter((x) => x.section === q.section);
  const summary = reviewSummary(part.questions, answers);
  const jump = (no: number) => { setSheet(false); go(no - 1); };
  const numbers = (list: number[]) => (list.length ? (
    <span className="flex flex-wrap justify-end gap-1">{list.map((n) => <button key={n} type="button" onClick={() => jump(n)} className="min-h-8 min-w-8 rounded-md px-1 font-semibold text-violet underline">{n}</button>)}</span>
  ) : <span className="text-slate">None</span>);
  const locked = timeUp || elsewhere || !ready;

  return (
    <div className="flex flex-col gap-4">
      {/* The clock stays in sight, however far a long passage or table has been scrolled. */}
      <div className="sticky top-[61px] z-10 -mx-4 -mt-4 flex items-start justify-between gap-3 bg-white px-4 py-3">
        <div>
          <p className="m-0 text-[17px] font-bold">Baseline · Part {part.stage} of {view.parts}</p>
          <p className="m-0 text-[13px] text-slate">{part.title}</p>
        </div>
        <span role="timer" aria-label="Time left" className={cls('inline-flex flex-none items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[17px] font-bold tabular-nums', left !== null && left <= 120 ? 'bg-warn-bg text-warn' : 'bg-[#F1F5F9] text-ink')}>
          <Icon name="clock" size={17} />{left === null ? '–:–' : clockText(left)}
        </span>
      </div>
      <p role="status" className="sr-only">{left === 300 ? '5 minutes left' : left === 60 ? '1 minute left' : ''}</p>

      {welcome && !timeUp && !elsewhere && <Banner kind="ok" title="Welcome back. Your answers are all here.">You left at question {index + 1}. The timer kept running on our side: {clockText(left ?? 0)} left.</Banner>}
      {timeUp && <Banner kind="warn" title="Time is up for this part">{offline || waitingCount > 0 ? 'Answers saved on this phone will be sent as soon as you are connected. Keep this page open.' : 'Saving your answers…'}</Banner>}
      {banners}

      {q.context && (
        <Card className="flex flex-col gap-2">
          {q.context.title && <h2 className="m-0 text-[15px] font-semibold">{q.context.title}</h2>}
          {q.context.text && <p className="m-0 whitespace-pre-line text-[15px]">{q.context.text}</p>}
          {q.context.table && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[15px]">
                <thead><tr>{q.context.table.head.map((h) => <th key={h} scope="col" className="border border-line bg-[#F8FAFC] px-2 py-1.5 text-left">{h}</th>)}</tr></thead>
                <tbody>{q.context.table.rows.map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j} className="border border-line px-2 py-1.5 tabular-nums">{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <div>
        <p className="m-0 text-[14px] text-slate">Question {index + 1}</p>
        <h1 ref={heading} tabIndex={-1} className="m-0 mt-1 whitespace-pre-line text-[19px] font-medium leading-snug outline-none">{q.stem}</h1>
      </div>
      <div role="radiogroup" aria-label="Choose one answer" className="flex flex-col gap-2">
        {q.options.map((o) => {
          const on = answer?.optionKey === o.key;
          return (
            <button key={o.key} type="button" role="radio" aria-checked={on} disabled={locked} onClick={() => choose(o.key)}
              className={cls('flex min-h-14 w-full items-center gap-3 rounded-[12px] border-[1.5px] px-4 py-3 text-left text-[17px] disabled:cursor-default', on ? 'border-violet bg-lav' : 'border-line bg-white hover:border-violet')}>
              <span className={cls('flex h-8 w-8 flex-none items-center justify-center rounded-full border text-[14px] font-bold', on ? 'border-violet text-ink' : 'border-control text-ink')}>{o.key}</span>
              <span className="min-w-0 break-words">{o.text}</span>
            </button>
          );
        })}
      </div>

      <div className="flex min-h-11 items-center justify-between gap-3">
        <p role="status" className={cls('m-0 inline-flex items-center gap-1.5 text-[14px]', pending ? 'text-slate' : 'text-ok')}>
          {answer?.optionKey ? (pending ? (offline ? 'Saved on this phone' : 'Saving…') : <><Icon name="check" size={16} strokeWidth={2.4} />Saved{ago !== null && ago > 1 ? ` ${ago < 60 ? `${ago} seconds` : 'over a minute'} ago` : ''}</>) : ''}
        </p>
        <button type="button" aria-pressed={!!answer?.flagged} disabled={locked} onClick={flag} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-violet">
          <Icon name="flag" size={17} />{answer?.flagged ? 'Remove flag' : 'Flag for review'}
        </button>
      </div>

      <nav aria-label={`Questions in ${q.sectionName}`} className="flex flex-col gap-2">
        <p className="m-0 text-[13px] text-slate">{q.sectionName}</p>
        <ol className="m-0 grid list-none grid-cols-6 gap-2 p-0">
          {sectionQs.map((x) => {
            const a = answers[x.id], here = x.id === q.id;
            return (
              <li key={x.id}>
                <button type="button" onClick={() => go(x.no - 1)} aria-current={here ? 'true' : undefined}
                  aria-label={`Question ${x.no}${a?.optionKey ? ', answered' : ', not answered'}${a?.flagged ? ', flagged' : ''}`}
                  className={cls('relative flex min-h-11 w-full items-center justify-center rounded-[10px] border text-[15px] font-bold', a?.optionKey ? 'border-violet bg-violet text-white' : 'border-[#7C8BA1] bg-white text-ink', here && '!border-2 !border-ink')}>
                  {x.no}
                  {a?.flagged && <span aria-hidden="true" className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-amber" />}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="flex gap-2">
        <Button variant="secondary" disabled={index === 0} onClick={() => go(index - 1)}>Previous</Button>
        {index < part.questions.length - 1
          ? <Button full onClick={() => go(index + 1)}>Next</Button>
          : <Button full disabled={timeUp} onClick={() => { record(); setError(null); setSheet(true); }}>Review and submit</Button>}
      </div>
      {index < part.questions.length - 1 && <Button full variant="ghost" disabled={timeUp} onClick={() => { record(); setError(null); setSheet(true); }}>Review and submit</Button>}

      {sheet && (
        <Modal sheet labelledBy="submit-title" onClose={() => setSheet(false)}>
          <div className="flex max-h-[90dvh] flex-col gap-3 overflow-y-auto rounded-t-[20px] bg-white p-5 md:rounded-[20px]">
            <h2 id="submit-title" className="m-0 text-xl font-bold">Submit this part?</h2>
            <dl className="m-0 flex flex-col gap-2 rounded-[12px] border border-line p-3 text-[15px]">
              <div className="flex justify-between gap-3"><dt>Answered</dt><dd className="m-0 text-slate">{summary.answered} of {summary.total}</dd></div>
              <div className="flex items-start justify-between gap-3"><dt className="flex-none">Not answered</dt><dd className="m-0">{numbers(summary.unanswered)}</dd></div>
              <div className="flex items-start justify-between gap-3"><dt className="flex-none">Flagged for review</dt><dd className="m-0">{numbers(summary.flagged)}</dd></div>
            </dl>
            <p className="m-0 text-[14px] text-slate">You cannot change answers after you submit. Time left: {clockText(left ?? 0)}.</p>
            {error && <Banner kind="err" title="Not submitted yet">{error}</Banner>}
            <Button full variant="secondary" onClick={() => setSheet(false)}>Back to questions</Button>
            <Button full loading={busy} disabled={elsewhere} onClick={() => void submit()}>Submit</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
