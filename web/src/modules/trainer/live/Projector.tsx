// The projector view of a live class (R-23; LC-02): large type, the result only when the trainer shows it, a timer, and
// control by keyboard or presenter clicker. It covers the console and uses the same calls as the control page.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import type { ApiError } from '../../../lib/api';
import { mmss } from '../../../components/ui';
import { backStep, keyCommand, nextStep, type Command, type Step } from './projectorKeys';
import { TIMERS, live, type Session } from './shared';
import './projector.css';

const EVERY_MS = 1000;
const SETTLE_MS = 700;      // a double press must not close voting and show the result at once

/** The class, asked again every second while it is open (this also tells phones that the trainer is here). */
function useClass(id: string) {
  const [s, setS] = useState<Session | null>(null);
  const [failed, setFailed] = useState<ApiError | null>(null);
  const [lost, setLost] = useState(false);
  const offset = useRef(0);
  const take = useCallback((next: Session) => {
    offset.current = Date.parse(next.serverNow) - Date.now();
    setS((was) => (was && was.id === next.id && next.version < was.version ? was : next));
    setLost(false); setFailed(null);
  }, []);
  const open = s?.status !== 'ended';
  useEffect(() => {
    let stop = false, next: ReturnType<typeof setTimeout>;
    const ask = async () => {
      try { const r = (await live.get(`/sessions/${id}`)) as Session; if (!stop) take(r); }
      catch (e) { if (!stop) { const x = e as ApiError; if (x.status === 404 || x.status === 403) setFailed(x); else setLost(true); } }
      if (!stop && open) next = setTimeout(ask, EVERY_MS);
    };
    void ask();
    return () => { stop = true; clearTimeout(next); };
  }, [id, open, take]);
  return { s: s?.id === id ? s : null, failed, lost, take, offset };
}

const label = (step: Step, s: Session) => (!step ? '' : step.path === 'close' ? 'Close voting' : step.path === 'reveal' ? 'Show result' : s.current ? 'Next question' : 'Show question');

export function Projector() {
  const { id = '' } = useParams();
  const { s, failed, lost, take, offset } = useClass(id);
  const [blank, setBlank] = useState(false);
  const [timer, setTimer] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [full, setFull] = useState(false);
  const readyAt = useRef(0);
  const sending = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const [, tick] = useState(0);
  const canFill = document.fullscreenEnabled;

  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);

  // The console behind is covered: keep the keyboard and screen readers out of it.
  useEffect(() => {
    const app = document.getElementById('root'), scroll = document.body.style.overflow;
    app?.setAttribute('inert', '');
    document.body.style.overflow = 'hidden';
    root.current?.focus();
    const changed = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', changed);
    return () => {
      app?.removeAttribute('inert'); document.body.style.overflow = scroll;
      document.removeEventListener('fullscreenchange', changed);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  const filled = () => { if (canFill) void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => setProblem('Full screen is not available here.')); };

  async function act(step: Step) {
    if (!step || sending.current || Date.now() < readyAt.current) return;
    sending.current = true; setBusy(true); setProblem('');
    const body = step.path === 'show' ? { no: step.no, ...(timer ? { seconds: timer } : {}) } : undefined;
    try { take((await live.post(`/sessions/${id}/${step.path}`, body)) as Session); }
    catch (e) { setProblem((e as ApiError).message); }
    finally { sending.current = false; readyAt.current = Date.now() + SETTLE_MS; setBusy(false); }
  }

  function run(command: Command) {
    if (command === 'fullscreen') return filled();
    if (command === 'blank') return setBlank((b) => !b);
    if (command === 'timer') return setTimer((t) => TIMERS[(TIMERS.findIndex((x) => x.value === t) + 1) % TIMERS.length]!.value);
    if (blank) return setBlank(false);                    // the first press after hiding only brings the screen back
    if (s) void act(command === 'forward' ? nextStep(s) : backStep(s));
  }
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const command = keyCommand({ key: e.key, repeat: e.repeat, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, target: (e.target as HTMLElement | null)?.tagName });
      if (!command) return;
      e.preventDefault();
      latest.current(command);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  const q = s?.current ?? null;
  const open = s?.status === 'open';
  const left = q?.closesAt && s?.stage === 'voting' ? Math.max(0, Math.ceil((Date.parse(q.closesAt) - (Date.now() + offset.current)) / 1000)) : null;
  const forward = s ? nextStep(s) : null;
  const back = s ? backStep(s) : null;

  return createPortal(
    <div className="proj" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Projector view">
      <header className="proj-top">
        <span className="logo">NEBRIQO</span>
        <span className="proj-title">{s ? `${s.title} · ${s.batchName}` : ''}</span>
        {open && q && !blank && <span className="proj-code">Join code <b>{s.code?.slice(0, 3)} {s.code?.slice(3)}</b></span>}
        <img className="proj-ccc" src="/ccc-logo.png" alt="CCC" width={56} height={56} />
      </header>

      <main className="proj-main">
        {lost && <p className="proj-alert" role="alert">Connection lost. This screen shows the last news it had. It keeps trying.</p>}
        {problem && <p className="proj-alert" role="alert">{problem}</p>}
        {failed ? <div className="proj-middle"><h1>Could not load</h1><p>{failed.message}</p></div>
          : !s ? <div className="proj-middle"><p>Loading…</p></div>
          : !open ? <div className="proj-middle"><h1>This class has ended</h1><p>{s.joined} student{s.joined === 1 ? '' : 's'} joined.</p></div>
          : blank ? <div className="proj-middle"><p>The screen is hidden.</p></div>
          : !q ? (
            <div className="proj-join">
              <div>
                <h1>Join the class</h1>
                <p>Open the student app, choose “Join a live class” and type</p>
                <p className="proj-bigcode" aria-label={`Class code ${s.code?.split('').join(' ')}`}>{s.code?.slice(0, 3)} {s.code?.slice(3)}</p>
                <p className="proj-url">{s.joinUrl}</p>
                <p className="proj-count" role="status"><b>{s.joined}</b> joined{s.joined >= s.capacity ? ' (full)' : ''}</p>
              </div>
              {s.qr && <img className="proj-qr" alt="QR code that opens the join page with the code filled in" src={`data:image/svg+xml;utf8,${encodeURIComponent(s.qr)}`} />}
            </div>
          ) : (
            <div className="proj-question">
              <div className="proj-head">
                <span>Question {q.no} of {s.questions.length}</span>
                <span className="proj-stage">{s.stage === 'voting' ? 'Voting is open' : s.stage === 'revealed' ? 'Result' : 'Voting closed'}</span>
                {left !== null && <span className="proj-timer" role="timer" aria-label="Time left">{mmss(left)}</span>}
              </div>
              <h1 className="proj-stem">{q.stem}</h1>
              <ol className="proj-opts">{q.options.map((o) => {
                const bar = q.chart?.find((c) => c.key === o.key), right = o.key === q.correctKey;
                return (
                  <li key={o.key} className={right ? 'right' : ''}>
                    <b className="proj-key">{o.key}</b>
                    <div className="proj-text">
                      <span>{o.text}</span>{right && <em>✓ Correct answer</em>}
                      {bar && <><div className="proj-bar" aria-hidden="true"><span style={{ width: `${bar.percent}%` }} /></div><small>{bar.percent}% · {bar.count} student{bar.count === 1 ? '' : 's'}</small></>}
                    </div>
                  </li>);
              })}</ol>
              <p className="proj-count" role="status"><b>{q.answered}</b> of {s.joined} answered</p>
              {s.stage === 'revealed' && !forward && <p className="proj-done">That was the last new question.</p>}
            </div>
          )}
      </main>

      <footer className="proj-foot">
        <div className="proj-controls">
          <Link className="btn outline small" to={`/app/live/${id}`}>Back to controls</Link>
          {open && (blank
            ? <button className="btn small" onClick={() => setBlank(false)}>Show screen</button>
            : <>
              {forward && <button className="btn small" disabled={busy} onClick={() => void act(forward)}>{label(forward, s)}</button>}
              {back && <button className="btn outline small" disabled={busy} onClick={() => void act(back)}>Ask again</button>}
              <button className="btn outline small" onClick={() => setBlank(true)}>Hide screen</button>
              <label className="proj-timerpick">Next timer <select value={timer} onChange={(e) => { setTimer(Number(e.target.value)); root.current?.focus(); }}>{TIMERS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></label>
            </>)}
          {canFill && <button className="btn outline small" onClick={filled}>{full ? 'Leave full screen' : 'Full screen'}</button>}
        </div>
        <p className="proj-keys">Clicker or keys: next <kbd>Page Down</kbd> <kbd>→</kbd> · ask again <kbd>Page Up</kbd> <kbd>←</kbd> · hide <kbd>B</kbd> · full screen <kbd>F</kbd> · timer <kbd>T</kbd></p>
        <p className="proj-by">Powered by CCC · © 2026 CCC. All rights reserved.</p>
      </footer>
    </div>,
    document.body,
  );
}
