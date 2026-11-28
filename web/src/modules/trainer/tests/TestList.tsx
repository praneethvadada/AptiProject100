import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Notice, useLoad } from '../../../components/ui';
import { Loading, PageHead, Problem } from '../../../shell/kit';
import { tests, typeLabel, type Summary } from './shared';

const FILTERS = [['', 'All'], ['draft', 'Drafts'], ['published', 'Published'], ['archived', 'Archived']] as const;

export function TestList() {
  const [status, setStatus] = useState('');
  const { data, error, loading, reload } = useLoad(async () => ((await tests.get(`/tests${status ? `?status=${status}` : ''}`)) as { tests: Summary[] }).tests, [status]);
  return (
    <div className="stack">
      <PageHead title="Tests"><Link className="btn" to="/app/tests/new">New test</Link></PageHead>
      <p className="subnote">Make a test, publish it, then schedule it for a batch. Published tests are shared between trainers; a draft is seen only by the person making it.</p>
      <div className="chips" role="group" aria-label="Which tests">{FILTERS.map(([v, label]) => <button key={v} type="button" className="chip" aria-pressed={status === v} onClick={() => setStatus(v)}>{label}</button>)}</div>
      {loading && !data ? <Loading /> : error || !data ? <Problem error={error} onRetry={reload} />
        : data.length === 0 ? <Notice tone="info" title="No test here yet">Choose “New test” to make one.</Notice> : (
          <div className="tablewrap"><table className="tbl" style={{ minWidth: 760 }}>
            <thead><tr><th>Test</th><th>Kind</th><th>Questions</th><th>Minutes</th><th>Status</th><th>Schedule</th></tr></thead>
            <tbody>{data.map((t) => (
              <tr key={t.id}>
                <td><Link to={`/app/tests/${t.id}`}><b>{t.title}</b></Link><div className="sub">{t.mine ? 'Made by you' : 'Made by someone else'}</div></td>
                <td>{typeLabel(t.type)}</td><td>{t.questions}</td><td>{t.minutes}</td>
                <td><span className={`badge ${t.status === 'published' ? 'on' : t.status === 'draft' ? 'role' : ''}`}>{t.status === 'published' ? 'Published' : t.status === 'draft' ? 'Draft' : 'Archived'}</span></td>
                <td className="sub">{t.status !== 'published' ? '—' : t.openings ? `${t.openings} open or coming` : t.type === 'topic' ? 'Open to all, any time' : 'Not scheduled'}</td>
              </tr>))}</tbody>
          </table></div>
        )}
    </div>
  );
}
