import { useMemo, useState, type FormEvent } from 'react';
import { ApiError, svc } from '../../lib/api';
import { useSession } from '../../lib/session';
import { Field, Notice, useLoad } from '../../components/ui';
import { Confirm, Loading, PageHead, Problem, authedGet, useToast, when } from '../../shell/kit';

const content = svc('content');
const progress = svc('analyticsprogress');

type Opening = { id: number; topicSlug: string; topicName: string; topicCode: string | null; scope: 'student' | 'batch'; scopeId: string; reason: string; openedBy: string; openedByRole: string;
  openedAt: string; active: boolean; revokedAt: string | null; revokeReason: string | null };

/** A trainer opens a locked topic early for one student or a whole batch. The reason is required and kept on record. */
export function OpenTopicsPage() {
  const { user } = useSession();
  const toast = useToast();
  const batches = useLoad(async () => ((await authedGet('/trainer/batches')).batches as any[]), []);
  const roadmap = useLoad(async () => ((await content.get('/roadmap')) as { tracks: { code: string; name: string }[]; topics: any[] }), []);
  const [batchId, setBatchId] = useState('');
  const [who, setWho] = useState<'batch' | 'student'>('batch');
  const [studentId, setStudentId] = useState('');
  const [topic, setTopic] = useState('');
  const [reason, setReason] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [withdraw, setWithdraw] = useState<Opening | null>(null);
  const [why, setWhy] = useState('');

  const chosen = batchId || batches.data?.[0]?.id || '';
  const roll = useLoad(async () => (chosen ? ((await authedGet(`/trainer/batches/${chosen}/students`)).students as any[]) : []), [chosen]);
  const list = useLoad(async () => (chosen ? ((await progress.get(`/openings?batchId=${chosen}${showOld ? '&includeWithdrawn=true' : ''}`)).openings as Opening[]) : []), [chosen, showOld]);
  const joined = (roll.data ?? []).filter((s) => s.userId);
  const nameOf = useMemo(() => new Map(joined.map((s) => [s.userId, `${s.rollNumber} · ${s.fullName ?? ''}`.trim()])), [roll.data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (batches.loading && !batches.data) return <Loading />;
  if (batches.error || !batches.data) return <Problem error={batches.error} onRetry={batches.reload} />;
  if (batches.data.length === 0) return <div className="stack"><PageHead title="Open topics early" /><Notice tone="info" title="No batch yet">No batch is assigned to you. Ask your administrator.</Notice></div>;

  const canSubmit = !!topic && reason.trim().length >= 3 && (who === 'batch' || !!studentId);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      await progress.post('/openings', { topicSlug: topic, scope: who, scopeId: who === 'batch' ? chosen : studentId, reason: reason.trim() });
      toast('Topic opened early'); setReason(''); setTopic(''); list.reload();
    } catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }
  const byWho = (o: Opening) => (o.openedBy === user?.id ? 'You' : o.openedByRole === 'admin' ? 'Administrator' : 'Another trainer');

  return (
    <div className="stack">
      <PageHead title="Open topics early" />
      <p className="subnote">A topic opens for a student when the topics it needs have reached Practised. If your batch is ahead, or one student needs a topic now, open it early here. A reason is required and stays on record. A student keeps a topic they have started even if you withdraw the opening.</p>

      <div className="card stack">
        <Field label="Batch"><select className="input" value={chosen} onChange={(e) => { setBatchId(e.target.value); setStudentId(''); }} style={{ maxWidth: 420 }}>
          {batches.data.map((b: any) => <option key={b.id} value={b.id}>{b.collegeName} · {b.name}</option>)}</select></Field>

        <form onSubmit={submit} noValidate className="stack">
          <div className="chips-wrap" role="group" aria-label="Who to open it for">
            <button type="button" className="chip" aria-pressed={who === 'batch'} onClick={() => setWho('batch')}>The whole batch</button>
            <button type="button" className="chip" aria-pressed={who === 'student'} onClick={() => setWho('student')}>One student</button>
          </div>
          {who === 'student' && (
            <Field label="Student" hint={joined.length ? undefined : 'No student in this batch has joined yet.'}>
              <select className="input" value={studentId} onChange={(e) => setStudentId(e.target.value)} style={{ maxWidth: 420 }}>
                <option value="">Choose a student</option>{joined.map((s) => <option key={s.userId} value={s.userId}>{s.rollNumber} · {s.fullName ?? ''}</option>)}</select></Field>
          )}
          <Field label="Topic to open">
            <select className="input" value={topic} onChange={(e) => setTopic(e.target.value)} style={{ maxWidth: 520 }}>
              <option value="">Choose a topic</option>
              {(roadmap.data?.tracks ?? []).map((t) => (
                <optgroup key={t.code} label={t.name}>
                  {roadmap.data!.topics.filter((x) => x.trackCode === t.code).sort((a, b) => String(a.code ?? '~').localeCompare(String(b.code ?? '~'), 'en', { numeric: true })).map((x) => <option key={x.slug} value={x.slug}>{x.code ? `${x.code} · ` : ''}{x.name} (week {x.week})</option>)}
                </optgroup>))}
            </select>
          </Field>
          <Field label="Reason" hint="For example: batch is ahead, revision week, catch-up class. 3 to 300 characters." error={err?.field('reason')}>
            <textarea className="input" rows={2} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} style={{ maxWidth: 520, height: 'auto', padding: 12 }} />
          </Field>
          {err && !err.field('reason') && <Notice tone="err" title="Not opened">{err.message}</Notice>}
          <div><button className="btn" disabled={busy || !canSubmit}>{busy ? 'Opening…' : 'Open topic'}</button></div>
        </form>
      </div>

      <div className="row-between" style={{ alignItems: 'center' }}>
        <h2 className="seth">Opened early in this batch</h2>
        <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} /><span>Show withdrawn</span></label>
      </div>
      {list.loading && !list.data ? <Loading /> : list.error || !list.data ? <Problem error={list.error} onRetry={list.reload} />
        : list.data.length === 0 ? <Notice tone="info" title="Nothing opened early">Topics you open early will be listed here.</Notice> : (
          <div className="tablewrap"><table className="tbl" style={{ minWidth: 820 }}>
            <thead><tr><th>Topic</th><th>For</th><th>Reason</th><th>Opened</th><th /></tr></thead>
            <tbody>{list.data.map((o) => (
              <tr key={o.id} style={o.active ? undefined : { opacity: 0.65 }}>
                <td><b>{o.topicCode ?? ''}</b> {o.topicName}</td>
                <td>{o.scope === 'batch' ? 'The whole batch' : nameOf.get(o.scopeId) ?? 'A student'}</td>
                <td>{o.reason}{!o.active && <div className="sub">Withdrawn {when(o.revokedAt)}{o.revokeReason ? `: ${o.revokeReason}` : ''}</div>}</td>
                <td className="sub">{when(o.openedAt)}<br />{byWho(o)}</td>
                <td className="actions">{o.active ? <button className="link-btn danger" onClick={() => { setWhy(''); setWithdraw(o); }}>Withdraw</button> : <span className="badge">Withdrawn</span>}</td>
              </tr>))}</tbody>
          </table></div>
        )}

      {withdraw && (
        <Confirm title="Withdraw this opening" danger label="Withdraw"
          text={<><span>{withdraw.topicName} will lock again for {withdraw.scope === 'batch' ? 'students in the batch' : 'this student'} who have not started it. The record is kept.</span>
            <input className="input" style={{ marginTop: 12 }} placeholder="Reason (optional)" value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} /></>}
          onClose={() => setWithdraw(null)}
          onConfirm={async () => { await progress.del(`/openings/${withdraw.id}`, why.trim() ? { reason: why.trim() } : {}); setWithdraw(null); toast('Opening withdrawn'); list.reload(); }} />
      )}
    </div>
  );
}
