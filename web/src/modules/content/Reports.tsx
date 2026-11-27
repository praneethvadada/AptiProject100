// Problems students reported with questions (R-15, RA-04). Three reports hide a question until a reviewer decides.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Notice, useLoad } from '../../components/ui';
import { Loading, PageHead, Problem, useToast, when } from '../../shell/kit';
import { studio, useTopics } from './shared';

type Reported = {
  questionId: string; itemId: string | null; itemStatus: string | null; topicSlug: string; stem: string; options: { key: string; text: string }[]; correctKey: string;
  pulled: boolean; count: number; reports: { reason: string; text: string; note: string | null; at: string }[];
};

export function ReportsPage() {
  const topics = useTopics();
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(async () => (await studio.get('/reports')) as { toPull: number; questions: Reported[] }, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const resolve = async (q: Reported, action: 'dismiss' | 'switch_off', done: string) => {
    setBusy(q.questionId); setFailed(null);
    try { await studio.post(`/reports/${q.questionId}/resolve`, { action }); toast(done); reload(); }
    catch (e) { setFailed((e as Error).message); }
    finally { setBusy(null); }
  };
  return (
    <div className="stack">
      <PageHead title="Reported problems" />
      <p className="subnote">Students report problems from practice. {data.toPull} reports from different students hide a question until you decide.</p>
      {failed && <Notice tone="err" title="That did not work">{failed}</Notice>}
      {data.questions.length === 0 ? <Notice tone="ok" title="Nothing reported">Reports will appear here.</Notice> : data.questions.map((q) => (
        <section key={q.questionId} className="cardx stack" aria-label={q.stem}>
          <div className="row-between">
            <span className="sub">{topics.label(q.topicSlug)} · {q.itemId ? 'Studio question' : 'Sample question'}</span>
            <span>{q.pulled && <span className="badge off">Hidden from students</span>} <span className="badge">{q.count} report{q.count === 1 ? '' : 's'}</span></span>
          </div>
          <p style={{ margin: 0, whiteSpace: 'pre-line' }}><b>{q.stem}</b></p>
          <ol style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>{q.options.map((o) => <li key={o.key}>{o.key}. {o.text}{o.key === q.correctKey && <b> (marked correct)</b>}</li>)}</ol>
          <ul style={{ margin: 0, paddingLeft: 18 }}>{q.reports.map((r, i) => <li key={i}>{r.text}{r.note ? <>: “{r.note}”</> : null} <span className="sub">· {when(r.at)}</span></li>)}</ul>
          <div className="actions" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {q.itemId && <Link className="btn small" to={`/app/items/${q.itemId}`}>{q.pulled ? 'Open to approve or send back' : 'Open the question'}</Link>}
            {!(q.itemId && q.pulled) && <button className="btn small outline" disabled={busy === q.questionId} onClick={() => void resolve(q, 'dismiss', q.pulled ? 'Shown to students again' : 'Report closed')}>{q.pulled ? 'No problem: show it again' : 'No problem found'}</button>}
            {!q.itemId && <button className="btn small outline" disabled={busy === q.questionId} onClick={() => void resolve(q, 'switch_off', 'Question switched off')}>Switch the question off</button>}
          </div>
        </section>
      ))}
    </div>
  );
}
