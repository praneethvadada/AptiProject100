import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../lib/api';
import { useSession } from '../../../lib/session';
import { Field, Notice, useLoad } from '../../../components/ui';
import { Confirm, Loading, Problem, authedGet, useToast } from '../../../shell/kit';
import { boxTime, dateTime, openingState, tests, type Batch, type Detail, type Opening } from './shared';

const EVERYONE = 'everyone';

/** When a published test is open, to whom, and how many times it may be taken (AS-03). */
export function Schedule({ test }: { test: Detail }) {
  const { user } = useSession();
  const admin = user?.role === 'admin';
  const toast = useToast();
  const batches = useLoad(async () => ((await authedGet('/trainer/batches')) as { batches: Batch[] }).batches, []);
  const list = useLoad(async () => ((await tests.get(`/tests/${test.id}/openings`)) as { openings: Opening[] }).openings, [test.id]);
  const [who, setWho] = useState('');
  const [from, setFrom] = useState(() => boxTime(0, 'down'));
  const [to, setTo] = useState(() => boxTime(24 * 60));
  const [attempts, setAttempts] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [problem, setProblem] = useState('');
  const [withdraw, setWithdraw] = useState<Opening | null>(null);

  if (batches.loading && !batches.data) return <Loading />;
  if (batches.error || !batches.data) return <Problem error={batches.error} onRetry={batches.reload} />;
  const target = who || batches.data[0]?.id || (admin ? EVERYONE : '');
  const nameOf = (id: string | null) => (id === null ? 'Every student' : (() => { const b = batches.data!.find((x) => x.id === id); return b ? `${b.collegeName} · ${b.name}` : 'A batch'; })());

  async function schedule(e: FormEvent) {
    e.preventDefault(); setErr(null); setProblem('');
    const opens = new Date(from), closes = new Date(to);
    if (Number.isNaN(opens.getTime()) || Number.isNaN(closes.getTime())) return setProblem('Give both the start and the end.');
    if (closes <= opens) return setProblem('The test must end after it starts.');
    if (closes.getTime() <= Date.now()) return setProblem('The end is already past.');
    setBusy(true);
    try {
      await tests.post(`/tests/${test.id}/openings`, { batchId: target === EVERYONE ? null : target, opensAt: opens.toISOString(), closesAt: closes.toISOString(), attempts });
      toast('Scheduled'); list.reload();
    } catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }

  return (
    <section className="card stack" aria-label="Schedule">
      <h2 className="seth">Schedule</h2>
      {test.type === 'topic' && <p className="subnote">Students can take a topic test once at any time without a schedule. Scheduling it can allow more attempts.</p>}
      {!target ? <Notice tone="info" title="No batch yet">No batch is assigned to you. Ask your administrator.</Notice> : (
        <form onSubmit={schedule} noValidate className="stack">
          <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <Field label="For"><select className="input" value={target} onChange={(e) => setWho(e.target.value)}>
              {admin && <option value={EVERYONE}>Every student</option>}
              {batches.data.map((b) => <option key={b.id} value={b.id}>{b.collegeName} · {b.name}</option>)}</select></Field>
            <Field label="Starts"><input className="input" type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="Ends" error={err?.field('closesAt')}><input className="input" type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
            <Field label="Attempts allowed" hint={test.type === 'final' ? 'One, so it can be compared with the baseline.' : 'The latest score is shown.'} error={err?.field('attempts')}>
              <select className="input" value={test.type === 'final' ? 1 : attempts} disabled={test.type === 'final'} onChange={(e) => setAttempts(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></Field>
          </div>
          <p className="subnote">Times are your computer’s. A student who starts late still has to finish by the end time. Solutions open ten minutes after the last end time.</p>
          {(problem || (err && !err.field('closesAt') && !err.field('attempts'))) && <Notice tone="err" title="Not scheduled">{problem || err!.message}</Notice>}
          <div><button className="btn" disabled={busy}>{busy ? 'Scheduling…' : 'Schedule the test'}</button></div>
        </form>
      )}

      {list.loading && !list.data ? <Loading /> : list.error || !list.data ? <Problem error={list.error} onRetry={list.reload} />
        : list.data.length === 0 ? <p className="subnote">Not scheduled yet{test.type === 'topic' ? '' : ': students cannot see this test'}.</p> : (
          <div className="tablewrap"><table className="tbl" style={{ minWidth: 760 }}>
            <thead><tr><th>For</th><th>Starts (India time)</th><th>Ends</th><th>Attempts</th><th>State</th><th /></tr></thead>
            <tbody>{list.data.map((o) => {
              const s = openingState(o);
              return (
                <tr key={o.id} style={o.withdrawnAt ? { opacity: 0.65 } : undefined}>
                  <td>{nameOf(o.batchId)}</td><td>{dateTime(o.opensAt)}</td><td>{o.closesAt ? dateTime(o.closesAt) : 'No end'}</td><td>{o.attempts}</td>
                  <td><span className={`badge ${s.tone}`}>{s.label}</span></td>
                  <td className="actions">{(admin || o.batchId !== null) && Date.parse(o.opensAt) <= Date.now() && <Link className="link-btn" to={`/app/results/${o.batchId ?? 'all'}/${test.id}`}>Results</Link>}
                    {!o.withdrawnAt && (admin || o.batchId !== null) && <button type="button" className="link-btn danger" onClick={() => setWithdraw(o)}>Withdraw</button>}</td>
                </tr>);
            })}</tbody>
          </table></div>
        )}

      {withdraw && (
        <Confirm title="Withdraw this schedule" danger label="Withdraw" text={`${nameOf(withdraw.batchId)}: students who have not started can no longer start. Anyone writing now carries on to their end time.`}
          onClose={() => setWithdraw(null)} onConfirm={async () => { await tests.del(`/tests/${test.id}/openings/${withdraw.id}`); setWithdraw(null); toast('Withdrawn'); list.reload(); }} />
      )}
    </section>
  );
}
