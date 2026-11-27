// Batch results: for trainers, their own batches; for administrators, any batch or every student.
import { Link, Route, Routes, useParams } from 'react-router-dom';
import { Notice, useLoad } from '../../../components/ui';
import { Loading, PageHead, Problem, authedGet, when } from '../../../shell/kit';
import { useSession } from '../../../lib/session';
import { tests, typeLabel } from '../tests/shared';
import { ReportPage } from './ReportPage';
import type { GroupTests } from './shared';

function Groups() {
  const { user } = useSession();
  const admin = user?.role === 'admin';
  const { data, error, loading, reload } = useLoad(() => authedGet('/trainer/batches'), []);
  return (
    <div className="stack">
      <PageHead title="Batch results" />
      <p className="subnote">{admin ? 'Choose a batch, or every student, then a test.' : 'Choose one of your batches, then a test.'}</p>
      {loading && !data ? <Loading /> : error || !data ? <Problem error={error} onRetry={reload} />
        : data.batches.length === 0 && !admin ? <Notice tone="info" title="No batch is assigned to you yet">Ask your administrator.</Notice> : (
          <div className="tablewrap"><table className="tbl"><thead><tr><th>Batch</th><th>College</th><th>Students joined</th></tr></thead><tbody>
            {admin && <tr><td><Link to="/app/results/all"><b>Every student</b></Link></td><td className="sub">All colleges</td><td>—</td></tr>}
            {data.batches.map((b: any) => <tr key={b.id}><td><Link to={`/app/results/${b.id}`}><b>{b.name}</b></Link></td><td>{b.collegeName}</td><td>{b.joined === undefined ? '—' : `${b.joined} of ${b.rosterCount}`}</td></tr>)}
          </tbody></table></div>
        )}
    </div>
  );
}

function GroupPage() {
  const { batchId = '' } = useParams();
  const { data, error, loading, reload } = useLoad(async () => (await tests.get(`/batch-results/${batchId}`)) as GroupTests, [batchId]);
  if (loading) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  return (
    <div className="stack">
      <PageHead title={data.batch.name} crumbs={<><Link to="/app/results">Batch results</Link> / {data.batch.name}</>}>
        <button className="btn outline" onClick={reload}>Refresh</button>
      </PageHead>
      {data.students !== null && <p className="subnote">{data.students} student{data.students === 1 ? ' has' : 's have'} joined this batch.</p>}
      {data.tests.length === 0 ? <Notice tone="info" title="No test yet">Results appear here once a test is scheduled for this batch, or one of its students takes a test.</Notice> : (
        <div className="tablewrap"><table className="tbl">
          <thead><tr><th>Test</th><th>Kind</th><th>Finished</th><th>Writing now</th><th>Last finished</th></tr></thead>
          <tbody>{data.tests.map((t) => (
            <tr key={t.id}>
              <td><Link to={`/app/results/${batchId}/${t.id}`}><b>{t.title}</b></Link>{t.status === 'archived' && <div className="sub">Archived</div>}</td>
              <td>{typeLabel(t.type)}</td><td>{data.students === null ? t.taken : `${t.taken} of ${data.students}`}</td><td>{t.writing || '—'}</td><td>{when(t.lastFinishedAt)}</td>
            </tr>))}</tbody>
        </table></div>
      )}
    </div>
  );
}

export const ResultRoutes = () => <Routes><Route index element={<Groups />} /><Route path=":batchId" element={<GroupPage />} /><Route path=":batchId/:testId" element={<ReportPage />} /></Routes>;
