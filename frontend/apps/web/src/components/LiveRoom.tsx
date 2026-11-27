'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clockText, formatTimeIST, lateJoinText, secondsLeft, voteResultText, voteStillOpen, type LiveQuestion, type LiveState, type OptionKey } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { Icon } from './Icon';
import { LiveFrame } from './LiveFrame';
import { Banner, Button, ButtonLink, Card, cls } from './ui';

const LISTENING_MS = 10_000, NOT_LISTENING_MS = 3000, RETRY_MS = 3000;
type Vote = { no: number; optionKey: OptionKey };
const TOO_LATE = 'Voting closed before your vote could be sent.';
const waiting = (e: unknown) => e instanceof ApiFailure && (e.status === 0 || e.status >= 500 || e.status === 429);

/**
 * The class as the phone sees it. The server says when something changed (server-sent events) and the phone reads the
 * class again; if that channel is down it simply asks every few seconds. A vote that cannot be sent is held and tried
 * again while its question still takes votes.
 */
export function LiveRoom({ initial }: { initial: LiveState }) {
  const [state, setState] = useState(initial);
  const [held, setHeld] = useState<Vote | null>(null);
  const [offline, setOffline] = useState(false);
  const [listening, setListening] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [lateSeen, setLateSeen] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const id = initial.id;
  const ended = state.status === 'ended';
  const stateRef = useRef(state); stateRef.current = state;
  const want = useRef<Vote | null>(null);
  const sending = useRef(false);
  const offset = useRef(Date.parse(initial.serverNow) - Date.now());

  const refresh = useCallback(async () => {
    try {
      const next = await api<LiveState>(`/v1/live/${id}`, { timeoutMs: 8000 });
      offset.current = Date.parse(next.serverNow) - Date.now();
      // A slow older reply never replaces a newer one.
      setState((was) => (next.version < was.version ? was : next));
      setOffline(false);
    } catch (e) { if (waiting(e)) setOffline(true); else if (e instanceof ApiFailure) setNote(e.message); }
  }, [id]);

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (want.current) {
        const v = want.current;
        try {
          await api(`/v1/live/${id}/vote`, { method: 'PUT', body: v, timeoutMs: 8000 });
          if (want.current === v) { want.current = null; setHeld(null); }
          setState((s) => (s.question?.no === v.no ? { ...s, question: { ...s.question, myVote: v.optionKey } } : s));
          setOffline(false);
        } catch (e) {
          if (waiting(e)) { setOffline(true); break; }
          want.current = null; setHeld(null); setNote(e instanceof ApiFailure ? (e.code === 'voting_closed' ? TOO_LATE : e.message) : 'Your vote was not counted.');
          await refresh();
        }
      }
    } finally { sending.current = false; }
  }, [id, refresh]);

  // The channel that says "something changed". The browser reconnects by itself; if it gives up (a sign-in that ran out),
  // reading the class signs in again and the channel is reopened.
  useEffect(() => {
    if (ended) return;
    let source: EventSource | null = null, again: ReturnType<typeof setTimeout> | undefined, stopped = false;
    const open = () => {
      source = new EventSource(`/v1/live/${id}/events`);
      source.onopen = () => setListening(true);
      source.onmessage = (m) => {
        setListening(true);
        const { v } = JSON.parse(m.data) as { v: number };
        // A little apart, so a whole class does not ask in the same instant.
        if (v !== stateRef.current.version) setTimeout(() => void refresh(), Math.random() * 300);
      };
      source.onerror = () => {
        setListening(false);
        if (source?.readyState !== EventSource.CLOSED || stopped) return;
        again = setTimeout(async () => { await refresh(); if (!stopped) open(); }, RETRY_MS);
      };
    };
    open();
    return () => { stopped = true; clearTimeout(again); source?.close(); };
  }, [id, ended, refresh]);

  // Asking as well, in case the channel is down or silently stuck, and on coming back to the page or the network.
  useEffect(() => {
    if (ended) return;
    const poll = setInterval(() => void refresh(), listening && !offline ? LISTENING_MS : NOT_LISTENING_MS);
    const back = () => { if (document.visibilityState === 'visible') void refresh().then(flush); };
    const gone = () => setOffline(true);
    window.addEventListener('online', back); window.addEventListener('offline', gone); document.addEventListener('visibilitychange', back);
    return () => { clearInterval(poll); window.removeEventListener('online', back); window.removeEventListener('offline', gone); document.removeEventListener('visibilitychange', back); };
  }, [ended, listening, offline, refresh, flush]);

  // A new question starts clean.
  const no = state.question?.no ?? null;
  useEffect(() => { setNote(null); }, [no]);

  // A held vote: tried again, and let go of (with a word about it) if its question has closed meanwhile.
  useEffect(() => {
    if (!held) return;
    if (!voteStillOpen(state, held.no)) { want.current = null; setHeld(null); setNote(TOO_LATE); return; }
    const retry = setInterval(() => void flush(), RETRY_MS);
    return () => clearInterval(retry);
  }, [held, state, flush]);

  const closesAt = state.stage === 'voting' ? state.question?.closesAt ?? null : null;
  useEffect(() => {
    if (!closesAt) { setLeft(null); return; }
    const tick = () => setLeft(secondsLeft(closesAt, Date.now() + offset.current));
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [closesAt]);
  useEffect(() => { if (left === 0) void refresh(); }, [left, refresh]);

  const choose = (optionKey: OptionKey) => {
    if (no === null) return;
    setNote(null);
    want.current = { no, optionKey }; setHeld(want.current);
    void flush();
  };

  const q = state.question;
  const voting = state.stage === 'voting' && left !== 0;
  const mine = q ? (held?.no === q.no ? held.optionKey : q.myVote) : null;
  const late = state.joinedLate && !lateSeen && !ended ? lateJoinText(state.joinedLate) : null;
  const announce = ended ? 'This class has ended.' : state.stage === 'lobby' ? 'Waiting for a question.' : q ? (state.stage === 'revealed' ? `Result of question ${q.no}.` : voting ? `Question ${q.no} is open for voting.` : `Voting on question ${q.no} has closed.`) : '';

  return (
    <LiveFrame title={`Live class · ${state.batchName.split(' · ').pop()}`}>
      <p className="sr-only" role="status">{announce}</p>
      {late && <Banner kind="info" title={late.title} action={<Button variant="ghost" onClick={() => setLateSeen(true)}>OK</Button>}>{late.text}</Banner>}

      {ended ? (
        <>
          <Banner kind="info" title="This class has ended">{state.trainerName} ended the session{state.endedAt ? ` at ${formatTimeIST(state.endedAt)}` : ''}.</Banner>
          <ButtonLink href="/home" full>Back to home</ButtonLink>
        </>
      ) : !q ? (
        <Card className="flex flex-col gap-2 text-center">
          <h1 className="m-0 text-[22px] font-bold">You are in</h1>
          <p className="m-0 text-slate">Waiting for {state.trainerName} to show a question. Keep this page open.</p>
        </Card>
      ) : (
        <>
          <ol className="m-0 grid list-none grid-cols-2 gap-2 p-0" aria-label="Stage">
            {['Vote', 'Result'].map((step, i) => { const on = (state.stage === 'revealed') === (i === 1); return <li key={step} aria-current={on ? 'step' : undefined} className={cls('rounded-[10px] py-2 text-center text-[14px] font-bold', on ? 'bg-violet text-white' : 'bg-[#EEF1F6] text-slate')}>{step}</li>; })}
          </ol>
          <div className="flex items-start justify-between gap-3">
            <p className="m-0 text-[14px] text-slate">Question {q.no}</p>
            {left !== null && <span role="timer" aria-label="Time left" className={cls('inline-flex flex-none items-center gap-1.5 rounded-full px-3 py-1 text-[16px] font-bold tabular-nums', left <= 10 ? 'bg-warn-bg text-warn' : 'bg-[#F1F5F9] text-ink')}><Icon name="clock" size={16} />{clockText(left)}</span>}
          </div>
          <h1 className="m-0 whitespace-pre-wrap text-[19px] font-semibold leading-relaxed">{q.stem}</h1>

          {state.stage === 'revealed' && q.chart ? <Result q={q} /> : (
            <div role="radiogroup" aria-label="Your answer" className="flex flex-col gap-3">
              {q.options.map((o) => (
                <button key={o.key} type="button" role="radio" aria-checked={mine === o.key} disabled={!voting} onClick={() => choose(o.key)}
                  className={cls('min-h-16 w-full rounded-[12px] border-[1.5px] px-4 py-3 text-left text-[17px] font-medium disabled:cursor-default', mine === o.key ? 'border-violet bg-lav' : 'border-control bg-white hover:border-violet')}>
                  {o.key}. {o.text}
                </button>))}
            </div>
          )}

          {state.stage !== 'revealed' && (
            voting ? (mine && !held && <p className="m-0 flex items-center gap-2 text-ok" role="status"><Icon name="check" size={18} />Vote received. You can change it until voting closes.</p>)
              : <Banner kind="info" title="Voting has closed">{mine ? `You chose ${mine}. ` : 'You did not vote. '}Wait for the result.</Banner>
          )}
          {held && !offline && <p className="m-0 text-slate" role="status">Sending your vote…</p>}
        </>
      )}

      {!ended && offline && <Banner kind="off" title={held ? 'Connection lost. Your vote is held.' : 'Connection lost'}>{held ? 'It will be sent as soon as the connection is back, if voting is still open. Keep this page open.' : 'We will keep trying. Keep this page open.'}</Banner>}
      {!offline && state.trainerAway && <Banner kind="info" title="Your trainer’s screen is not connected">Stay here. Votes already sent are safe, and the class continues in a moment.</Banner>}
      {note && <Banner kind="warn" title={note} />}

      {!ended && <div className="mt-auto pt-4 text-center"><Link href="/home" className="inline-flex min-h-11 items-center font-semibold text-violet">Leave class</Link></div>}
    </LiveFrame>
  );
}

/** The chart, once the trainer shows it: shares by option, the right one marked in words as well as colour. */
function Result({ q }: { q: LiveQuestion }) {
  const said = voteResultText(q);
  return (
    <>
      <Card className="flex flex-col gap-4">
        {q.options.map((o) => {
          const bar = q.chart!.find((c) => c.key === o.key)!;
          const right = o.key === q.correctKey;
          return (
            <div key={o.key} className="flex flex-col gap-1.5">
              <div className="flex items-start justify-between gap-3">
                <span className={cls('text-[17px]', right && 'font-bold')}>{o.key}. {o.text}</span>
                <span className="flex-none text-[15px] tabular-nums text-slate">{bar.percent}%</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-[#EEF1F6]" aria-hidden="true"><div className={cls('h-full rounded-full', right ? 'bg-ok' : 'bg-[#64748B]')} style={{ width: `${bar.percent}%` }} /></div>
              {right && <span className="flex items-center gap-1 text-[13px] font-semibold text-ok"><Icon name="check" size={14} />Correct answer</span>}
            </div>
          );
        })}
      </Card>
      <p className={cls('m-0 font-semibold', said.right ? 'text-ok' : 'text-ink')}>{said.text}</p>
    </>
  );
}
