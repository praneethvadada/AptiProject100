// Running one class: the code for the projector, the question on phones, the count of answers, and the result when the
// trainer chooses to show it. The large projector view with clicker control is in Projector.tsx (R-23).
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ApiError } from '../../../lib/api';
import { Notice, mmss } from '../../../components/ui';
import { Confirm, Loading, PageHead, Problem, useToast } from '../../../shell/kit';
import { LEVELS, dateTime } from '../tests/shared';
import { STATES, TIMERS, live, type Session } from './shared';

const EVERY_MS = 1000;

export function LivePage() {
  const { id = '' } = useParams();
  const toast = useToast();
  const [s, setS] = useState<Session | null>(null);
  const [failed, setFailed] = useState<ApiError | null>(null);
  const [lost, setLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [timer, setTimer] = useState(0);
  const [ending, setEnding] = useState(false);
  const offset = useRef(0);
  const [, tick] = useState(0);

  const take = useCallback((next: Session) => {
    offset.current = Date.parse(next.serverNow) - Date.now();
    setS((was) => (was && was.id === next.id && next.version < was.version ? was : next));
    setLost(false); setFailed(null);
  }, []);

  // Asked again every second while the class is open: the counts move, and phones learn that this screen is here.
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
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);

  if (failed) return <Problem error={failed} />;
  if (!s || s.id !== id) return lost ? <Notice tone="err" title="Could not load">No connection. Trying again.</Notice> : <Loading />;

  async function act(path: string, body?: unknown) {
    setBusy(true);
    try { take((await live.post(`/sessions/${id}/${path}`, body)) as Session); }
    catch (e) { toast((e as ApiError).message); }
    finally { setBusy(false); }
  }
  const show = (no: number) => void act('show', { no, ...(timer ? { seconds: timer } : {}) });
  const q = s.current;
  const left = q?.closesAt && s.stage === 'voting' ? Math.max(0, Math.ceil((Date.parse(q.closesAt) - (Date.now() + offset.current)) / 1000)) : null;
  const next = s.questions.find((x) => x.state === 'waiting' && x.no !== q?.no);
  const local = !!s.joinUrl && /\/\/(localhost|127\.0\.0\.1)[:/]/.test(s.joinUrl);

  return (
    <div className="stack">
      <PageHead title={s.title} crumbs={<><Link to="/app/live">Live session</Link> / {s.batchName}</>}>
        {s.status === 'open' && <Link className="btn" style={{ textDecoration: 'none' }} to={`/app/live/${s.id}/projector`}>Projector view</Link>}
        {s.status === 'open' && <button className="btn outline" onClick={() => setEnding(true)}>End session</button>}
      </PageHead>
      {lost && <Notice tone="warn" title="Connection lost">This screen shows the last news it had. It keeps trying.</Notice>}
      {s.status === 'ended' && <Notice tone="info" title="This session has ended">{s.endedAt ? `Ended ${dateTime(s.endedAt)}. ` : ''}{s.joined} student{s.joined === 1 ? '' : 's'} joined. Session reports come later.</Notice>}

      {s.status === 'open' && (
        <div className="livegrid">
          <section className="card joinbox" aria-label="How to join">
            <p className="subnote">Open the student app, choose “Join a live class” and type</p>
            <p className="joincode" aria-label={`Class code ${s.code?.split('').join(' ')}`}>{s.code?.slice(0, 3)} {s.code?.slice(3)}</p>
            {s.qr && <img className="qr" alt="QR code that opens the join page with the code filled in" src={`data:image/svg+xml;utf8,${encodeURIComponent(s.qr)}`} />}
            <p className="sub joinurl">{s.joinUrl}</p>
            <p className="joined"><b>{s.joined}</b> joined{s.joined >= s.capacity ? ' (full)' : ''}</p>
            {local && <Notice tone="warn">Phones cannot open a “localhost” address. Set STUDENT_APP_URL to the address phones use, and restart the live service.</Notice>}
          </section>

          <section className="card stack" aria-label="Question on screen">
            {!q ? (
              <>
                <h2 className="seth">No question on screen</h2>
                <p className="subnote">Wait for students to join, then show the first question.</p>
              </>
            ) : (
              <>
                <div className="livehead"><h2 className="seth">Question {q.no} of {s.questions.length}</h2><span className="badge role">{s.stage === 'voting' ? 'Voting' : s.stage === 'revealed' ? 'Result shown' : 'Voting closed'}</span>{left !== null && <span className="badge" role="timer" aria-label="Time left">{mmss(left)}</span>}</div>
                <p className="qstem">{q.stem}</p>
                <ol className="qopts">{q.options.map((o) => {
                  const bar = q.chart?.find((c) => c.key === o.key);
                  return (
                    <li key={o.key} className={o.key === q.correctKey ? 'right' : ''}><b>{o.key}</b>
                      <div className="grow">{o.text}{o.key === q.correctKey && <> <span className="badge on">Correct answer</span></>}
                        {bar && <><div className="votebar" aria-hidden="true"><span style={{ width: `${bar.percent}%` }} /></div><div className="sub">{bar.percent}% · {bar.count} student{bar.count === 1 ? '' : 's'}</div></>}</div></li>);
                })}</ol>
                <p className="answered" role="status"><b>{q.answered}</b> of {s.joined} answered</p>
              </>
            )}
            <div className="liveactions">
              {q && s.stage === 'voting' && <button className="btn outline" disabled={busy} onClick={() => void act('close')}>Close voting</button>}
              {q && s.stage !== 'revealed' && <button className="btn" disabled={busy} onClick={() => void act('reveal')}>Show result</button>}
              {next && <button className={q && s.stage !== 'revealed' ? 'btn outline' : 'btn'} disabled={busy} onClick={() => show(next.no)}>{q ? `Next: question ${next.no}` : `Show question ${next.no}`}</button>}
              <label className="timerpick">Timer for the next question <select className="input" value={timer} onChange={(e) => setTimer(Number(e.target.value))}>{TIMERS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></label>
            </div>
          </section>
        </div>
      )}

      <div className="tablewrap"><table className="tbl">
        <thead><tr><th>No.</th><th>Question</th><th>Difficulty</th><th>State</th><th>Answers</th><th /></tr></thead>
        <tbody>{s.questions.map((x) => (
          <tr key={x.no}>
            <td>{x.no}</td><td>{x.stem}</td><td>{LEVELS[x.level]}</td>
            <td><span className={`badge ${x.state === 'voting' ? 'role' : x.state === 'revealed' ? 'on' : ''}`}>{STATES[x.state]}</span></td><td>{x.state === 'waiting' ? '—' : x.answered}</td>
            <td className="actions">{s.status === 'open' && (x.state === 'waiting' || x.state === 'closed') && <button type="button" className="link-btn" disabled={busy} onClick={() => show(x.no)}>{x.state === 'waiting' ? 'Show' : 'Ask again'}</button>}</td>
          </tr>))}</tbody>
      </table></div>

      {ending && <Confirm title="End this session" label="End session" danger text="Phones are told the class has ended. It cannot be opened again." onClose={() => setEnding(false)} onConfirm={async () => { await act('end'); setEnding(false); }} />}
    </div>
  );
}
