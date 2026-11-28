'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clockText, formatTimeIST, lateAnswersText, lateText, eventsStillWaiting, mergeAnswers, negativeText, nextBatch, openingView, type ScreenEvent, reviewSummary, secondsLeft, stillWaiting, type HeldChange, type OptionKey, type TestAnswer, type TestQuestion, type TestSaveReply, type TestView } from '@nebriqo/shared';
import { api, ApiFailure, newKey } from '@/lib/api';
import { deviceId, LATE_NOTE, LEAVE_EVENT } from '@/lib/device';
import { savePage } from '@/lib/offline';
import { Banner, Button, Card, cls } from './ui';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { QuestionContext } from './QuestionContext';

const HEARTBEAT_MS = 15_000, RETRY_MS = 5_000, CLOCK_OFF_MS = 120_000, SAVE_TIMEOUT_MS = 10_000;

/** What the phone keeps while a test runs, so that a refresh with no connection still shows it. */
type Held = {
  stage: number; index: number; waiting: Record<string, HeldChange>;
  view?: TestView; confirmed?: Record<string, Pick<TestAnswer, 'optionKey' | 'flagged'>>; /** Server time minus the phone's. */ offset?: number;
  /** Times the student left the screen, waiting to be sent (AS-08). */ events?: ScreenEvent[];
};
const read = (key: string): Held | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, v: Held) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked: answers are still sent at once */ } };

/**
 * The exam screen, for the baseline and for tests made by staff (wireframes L12, L15). The server keeps the clock. Every answer
 * is saved at once; without a connection it waits on the phone and is sent later. A refresh brings everything back, with or
 * without a connection; only one device can write at a time; a part ends by itself when its time is over.
 */
export function TestRunner({ initial }: { initial: TestView }) {
  const router = useRouter();
  const exam = !!initial.testId;                       // a staff test; otherwise the baseline
  const base = exam ? `/v1/tests/${initial.testId}` : '/v1/baseline';
  const resultHref = exam ? `/tests/${initial.testId}/result` : '/baseline/result';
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
  const [leaving, setLeaving] = useState(false);
  const [tooLate, setTooLate] = useState<number[]>([]);
  const [full, setFull] = useState(false);
  const [canFill, setCanFill] = useState(false);          // known only in the browser
  const [away, setAway] = useState(false);                // shown after coming back from somewhere else
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const device = useRef('');
  const waiting = useRef<Record<string, HeldChange>>({});
  const events = useRef<ScreenEvent[]>([]);
  const lastStage = useRef(initial.part?.stage ?? 1);
  const confirmed = useRef<Record<string, Pick<TestAnswer, 'optionKey' | 'flagged'>>>(Object.fromEntries((initial.part?.answers ?? []).map((a) => [a.questionId, a])));
  /** Has this question an answer or flag the server does not have yet? (Time spent alone does not count.) */
  const unsent = (id: string) => {
    const w = waiting.current[id], c = confirmed.current[id];
    return !!w && (w.optionKey !== (c?.optionKey ?? null) || w.flagged !== (c?.flagged ?? false));
  };
  const elsewhereRef = useRef(elsewhere); elsewhereRef.current = elsewhere;
  const answersRef = useRef(answers); answersRef.current = answers;
  const viewRef = useRef(view);
  const indexRef = useRef(index); indexRef.current = index;
  const clock = useRef({ server: Date.parse(initial.serverNow), perf: 0 });
  const offset = useRef<number | undefined>(undefined);
  const shown = useRef({ since: 0, spent: {} as Record<string, number> });
  const sending = useRef<Promise<boolean> | null>(null);
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const heading = useRef<HTMLHeadingElement>(null);

  const part = view.part;
  const q: TestQuestion | undefined = part?.questions[index];
  const timeUp = left === 0;

  // The server's time, carried forward by a clock that changing the phone's time cannot move.
  const serverNow = () => clock.current.server + (performance.now() - clock.current.perf);
  const sync = (iso: string) => {
    clock.current = { server: Date.parse(iso), perf: performance.now() };
    offset.current = Date.parse(iso) - Date.now();
    setClockOff(Math.abs(offset.current) > CLOCK_OFF_MS ? Math.round(Math.abs(offset.current) / 60_000) : 0);
  };
  const keep = () => {
    const v = viewRef.current;
    write(key, {
      stage: v.part?.stage ?? 1, index: indexRef.current, waiting: waiting.current, confirmed: confirmed.current, offset: offset.current, events: events.current,
      view: v.part ? { ...v, part: { ...v.part, answers: Object.values(answersRef.current) } } : v,
    });
    setWaitingCount(Object.keys(waiting.current).filter(unsent).length);
  };

  // Sends what is waiting, earliest part first (or just says "still here"). True when nothing is left waiting.
  const flush = useCallback((): Promise<boolean> => {
    sending.current ??= (async () => {
      let ended = false;
      try {
        for (;;) {
          const current = viewRef.current.part?.stage;
          const batch = nextBatch(waiting.current) ?? (current ? { stage: current, changes: [] } : events.current.length ? { stage: lastStage.current, changes: [] } : null);
          if (!batch) return true;
          const noted = exam ? events.current.slice(0, 100) : [];
          let reply: TestSaveReply;
          try { reply = await api<TestSaveReply>(`${base}/answers`, { method: 'PUT', body: { deviceId: device.current, ...(exam ? { attemptId: initial.id } : {}), stage: batch.stage, changes: batch.changes, ...(noted.length ? { events: noted } : {}) }, timeoutMs: SAVE_TIMEOUT_MS }); }
          catch (e) {
            if (!(e instanceof ApiFailure && e.code === 'part_not_found')) throw e;
            waiting.current = Object.fromEntries(Object.entries(waiting.current).filter(([, c]) => c.stage !== batch.stage)); keep();
            if (!batch.changes.length) return true; else continue;
          }
          sync(reply.serverNow);
          setOffline(false); setElsewhere(false);
          for (const c of batch.changes) if (reply.saved.includes(c.questionId)) confirmed.current[c.questionId] = { optionKey: c.optionKey, flagged: c.flagged };
          // Chosen after the end: said now, and again with the result (wireframe L15-S4).
          const late = reply.rejected.filter((r) => r.reason === 'time_up').map((r) => waiting.current[r.questionId]?.no).filter((n): n is number => !!n);
          if (late.length) setTooLate((was) => { const all = [...was, ...late]; try { sessionStorage.setItem(`${LATE_NOTE}${initial.testId ?? 'baseline'}`, JSON.stringify(all)); } catch { /* ignore */ } return all; });
          waiting.current = stillWaiting(waiting.current, batch.changes, reply);
          events.current = eventsStillWaiting(events.current, noted);
          if (reply.saved.length) setSavedAt(performance.now());
          keep();
          if (reply.partClosed && batch.stage === current) ended = true;
          if (!Object.keys(waiting.current).length) return true;
          // Something was added while this was on its way: send that too. Stop if the server took no notice of what was sent.
          if (batch.changes.length && !reply.saved.length && !reply.rejected.length) return false;
        }
      } catch (e) {
        if (e instanceof ApiFailure && e.code === 'other_device') setElsewhere(true);
        else if (e instanceof ApiFailure && (e.status === 0 || e.status >= 500 || e.status === 429)) setOffline(true);
        else setError(e instanceof ApiFailure ? e.message : 'Your answer is not saved yet. We will keep trying.');
        return false;
      } finally {
        sending.current = null;
        if (ended) setTimeout(() => void refreshRef.current(), 0);      // the part ended on the server: see what comes next
      }
    })();
    return sending.current;
  }, [key, base]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Puts a part on the screen: from the server, or from what the phone kept. */
  const show = (next: TestView, first: boolean) => {
    if (next.part) {
      const stage = next.part.stage;
      lastStage.current = stage;
      const merged = mergeAnswers(next.part.answers, Object.fromEntries(Object.entries(waiting.current).filter(([, c]) => c.stage === stage)));
      for (const k of Object.keys(merged)) { const { stage: _s, no: _n, ...a } = merged[k] as TestAnswer & Partial<HeldChange>; merged[k] = a as TestAnswer; }
      setAnswers(merged); answersRef.current = merged;
      if (first || stage !== viewRef.current.part?.stage) {
        const held = read(key);
        const samePart = held?.stage === stage;
        const resume = samePart ? Math.min(held!.index, next.part.questions.length - 1) : Math.max(0, next.part.questions.findIndex((x) => !merged[x.id]?.optionKey));
        setIndex(resume); indexRef.current = resume; setSheet(false);
        shown.current = { since: performance.now(), spent: Object.fromEntries(Object.values(merged).map((a) => [a.questionId, a.seconds])) };
        if (first && (Object.keys(merged).length > 0 || (samePart && held!.index > 0))) setWelcome(true);
      }
      setLeft(secondsLeft(next.part.deadlineAt, serverNow()));
    } else { setLeft(null); setSheet(false); }
    setView(next); viewRef.current = next;
    setElsewhere(next.otherDevice);
    keep();
  };

  /** Takes the server's view of the test: after loading, a part ending, or another device letting go. */
  const adopt = async (next: TestView, first = false) => {
    sync(next.serverNow);
    if (next.status === 'finished') {
      // Anything still on the phone is sent before it is let go of.
      if ((Object.keys(waiting.current).length || events.current.length) && !(await flush())) return;
      try { localStorage.removeItem(key); } catch { /* ignore */ }
      router.replace(resultHref); return;
    }
    if (next.part) confirmed.current = { ...confirmed.current, ...Object.fromEntries(next.part.answers.map((a) => [a.questionId, a])) };
    show(next, first);
  };

  const refresh = useCallback(async (first = false) => {
    // Only a successful save says the connection is back (see flush): reading alone must not slow the retries down.
    try { await adopt(await api<TestView>(`${base}/attempt?deviceId=${encodeURIComponent(device.current)}`, { timeoutMs: SAVE_TIMEOUT_MS }), first); setReady(true); }
    catch (e) {
      if (e instanceof ApiFailure && (e.status === 0 || e.status >= 500)) {
        setOffline(true);
        // Opened with no connection: carry on from what this phone has.
        if (first) { show(viewRef.current, true); setReady(true); }
      } else setError(e instanceof ApiFailure ? e.message : 'The test could not be opened.');
    }
  }, [base]); // eslint-disable-line react-hooks/exhaustive-deps
  refreshRef.current = () => refresh();

  // On opening: bring back anything this phone was holding, send it, then take the server's view.
  useEffect(() => {
    device.current = deviceId();
    window.scrollTo({ top: 0 });                  // the clock must be in sight when the test opens
    const held = read(key);
    // A page opened from the phone's own copy may be older than what the phone has seen since.
    const from = openingView(initial, held?.view);
    clock.current = { server: Math.max(Date.parse(from.serverNow), held?.offset !== undefined ? Date.now() + held.offset : 0), perf: performance.now() };
    offset.current = held?.offset;
    shown.current.since = performance.now();
    waiting.current = Object.fromEntries(Object.entries(held?.waiting ?? {}).map(([id, c]) => [id, { ...c, stage: c.stage ?? held!.stage, no: c.no ?? 0 }]));
    confirmed.current = { ...confirmed.current, ...(held?.confirmed ?? {}) };
    events.current = held?.events ?? [];
    indexRef.current = held?.index ?? 0;           // sending what waits must not lose the place
    setView(from); viewRef.current = from;
    if (from.part) answersRef.current = mergeAnswers(from.part.answers, {});
    void (async () => { if (Object.keys(waiting.current).length) await flush(); await refresh(true); })();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the page itself on the phone, so that a refresh with no connection still opens the test.
  useEffect(() => {
    if (ready && !offline && process.env.NODE_ENV === 'production') void savePage(window.location.pathname).catch(() => undefined);
  }, [ready, view.part?.stage]); // eslint-disable-line react-hooks/exhaustive-deps

  // Staff tests record leaving the test screen or full screen (AS-08), and say so. A reload of this page is not counted.
  useEffect(() => {
    if (!exam) return;
    let unloading: ReturnType<typeof setTimeout> | null = null;
    let gone: string | null = null;
    let wasFull = !!document.fullscreenElement;
    setFull(wasFull);
    setCanFill(!!document.documentElement.requestFullscreen);
    const running = () => !!viewRef.current.part;
    const note = (kind: ScreenEvent['kind']) => {
      const e = { id: newKey(), kind, at: Math.round(serverNow()), seconds: 0 };
      events.current = [...events.current, e].slice(-200); keep(); return e.id;
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden') { if (!unloading && running()) gone = note('left'); }
      else if (gone) {
        events.current = events.current.map((e) => (e.id === gone ? { ...e, seconds: Math.max(0, Math.round((serverNow() - e.at) / 1000)) } : e));
        gone = null; keep(); setAway(true); void flush();
      }
    };
    const screen = () => {
      const now = !!document.fullscreenElement;
      if (wasFull && !now && !unloading && running()) { note('fullscreen_exit'); setAway(true); void flush(); }
      wasFull = now; setFull(now);
    };
    const reload = () => { unloading = setTimeout(() => { unloading = null; }, 3000); };
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('fullscreenchange', screen);
    window.addEventListener('beforeunload', reload);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('fullscreenchange', screen);
      window.removeEventListener('beforeunload', reload);
      if (unloading) clearTimeout(unloading);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);   // the test screen is closing
    };
  }, [exam]); // eslint-disable-line react-hooks/exhaustive-deps

  // Leaving by mistake: the back button asks first (wireframe L15-S5).
  useEffect(() => {
    const ask = (e: Event) => { e.preventDefault(); setLeaving(true); };
    const back = () => { window.history.pushState(window.history.state, '', window.location.href); setLeaving(true); };
    window.history.pushState(window.history.state, '', window.location.href);
    window.addEventListener(LEAVE_EVENT, ask);
    window.addEventListener('popstate', back);
    return () => { window.removeEventListener(LEAVE_EVENT, ask); window.removeEventListener('popstate', back); };
  }, []);

  // Time spent on the question in front of the student (only while the page is visible; `leaving` counts the time up to hiding it).
  const countTime = (hiding = false) => {
    const cur = viewRef.current.part?.questions[indexRef.current];
    const now = performance.now();
    if (cur && (hiding || document.visibilityState === 'visible')) shown.current.spent[cur.id] = (shown.current.spent[cur.id] ?? 0) + (now - shown.current.since) / 1000;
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
    const next = { ...before, ...patch, seconds: Math.min(p.secondsAllowed, Math.round(shown.current.spent[cur.id] ?? 0)) };
    const all = { ...answersRef.current, [cur.id]: next };
    setAnswers(all); answersRef.current = all;
    waiting.current = { ...waiting.current, [cur.id]: { ...next, at: Math.round(serverNow()), stage: p.stage, no: cur.no } };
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
    try { await adopt(await api<TestView>(path, { body: { deviceId: device.current } })); setReady(true); return true; }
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
    if (!sent) { setError('Your latest answers have not reached us yet. They are saved on this phone. Submit when you are connected; the time also ends by itself.'); return; }
    if (await post(`${base}/parts/${part!.stage}/submit`)) setSheet(false);
  }
  const startNext = async () => { await flush(); await post(`${base}/parts/${view.next!.stage}/start`); };
  async function takeOver() { if (await post(`${base}/take`)) { setElsewhere(false); void flush(); } }
  function leave() { record(); void flush(); router.replace(exam ? '/tests' : '/baseline'); }

  const late = lateAnswersText(tooLate);
  const banners = (
    <>
      {offline && <Banner kind="off" title="Connection lost. Your test continues.">{waitingCount > 0 ? `${waitingCount} answer${waitingCount === 1 ? ' is' : 's are'} saved on this phone and will be sent when you reconnect. ` : 'Your answers will be saved on this phone and sent when you reconnect. '}The timer follows NEBRIQO’s clock.</Banner>}
      {elsewhere && <Banner kind="warn" title="This test is open on another device" action={<Button variant="secondary" loading={busy} onClick={() => void takeOver()}>Continue on this phone</Button>}>Answers are only saved from one device at a time.</Banner>}
      {away && <Banner kind="warn" title="You left the test screen" action={<Button variant="ghost" onClick={() => setAway(false)}>Carry on</Button>}>This is recorded and your trainer can see it. The timer kept running.</Banner>}
      {late && <Banner kind="info" title="The time ended while you were answering">{late}</Banner>}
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

  const lastPart = part.stage >= view.parts;
  // The time ran out with no connection (wireframe L15-S2): say what counts and what is still on the phone.
  if (timeUp && offline && lastPart) {
    const kept = Object.keys(waiting.current).filter(unsent).length;
    const counted = Object.values(confirmed.current).filter((c) => c.optionKey).length;
    return (
      <div className="flex flex-col gap-4">
        <span className="text-violet"><Icon name="clock" size={44} /></span>
        <h1 className="m-0 text-[28px] font-bold">Time is up</h1>
        <p className="m-0 text-slate">Your attempt was submitted for you at {formatTimeIST(part.deadlineAt)}.</p>
        <Banner kind="off" title="You are offline">
          {counted} answer{counted === 1 ? ' was' : 's were'} saved before the end time and count{counted === 1 ? 's' : ''}.
          {kept > 0 && ` ${kept} more ${kept === 1 ? 'is' : 'are'} on this phone and will be sent. Answers given before ${formatTimeIST(part.deadlineAt)} count if they arrive within 10 minutes. Keep this page open.`}
        </Banner>
        <Button full loading={busy} onClick={() => { setBusy(true); void flush().then(() => refresh()).finally(() => setBusy(false)); }}>See my result when online</Button>
      </div>
    );
  }

  const answer = answers[q.id];
  const pending = unsent(q.id);
  const ago = savedAt === null ? null : Math.max(0, Math.round((performance.now() - savedAt) / 1000));
  const sectionQs = part.questions.filter((x) => x.section === q.section);
  // With one clock for the whole test, every section is open at once.
  const sections = [...new Map(part.questions.map((x) => [x.section, x.sectionName])).entries()];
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
          <p className="m-0 text-[17px] font-bold">{exam ? view.title : `Baseline · Part ${part.stage} of ${view.parts}`}</p>
          <p className="m-0 text-[13px] text-slate">{!exam ? part.title : view.parts > 1 ? `Section ${part.stage} of ${view.parts}: ${part.title}` : q.sectionName}</p>
        </div>
        <span role="timer" aria-label="Time left" className={cls('inline-flex flex-none items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[17px] font-bold tabular-nums', left !== null && left <= 120 ? 'bg-warn-bg text-warn' : 'bg-[#F1F5F9] text-ink')}>
          <Icon name="clock" size={17} />{left === null ? '–:–' : clockText(left)}
        </span>
      </div>
      <p role="status" className="sr-only">{left === 300 ? '5 minutes left' : left === 60 ? '1 minute left' : ''}</p>

      {welcome && !timeUp && !elsewhere && <Banner kind="ok" title="Welcome back. Your answers are all here.">You left at question {index + 1}. The timer kept running on our side: {clockText(left ?? 0)} left.</Banner>}
      {view.shortened && view.closesAt && !timeUp && <Banner kind="info" title={lateText(view.shortened, view.closesAt).title}>{lateText(view.shortened, view.closesAt).text}</Banner>}
      {exam && index === 0 && !welcome && !!view.negative && <p className="m-0 text-[14px] text-slate">{negativeText(view.negative)}</p>}
      {timeUp && <Banner kind="warn" title={exam ? (lastPart ? 'Time is up' : 'Time is up for this section') : 'Time is up for this part'}>{offline || waitingCount > 0 ? `Answers saved on this phone will be sent as soon as you are connected.${exam && !lastPart ? ' The next section starts then.' : ''} Keep this page open.` : 'Saving your answers…'}</Banner>}
      {banners}

      {q.context && <QuestionContext context={q.context} />}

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

      {exam && canFill && !full && <button type="button" onClick={() => void document.documentElement.requestFullscreen().catch(() => undefined)} className="inline-flex min-h-11 items-center self-start font-semibold text-violet">Use full screen</button>}

      <div className="flex min-h-11 items-center justify-between gap-3">
        <p role="status" className={cls('m-0 inline-flex items-center gap-1.5 text-[14px]', pending ? 'text-slate' : 'text-ok')}>
          {answer?.optionKey ? (pending ? (offline ? 'Saved on this phone' : 'Saving…') : <><Icon name="check" size={16} strokeWidth={2.4} />Saved{ago !== null && ago > 1 ? ` ${ago < 60 ? `${ago} seconds` : 'over a minute'} ago` : ''}</>) : ''}
        </p>
        <button type="button" aria-pressed={!!answer?.flagged} disabled={locked} onClick={flag} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-violet">
          <Icon name="flag" size={17} />{answer?.flagged ? 'Remove flag' : 'Flag for review'}
        </button>
      </div>

      {sections.length > 1 && exam && (
        <div role="group" aria-label="Sections" className="flex flex-wrap gap-2">
          {sections.map(([id, name]) => (
            <button key={id} type="button" aria-current={id === q.section ? 'true' : undefined} onClick={() => go(part.questions.findIndex((x) => x.section === id))}
              className={cls('min-h-11 rounded-full border-[1.5px] px-3 text-[13px] font-semibold', id === q.section ? 'border-violet bg-lav text-violet' : 'border-control bg-white text-ink')}>{name}</button>
          ))}
        </div>
      )}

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

      {leaving && (
        <Modal sheet labelledBy="leave-title" onClose={() => setLeaving(false)}>
          <div className="flex flex-col gap-3 rounded-t-[20px] bg-white p-5 md:rounded-[20px]">
            <h2 id="leave-title" className="m-0 text-xl font-bold">Leave the test?</h2>
            <p className="m-0 text-[15px] text-slate">Your answers are saved and the timer keeps running.{view.parts === 1 || view.closesAt ? ` You can come back until ${formatTimeIST(view.parts === 1 ? part.deadlineAt : view.closesAt!)}.` : ' Sections end by themselves while you are away.'}</p>
            <Button full onClick={() => setLeaving(false)}>Stay in the test</Button>
            <Button full variant="secondary" onClick={leave}>Leave for now</Button>
          </div>
        </Modal>
      )}

      {sheet && (
        <Modal sheet labelledBy="submit-title" onClose={() => setSheet(false)}>
          <div className="flex max-h-[90dvh] flex-col gap-3 overflow-y-auto rounded-t-[20px] bg-white p-5 md:rounded-[20px]">
            <h2 id="submit-title" className="m-0 text-xl font-bold">{!exam ? 'Submit this part?' : lastPart ? 'Submit the test?' : 'Submit this section?'}</h2>
            <dl className="m-0 flex flex-col gap-2 rounded-[12px] border border-line p-3 text-[15px]">
              <div className="flex justify-between gap-3"><dt>Answered</dt><dd className="m-0 text-slate">{summary.answered} of {summary.total}</dd></div>
              <div className="flex items-start justify-between gap-3"><dt className="flex-none">Not answered</dt><dd className="m-0">{numbers(summary.unanswered)}</dd></div>
              <div className="flex items-start justify-between gap-3"><dt className="flex-none">Flagged for review</dt><dd className="m-0">{numbers(summary.flagged)}</dd></div>
            </dl>
            <p className="m-0 text-[14px] text-slate">{exam && !lastPart ? 'You cannot come back to this section after you submit, and the next one starts at once.' : 'You cannot change answers after you submit.'} Time left: {clockText(left ?? 0)}.</p>
            {error && <Banner kind="err" title="Not submitted yet">{error}</Banner>}
            <Button full variant="secondary" onClick={() => setSheet(false)}>Back to questions</Button>
            <Button full loading={busy} disabled={elsewhere} onClick={() => void submit()}>Submit</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
