// Open a live class (choose the batch and the questions), and the classes run before.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { ApiError } from '../../../lib/api';
import { Field, Notice, TextInput, useLoad } from '../../../components/ui';
import { Loading, PageHead, Problem, authedGet, when } from '../../../shell/kit';
import { LEVELS, type Batch } from '../tests/shared';
import { live, type BankQuestion, type BankTopic, type Session, type SessionRow } from './shared';

export function LiveList() {
  const sessions = useLoad(async () => ((await live.get('/sessions')) as { sessions: SessionRow[] }).sessions, []);
  return (
    <div className="stack">
      <PageHead title="Live session" />
      <p className="subnote">Open a class, show the code on the projector, and put questions to students’ phones one at a time. They see the result only when you show it.</p>
      <NewSession />
      <h2 className="seth">Your sessions</h2>
      {sessions.loading && !sessions.data ? <Loading /> : sessions.error || !sessions.data ? <Problem error={sessions.error} onRetry={sessions.reload} />
        : sessions.data.length === 0 ? <p className="subnote">No session yet.</p> : (
          <div className="tablewrap"><table className="tbl">
            <thead><tr><th>Session</th><th>Batch</th><th>State</th><th>Joined</th><th>Questions</th><th>Opened</th></tr></thead>
            <tbody>{sessions.data.map((s) => (
              <tr key={s.id}>
                <td><Link to={`/app/live/${s.id}`}><b>{s.title}</b></Link></td><td>{s.batchName}</td>
                <td>{s.status === 'open' ? <span className="badge on">Open · {s.code}</span> : <span className="badge">Ended</span>}</td>
                <td>{s.joined}</td><td>{s.questions}</td><td>{when(s.createdAt)}</td>
              </tr>))}</tbody>
          </table></div>
        )}
    </div>
  );
}

function NewSession() {
  const nav = useNavigate();
  const batches = useLoad(async () => ((await authedGet('/trainer/batches')) as { batches: Batch[] }).batches, []);
  const bank = useLoad(async () => (await live.get('/question-bank')) as { topics: BankTopic[]; maxQuestions: number }, []);
  const [batch, setBatch] = useState('');
  const [topic, setTopic] = useState('');
  const [title, setTitle] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);          // in the order they will be asked
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const questions = useLoad(async () => (topic ? ((await live.get(`/question-bank/${encodeURIComponent(topic)}`)) as { questions: BankQuestion[] }).questions : []), [topic]);

  if ((batches.loading && !batches.data) || (bank.loading && !bank.data)) return <Loading />;
  if (batches.error || !batches.data) return <Problem error={batches.error} onRetry={batches.reload} />;
  if (bank.error || !bank.data) return <Problem error={bank.error} onRetry={bank.reload} />;
  const max = bank.data.maxQuestions;
  const target = batch || batches.data[0]?.id || '';
  const here = questions.loading ? [] : questions.data ?? [];
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < max ? [...c, id] : c));

  async function open() {
    setBusy(true); setErr(null);
    try { nav(`/app/live/${((await live.post('/sessions', { batchId: target, questionIds: chosen, ...(title.trim() ? { title: title.trim() } : {}) })) as Session).id}`); }
    catch (e) { setErr(e as ApiError); setBusy(false); }
  }

  if (!target) return <Notice tone="info" title="No batch is assigned to you yet">Ask your administrator.</Notice>;
  return (
    <section className="card stack" aria-label="New session">
      <h2 className="seth">New session</h2>
      <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        <Field label="Batch"><select className="input" value={target} onChange={(e) => setBatch(e.target.value)}>{batches.data.map((b) => <option key={b.id} value={b.id}>{b.collegeName} · {b.name}</option>)}</select></Field>
        <Field label="Topic" hint="You can choose questions from more than one topic."><select className="input" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="">Choose a topic</option>{bank.data.topics.map((t) => <option key={t.slug} value={t.slug}>{t.name} ({t.questions})</option>)}</select></Field>
        <Field label="Name (optional)"><TextInput value={title} maxLength={120} placeholder="The topics are used" onChange={(e) => setTitle(e.target.value)} /></Field>
      </div>
      {bank.data.topics.length === 0 && <Notice tone="info">No topic has practice questions yet.</Notice>}
      {topic && (questions.loading ? <Loading /> : questions.error ? <Problem error={questions.error} onRetry={questions.reload} /> : (
        <fieldset className="picklist"><legend className="subnote">Tick the questions to ask. They are asked in the order you tick them.</legend>
          {here.map((q) => (
            <label key={q.id} className="pick">
              <input type="checkbox" checked={chosen.includes(q.id)} disabled={!chosen.includes(q.id) && chosen.length >= max} onChange={() => toggle(q.id)} />
              <span><span className="pick-stem">{q.stem}</span><span className="sub">{LEVELS[q.level]}{chosen.includes(q.id) ? ` · question ${chosen.indexOf(q.id) + 1}` : ''}</span>
                <span className="sub pick-options">{q.options.map((o) => <span key={o.key}><b>{o.key}.</b> {o.text}</span>)}</span></span>
            </label>))}
        </fieldset>))}
      {err && <Notice tone="err" title="Not opened">{err.message}</Notice>}
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn" onClick={() => void open()} disabled={busy || chosen.length === 0}>{busy ? 'Opening…' : 'Open session'}</button>
        <span className="subnote">{chosen.length} of up to {max} questions chosen</span>
        {chosen.length > 0 && <button type="button" className="link-btn" onClick={() => setChosen([])}>Clear</button>}
      </div>
    </section>
  );
}
