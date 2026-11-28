// Trainer module. Owner: Raghuveer (Track B). The shell and the "my batches" screens below are the starting point.
import { Link, Route, Routes, useParams } from 'react-router-dom';
import { useLoad } from '../../components/ui';
import { Loading, PageHead, Problem, authedGet, when } from '../../shell/kit';
import { useSession } from '../../lib/session';
import type { ConsoleModule } from '../../shell/registry';
import { OpenTopicsPage } from './OpenTopics';
import { TestRoutes } from './tests';
import { ResultRoutes } from './results';
import { LiveRoutes } from './live';

function Home() {
  const { user } = useSession();
  const { data, error, loading, reload } = useLoad(() => authedGet('/trainer/batches'), []);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  return (
    <div className="stack">
      <PageHead title={`Hello, ${user?.fullName.split(' ')[0]}`} />
      <p className="subnote">You see only the batches the administrator has assigned to you.</p>
      {data.batches.length === 0 ? <p className="subnote">No batch is assigned to you yet. Ask your administrator.</p> : (
        <div className="tablewrap"><table className="tbl"><thead><tr><th>Batch</th><th>College</th><th>Programme</th><th>Students joined</th><th /></tr></thead><tbody>
          {data.batches.map((b: any) => (
            <tr key={b.id}><td><b>{b.name}</b></td><td>{b.collegeName}</td><td>{b.programmeWeeks} weeks · {b.hoursPerWeek} h a week</td><td>{b.joined} of {b.rosterCount}</td>
              <td className="actions"><Link className="link-btn" to={`/app/batches/${b.id}`}>Students</Link></td></tr>
          ))}</tbody></table></div>
      )}
    </div>
  );
}

function Batch() {
  const { id = '' } = useParams();
  const { data, error, loading, reload } = useLoad(() => authedGet(`/trainer/batches/${id}/students`), [id]);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  return (
    <div className="stack">
      <PageHead title={data.batch.name} crumbs={<><Link to="/app">My batches</Link> / {data.batch.name}</>} />
      <div className="tablewrap"><table className="tbl"><thead><tr><th>Roll number</th><th>Name</th><th>Status</th><th>Last sign-in</th></tr></thead><tbody>
        {data.students.map((s: any) => (
          <tr key={s.rosterId}><td><b>{s.rollNumber}</b></td><td>{s.fullName ?? '—'}</td><td><span className={`badge ${s.joined ? 'on' : ''}`}>{s.joined ? 'Joined' : 'Not yet'}</span></td><td>{when(s.lastLoginAt)}</td></tr>
        ))}</tbody></table></div>
    </div>
  );
}

export const trainerModule: ConsoleModule = {
  id: 'trainer',
  title: 'Trainer console',
  roles: ['trainer'],
  menu: () => [
    { to: '/app', label: 'My batches', icon: 'users', end: true },
    { to: '/app/open-topics', label: 'Open topics early', icon: 'lock' },
    { to: '/app/guides', label: 'Trainer guides', icon: 'square', soon: true },
    { to: '/app/live', label: 'Live session', icon: 'target' },
    { to: '/app/tests', label: 'Tests', icon: 'tests' },
    { to: '/app/results', label: 'Batch results', icon: 'chart' },
  ],
  Routes: () => <Routes><Route index element={<Home />} /><Route path="batches/:id" element={<Batch />} /><Route path="open-topics" element={<OpenTopicsPage />} /><Route path="tests/*" element={<TestRoutes />} /><Route path="results/*" element={<ResultRoutes />} /><Route path="live/*" element={<LiveRoutes />} /><Route path="*" element={<Home />} /></Routes>,
};
