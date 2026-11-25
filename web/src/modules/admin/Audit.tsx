import { useState } from 'react';
import { Notice, useLoad } from '../../components/ui';
import { Loading, PageHead, Pager, Problem, api, roleLabel } from '../../shell/kit';

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Who changed what and when. Every change an administrator makes is recorded automatically. */
export function AuditPage() {
  const [page, setPage] = useState(1);
  const [entityType, setEntityType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const qs = `page=${page}&limit=25${entityType ? `&entityType=${entityType}` : ''}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}`;
  const { data, error, loading, reload } = useLoad(() => api.get(`/admin/audit?${qs}`), [qs]);
  const reset = (fn: () => void) => { fn(); setPage(1); };
  return (
    <div className="stack">
      <PageHead title="Audit log" />
      <p className="subnote">Every change made in the admin console, with who made it and when. Read-only.</p>
      <div className="toolbar">
        <select className="input" aria-label="What was changed" value={entityType} onChange={(e) => reset(() => setEntityType(e.target.value))} style={{ maxWidth: 220 }}>
          <option value="">Everything</option>{(data?.entityTypes ?? []).map((t: string) => <option key={t} value={t}>{roleLabel(t)}</option>)}
        </select>
        <label className="subnote">From <input className="input" type="date" value={from} onChange={(e) => reset(() => setFrom(e.target.value))} style={{ width: 170 }} /></label>
        <label className="subnote">To <input className="input" type="date" value={to} onChange={(e) => reset(() => setTo(e.target.value))} style={{ width: 170 }} /></label>
      </div>
      {loading && !data ? <Loading /> : error || !data ? <Problem error={error} onRetry={reload} /> : (
        <>
          {data.total === 0 ? <Notice tone="info" title="Nothing recorded yet">Changes appear here as soon as someone adds, edits or deletes something.</Notice> : (
            <div className="tablewrap"><table className="tbl" style={{ minWidth: 760 }}><thead><tr><th>When</th><th>Who</th><th>What</th><th>Item</th><th /></tr></thead><tbody>
              {data.entries.map((e: any) => (
                <>
                  <tr key={e.id}><td>{when(e.at)}</td><td><b>{e.actorName ?? 'Unknown'}</b><div className="sub">{roleLabel(e.actorRole ?? '')}</div></td>
                    <td><span className="badge">{e.action}</span> {roleLabel(e.entityType ?? '')}</td><td className="sub">{e.entityId ? e.entityId.slice(0, 8) : '—'}</td>
                    <td className="actions"><button className="link-btn" onClick={() => setOpen(open === e.id ? null : e.id)}>{open === e.id ? 'Hide' : 'Details'}</button></td></tr>
                  {open === e.id && <tr key={`${e.id}-d`}><td colSpan={5}><div className="sub" style={{ marginBottom: 6 }}>{e.method} {e.path}</div><pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '.85rem' }}>{JSON.stringify(e.details.request ?? e.details, null, 2)}</pre></td></tr>}
                </>
              ))}</tbody></table></div>
          )}
          <Pager page={page} limit={25} total={data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
