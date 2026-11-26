import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Notice, useLoad } from '../../components/ui';
import { Loading, PageHead, Pager, Problem, when } from '../../shell/kit';
import { LEVELS, STATUS_LABEL, StatusBadge, TYPE_LABEL, TopicSelect, studio, useTopics, type Flag, type ItemType, type Status } from './shared';

const kindOf = (i: { type: ItemType; level: number | null; pool: string | null; order?: number | null }) =>
  i.type === 'question' ? `Question · ${LEVELS[i.level ?? 1]}${i.pool === 'assessment' ? ' · assessment pool' : ''}` : i.type === 'misconception' ? 'Mistake' : `${TYPE_LABEL[i.type]} · place ${i.order ?? 1}`;

export type Row = { id: string; type: ItemType; topicSlug: string; status: Status; version: number; publishedVersion: number | null; origin: string; title: string; level: number | null; pool: string | null; order?: number | null;
  flags: Flag[]; createdByName: string | null; mine: boolean; submittedAt: string | null; updatedAt: string; reviewNote: string | null; canApprove?: boolean };

export const FlagBadges = ({ flags }: { flags: Flag[] }) => (flags.length === 0 ? null : (
  <div className="sub" style={{ color: 'var(--warn-ink)' }} title={flags.map((f) => f.message).join('\n')}>⚠ {flags.length === 1 ? flags[0].message : `${flags.length} things to check`}</div>
));

/** Everything in the studio: questions and mistakes, with filters. */
export function ItemsPage() {
  const [sp, setSp] = useSearchParams();
  const topics = useTopics();
  const [search, setSearch] = useState(sp.get('search') ?? '');
  const f = { type: sp.get('type') ?? '', status: sp.get('status') ?? '', topic: sp.get('topic') ?? '', mine: sp.get('mine') === 'true', search: sp.get('search') ?? '', page: Number(sp.get('page') ?? 1) };
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n, { replace: true }); };
  const qs = new URLSearchParams({ ...(f.type && { type: f.type }), ...(f.status && { status: f.status }), ...(f.topic && { topic: f.topic }), ...(f.mine && { mine: 'true' }), ...(f.search && { search: f.search }), page: String(f.page), limit: '25' }).toString();
  const { data, error, loading, reload } = useLoad(async () => (await studio.get(`/items?${qs}`)) as { items: Row[]; total: number }, [qs]);

  return (
    <div className="stack">
      <PageHead title="Content">
        <Link className="btn" to={`/app/items/new?type=question${f.topic ? `&topic=${f.topic}` : ''}`}>New question</Link>
      </PageHead>
      <div className="chips-wrap" aria-label="Write something else">{(['concept_note', 'formula_card', 'solved_example', 'misconception'] as const).map((t) => <Link key={t} className="btn outline small" to={`/app/items/new?type=${t}${f.topic ? `&topic=${f.topic}` : ''}`}>New {TYPE_LABEL[t].toLowerCase()}</Link>)}</div>
      <div className="toolbar">
        <select className="input" aria-label="Kind" value={f.type} onChange={(e) => set('type', e.target.value)} style={{ maxWidth: 180 }}><option value="">Every kind</option>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="input" aria-label="Status" value={f.status} onChange={(e) => set('status', e.target.value)} style={{ maxWidth: 170 }}><option value="">Any status</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <div style={{ minWidth: 240, maxWidth: 320, flex: 1 }}><TopicSelect value={f.topic} onChange={(v) => set('topic', v)} tracks={topics.tracks} topics={topics.topics} all="All topics" /></div>
        <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={f.mine} onChange={(e) => set('mine', e.target.checked ? 'true' : '')} /><span>Only mine</span></label>
        <form onSubmit={(e) => { e.preventDefault(); set('search', search.trim()); }} style={{ display: 'flex', gap: 8 }}>
          <input className="input" aria-label="Search" placeholder="Search words or codes" value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth: 220 }} /><button className="btn outline small">Search</button></form>
      </div>
      {loading && !data ? <Loading /> : error || !data ? <Problem error={error} onRetry={reload} /> : data.total === 0 ? <Notice tone="info" title="Nothing here yet">Write a question, or import a question bank from Excel.</Notice> : (
        <>
          <div className="tablewrap"><table className="tbl" style={{ minWidth: 820 }}>
            <thead><tr><th>Item</th><th>Topic</th><th>Status</th><th>Written by</th><th>Changed</th></tr></thead>
            <tbody>{data.items.map((i) => (
              <tr key={i.id}>
                <td style={{ maxWidth: 420 }}><Link to={`/app/items/${i.id}`}><b>{i.title || '(no text yet)'}</b></Link><div className="sub">{kindOf(i)}{i.origin !== 'manual' ? ` · ${i.origin === 'excel' ? 'from Excel' : 'sample'}` : ''}</div><FlagBadges flags={i.flags} /></td>
                <td className="sub">{topics.label(i.topicSlug)}</td>
                <td><StatusBadge status={i.status} version={i.version} publishedVersion={i.publishedVersion} /></td>
                <td className="sub">{i.mine ? 'You' : i.createdByName ?? '—'}</td><td className="sub">{when(i.updatedAt)}</td>
              </tr>))}</tbody></table></div>
          <Pager page={f.page} limit={25} total={data.total} onPage={(p) => set('page', String(p))} />
        </>
      )}
    </div>
  );
}

/** Waiting for a reviewer: flagged items first, then the ones waiting longest. */
export function ReviewPage() {
  const topics = useTopics();
  const { data, error, loading, reload } = useLoad(async () => (await studio.get('/review-queue')) as { items: Row[] }, []);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  return (
    <div className="stack">
      <PageHead title="Review queue" />
      <p className="subnote">Items with something to check come first, then the ones waiting longest. You cannot approve work you wrote or sent in yourself.</p>
      {data.items.length === 0 ? <Notice tone="ok" title="Nothing is waiting">New and changed items appear here when they are sent for review.</Notice> : (
        <div className="tablewrap"><table className="tbl" style={{ minWidth: 760 }}>
          <thead><tr><th>Item</th><th>Topic</th><th>Written by</th><th>Sent</th><th /></tr></thead>
          <tbody>{data.items.map((i) => (
            <tr key={i.id}>
              <td style={{ maxWidth: 440 }}><Link to={`/app/items/${i.id}`}><b>{i.title}</b></Link><div className="sub">{kindOf(i)}{i.origin === 'excel' ? ' · from Excel' : ''}</div><FlagBadges flags={i.flags} /></td>
              <td className="sub">{topics.label(i.topicSlug)}</td><td className="sub">{i.mine ? 'You' : i.createdByName ?? '—'}</td><td className="sub">{when(i.submittedAt)}</td>
              <td className="actions">{i.canApprove ? <Link className="link-btn" to={`/app/items/${i.id}`}>Review</Link> : <span className="badge">Needs another reviewer</span>}</td>
            </tr>))}</tbody></table></div>
      )}
    </div>
  );
}
