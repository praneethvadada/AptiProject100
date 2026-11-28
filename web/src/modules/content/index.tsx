// Content studio module: writing, review, the mistake library and the Excel import (A-13..A-19).
import { Link, Route, Routes } from 'react-router-dom';
import { Notice, useLoad } from '../../components/ui';
import { ComingSoon, Loading, PageHead, Problem } from '../../shell/kit';
import { useSession } from '../../lib/session';
import type { ConsoleModule } from '../../shell/registry';
import { EditorPage } from './Editor';
import { ItemPage } from './ItemPage';
import { ItemsPage, ReviewPage } from './Items';
import { ImportPage, LibraryPage } from './LibraryImport';
import { ReportsPage } from './Reports';
import { studio, type Status } from './shared';

type Stats = { counts: { type: string; status: Status; n: number; mine: number }[]; publishedQuestions: number; reportedQuestions: number };

function Home() {
  const { user } = useSession();
  const reviewer = user?.role === 'content_reviewer';
  const { data, error, loading, reload } = useLoad(async () => (await studio.get('/stats')) as Stats, []);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const sum = (status: Status, mine = false) => data.counts.filter((c) => c.status === status).reduce((n, c) => n + (mine ? c.mine : c.n), 0);
  const tile = (n: number, label: string, to: string) => <Link key={label} className="card stat" to={to}><b>{n}</b><span>{label}</span></Link>;
  return (
    <div className="stack">
      <PageHead title={`Hello, ${user?.fullName.split(' ')[0]}`}>{reviewer ? <Link className="btn" to="/app/review">Open the review queue</Link> : <><Link className="btn" to="/app/items/new?type=question">New question</Link><Link className="btn outline" to="/app/items/new?type=concept_note">Write a lesson</Link></>}</PageHead>
      <div className="statgrid">
        {reviewer
          ? [tile(sum('in_review'), 'Waiting for review', '/app/review'), tile(data.reportedQuestions, 'Questions with reported problems', '/app/reports'), tile(sum('sent_back'), 'Sent back to writers', '/app/items?status=sent_back'), tile(data.publishedQuestions, 'Studio questions students see', '/app/items?type=question&status=approved')]
          : [tile(sum('draft', true), 'My drafts', '/app/items?mine=true&status=draft'), tile(sum('sent_back', true), 'Sent back to me', '/app/items?mine=true&status=sent_back'), tile(sum('in_review', true), 'My items in review', '/app/items?mine=true&status=in_review'), tile(sum('approved', true), 'My approved items', '/app/items?mine=true&status=approved')]}
      </div>
      {!reviewer && sum('sent_back', true) > 0 && <Notice tone="warn" title="A reviewer sent something back">Open it to read the note, fix it and send it again.</Notice>}
      <p className="subnote">{reviewer ? 'You approve content written by others. Nothing reaches students until it is approved.' : 'Write lessons (concept notes, formulas, solved examples), questions and the mistakes behind wrong answers. A reviewer approves them before students see them.'}</p>
    </div>
  );
}

const SoonSources = () => <ComingSoon title="Source library" text="Upload books, handouts and question banks; record who owns them and whether students may see them." ids="EX-01, EX-02" />;
const SoonStats = () => <ComingSoon title="Question statistics" text="See how questions behave with real students and which ones need a second look." ids="IQ-01..04" />;

export const contentModule: ConsoleModule = {
  id: 'content',
  title: 'Content studio',
  roles: ['content_author', 'content_reviewer'],
  menu: (role) => {
    const common = [{ to: '/app/items', label: 'Content', icon: 'square' as const }, { to: '/app/library', label: 'Mistake library', icon: 'alert' as const }, { to: '/app/import', label: 'Import', icon: 'tests' as const }];
    return role === 'content_reviewer'
      ? [{ to: '/app', label: 'Home', icon: 'home', end: true }, { to: '/app/review', label: 'Review queue', icon: 'check' }, { to: '/app/reports', label: 'Reported problems', icon: 'alert' }, ...common, { to: '/app/statistics', label: 'Question statistics', icon: 'chart', soon: true }]
      : [{ to: '/app', label: 'Home', icon: 'home', end: true }, ...common, { to: '/app/sources', label: 'Source library', icon: 'flag', soon: true }];
  },
  Routes: () => (
    <Routes>
      <Route index element={<Home />} />
      <Route path="items" element={<ItemsPage />} />
      <Route path="items/new" element={<EditorPage key="new" />} />
      <Route path="items/:id" element={<ItemPage />} />
      <Route path="items/:id/edit" element={<EditorPage />} />
      <Route path="review" element={<ReviewPage />} />
      <Route path="reports" element={<ReportsPage />} />
      <Route path="library" element={<LibraryPage />} />
      <Route path="import" element={<ImportPage />} />
      <Route path="sources" element={<SoonSources />} />
      <Route path="statistics" element={<SoonStats />} />
      <Route path="*" element={<Home />} />
    </Routes>
  ),
};
