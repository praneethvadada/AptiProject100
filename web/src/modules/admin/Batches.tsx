import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../lib/api';
import { Field, Notice, TextInput, useLoad } from '../../components/ui';
import { Confirm, Loading, Modal, PageHead, Problem, api, useToast } from '../../shell/kit';
import { JoinCodeModal } from './JoinCodeModal';

const WEEKS = [6, 8, 12, 16];

/* ---------- create / edit a batch ---------- */
function BatchModal({ batch, collegeId, colleges, onClose, onDone }: { batch?: any; collegeId?: string; colleges: any[]; onClose: () => void; onDone: (m: string, id?: string) => void }) {
  const [f, setF] = useState({
    collegeId: batch?.collegeId ?? collegeId ?? '', name: batch?.name ?? '', code: batch?.code ?? '', programmeWeeks: String(batch?.programmeWeeks ?? 12),
    hoursPerWeek: String(batch?.hoursPerWeek ?? 6), startsOn: batch?.startsOn ?? '', endsOn: batch?.endsOn ?? '', active: batch?.active ?? true,
  });
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const body = { name: f.name, code: f.code, programmeWeeks: Number(f.programmeWeeks), hoursPerWeek: Number(f.hoursPerWeek), startsOn: f.startsOn || undefined, endsOn: f.endsOn || undefined };
    try {
      if (batch) { await api.patch(`/admin/batches/${batch.id}`, { ...body, startsOn: f.startsOn || null, endsOn: f.endsOn || null, active: f.active }); onDone('Batch updated'); }
      else { const r = await api.post(`/admin/colleges/${f.collegeId}/batches`, body); onDone('Batch created', r.batch.id); }
    } catch (x) { setErr(x as ApiError); setBusy(false); }
  }
  return (
    <Modal title={batch ? 'Edit batch' : 'Add batch'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="College"><select className="input" value={f.collegeId} disabled={!!batch} onChange={set('collegeId')}><option value="">Choose a college</option>{colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Batch name" hint="For example: PO-2027 Section B" error={err?.field('name')}><TextInput value={f.name} onChange={set('name')} autoFocus invalid={!!err?.field('name')} /></Field>
        <div className="row2">
          <Field label="Programme length" hint="The default plan is 12 weeks; it is shortened or stretched for the batch." error={err?.field('programmeWeeks')}>
            <select className="input" value={f.programmeWeeks} onChange={set('programmeWeeks')}>{WEEKS.map((w) => <option key={w} value={w}>{w} weeks</option>)}</select></Field>
          <Field label="Hours a week" hint="Sizes each student's daily plan (default 6)" error={err?.field('hoursPerWeek')}><TextInput type="number" min={1} max={40} step="0.5" value={f.hoursPerWeek} onChange={set('hoursPerWeek')} /></Field>
        </div>
        <div className="row2">
          <Field label="Starts on (optional)"><TextInput type="date" value={f.startsOn} onChange={set('startsOn')} /></Field>
          <Field label="Ends on (optional)" error={err?.field('endsOn')}><TextInput type="date" value={f.endsOn} onChange={set('endsOn')} /></Field>
        </div>
        <Field label="Code (optional)"><TextInput value={f.code} onChange={set('code')} /></Field>
        {batch && <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /><span>Batch is active</span></label>}
        {err && !err.errors.length && <Notice tone="err">{err.message}</Notice>}
        <div className="foot"><button type="button" className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !f.name.trim() || !f.collegeId}>{busy ? 'Saving…' : 'Save'}</button></div>
      </form>
    </Modal>
  );
}

/* ---------- all batches ---------- */
export function BatchesPage() {
  const [sp, setSp] = useSearchParams();
  const collegeId = sp.get('college') ?? '';
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(async () => {
    const [b, c] = await Promise.all([api.get('/admin/batches'), api.get('/admin/colleges')]);
    return { batches: b.batches as any[], colleges: c.colleges as any[] };
  }, []);
  const [dlg, setDlg] = useState(false);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const list = data.batches.filter((b) => !collegeId || b.collegeId === collegeId);
  return (
    <div className="stack">
      <PageHead title="Batches"><button className="btn" onClick={() => setDlg(true)} disabled={!data.colleges.length}>Add batch</button></PageHead>
      <p className="subnote">A batch is a teaching group inside a college. It sets the programme length and weekly hours, has trainers, a roll list and join codes.</p>
      <div className="toolbar"><select className="input" aria-label="Filter by college" value={collegeId} onChange={(e) => setSp(e.target.value ? { college: e.target.value } : {})} style={{ maxWidth: 320 }}><option value="">All colleges</option>{data.colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      {list.length === 0 ? <Notice tone="info" title="No batches yet">{data.colleges.length ? 'Add a batch to group the students of a college.' : 'Add a college first, then its batches.'}</Notice> : (
        <div className="tablewrap"><table className="tbl" style={{ minWidth: 780 }}><thead><tr><th>Batch</th><th>College</th><th>Programme</th><th>Students</th><th>Trainers</th><th>Status</th><th /></tr></thead><tbody>
          {list.map((b) => (
            <tr key={b.id}><td><Link to={`/app/batches/${b.id}`}><b>{b.name}</b></Link></td><td>{b.collegeName}</td><td>{b.programmeWeeks} weeks · {b.hoursPerWeek} h a week</td>
              <td>{b.joined} joined of {b.rosterCount}</td><td>{b.trainerCount}</td><td><span className={`badge ${b.active ? 'on' : 'off'}`}>{b.active ? 'Active' : 'Inactive'}</span></td>
              <td className="actions"><Link className="link-btn" to={`/app/batches/${b.id}`}>Open</Link></td></tr>
          ))}</tbody></table></div>
      )}
      {dlg && <BatchModal collegeId={collegeId} colleges={data.colleges} onClose={() => setDlg(false)} onDone={(m, id) => { setDlg(false); toast(m); if (id) nav(`/app/batches/${id}`); else reload(); }} />}
    </div>
  );
}

/* ---------- add students of the college to the batch ---------- */
function AddStudents({ batch, onClose, onDone }: { batch: any; onClose: () => void; onDone: (m: string) => void }) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [typing, setTyping] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(typing), 300); return () => clearTimeout(t); }, [typing]);
  const list = useLoad(() => api.get(`/admin/colleges/${batch.collegeId}/students?unassigned=true&limit=100${q ? `&search=${encodeURIComponent(q)}` : ''}`), [q]);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  async function add() {
    setBusy(true); setErr(null);
    try { const r = await api.post(`/admin/batches/${batch.id}/students`, { studentIds: [...picked] }); onDone(`${r.assigned} students added`); } catch (x) { setErr(x as ApiError); setBusy(false); }
  }
  const students: any[] = list.data?.students ?? [];
  return (
    <Modal title="Add students to this batch" wide onClose={onClose}>
      <p className="subnote">Students of {batch.collegeName} who are not in a batch yet.</p>
      <div className="toolbar"><input className="input" type="search" placeholder="Search roll number or name" aria-label="Search students" value={typing} onChange={(e) => setTyping(e.target.value)} /></div>
      {list.loading && !list.data ? <Loading /> : students.length === 0 ? <Notice tone="info">No students without a batch{q ? ' match your search' : ''}.</Notice> : (
        <div className="tablewrap" style={{ maxHeight: 320, overflowY: 'auto' }}><table className="tbl" style={{ minWidth: 420 }}><tbody>
          {students.map((s) => (
            <tr key={s.id}><td style={{ width: 44 }}><input type="checkbox" aria-label={`Select ${s.rollNumber}`} checked={picked.has(s.id)} onChange={() => toggle(s.id)} /></td><td><b>{s.rollNumber}</b></td><td>{s.fullName ?? '—'}</td><td className="sub">{s.branchName}</td></tr>
          ))}</tbody></table></div>
      )}
      {err && <Notice tone="err">{err.message}</Notice>}
      <div className="foot"><button className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={!picked.size || busy} onClick={() => void add()}>{busy ? 'Adding…' : `Add ${picked.size || ''} selected`}</button></div>
    </Modal>
  );
}

/* ---------- one batch ---------- */
export function BatchPage() {
  const { id = '' } = useParams();
  const toast = useToast();
  const nav = useNavigate();
  const { data, error, loading, reload } = useLoad(async () => {
    const [b, c, t] = await Promise.all([api.get(`/admin/batches/${id}`), api.get('/admin/colleges'), api.get('/admin/users?role=trainer&limit=100')]);
    const roster = await api.get(`/admin/batches/${id}/students?limit=100`);
    return { ...b, colleges: c.colleges as any[], allTrainers: t.users as any[], roster };
  }, [id]);
  const [dlg, setDlg] = useState<null | 'edit' | 'delete' | 'code' | 'students'>(null);
  const [pick, setPick] = useState('');
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const b = data.batch;
  const done = (m: string) => { setDlg(null); toast(m); reload(); };
  const free = data.allTrainers.filter((t: any) => !data.trainers.some((x: any) => x.id === t.id));
  async function addTrainer() { if (!pick) return; try { await api.post(`/admin/batches/${id}/trainers`, { userId: pick }); setPick(''); toast('Trainer assigned'); reload(); } catch (e) { toast((e as ApiError).message); } }
  async function removeTrainer(uid: string) { await api.del(`/admin/batches/${id}/trainers/${uid}`); toast('Trainer removed'); reload(); }
  async function removeStudent(sid: string) { await api.del(`/admin/batches/${id}/students/${sid}`); toast('Student removed from batch'); reload(); }

  return (
    <div className="stack">
      <PageHead title={b.name} crumbs={<><Link to="/app/batches">Batches</Link> / {b.collegeName}</>}>
        <button className="btn outline" onClick={() => setDlg('edit')}>Edit</button>
        <button className="btn outline" onClick={() => setDlg('delete')}>Delete</button>
      </PageHead>
      <section className="cardx"><div className="kv"><div><small>College</small><b>{b.collegeName}</b></div><div><small>Programme</small><b>{b.programmeWeeks} weeks · {b.hoursPerWeek} h a week</b></div>
        <div><small>Dates</small><b>{b.startsOn ?? '—'} to {b.endsOn ?? '—'}</b></div><div><small>Status</small><b>{b.active ? 'Active' : 'Inactive'}</b></div></div></section>

      <section className="cardx"><h2>Trainers</h2>
        <p className="subnote" style={{ marginBottom: 10 }}>A trainer sees only the batches assigned here.</p>
        {data.trainers.length === 0 ? <p className="subnote">No trainer assigned yet.</p> : <div className="chips-wrap" style={{ marginBottom: 12 }}>{data.trainers.map((t: any) => <span key={t.id} className="pill purple">{t.fullName}<button className="link-btn" style={{ padding: '0 0 0 6px' }} onClick={() => void removeTrainer(t.id)} aria-label={`Remove ${t.fullName}`}>✕</button></span>)}</div>}
        <div className="toolbar" style={{ margin: 0 }}><select className="input" aria-label="Choose a trainer" value={pick} onChange={(e) => setPick(e.target.value)} style={{ maxWidth: 300 }}><option value="">{free.length ? 'Choose a trainer' : 'No other trainer accounts'}</option>{free.map((t: any) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</select>
          <button className="btn small" disabled={!pick} onClick={() => void addTrainer()}>Assign</button>{!data.allTrainers.length && <Link className="link-btn" to="/app/people">Add a trainer account</Link>}</div>
      </section>

      <section className="cardx"><div className="row-between" style={{ alignItems: 'center' }}><h2>Join codes</h2><button className="btn small" onClick={() => setDlg('code')}>Create code</button></div>
        {data.joinCodes.length === 0 ? <p className="subnote">No join code for this batch yet. Create one and give it to the students.</p> : (
          <div className="tablewrap"><table className="tbl" style={{ minWidth: 420 }}><tbody>{data.joinCodes.map((c: any) => <tr key={c.id}><td><b>{c.code}</b></td><td>{c.label}</td><td>{c.validUntil ?? 'No end'}</td><td><span className={`badge ${c.active ? 'on' : 'off'}`}>{c.active ? 'Active' : 'Paused'}</span></td></tr>)}</tbody></table></div>
        )}
      </section>

      <section className="cardx"><div className="row-between" style={{ alignItems: 'center' }}><h2>Students ({b.rosterCount})</h2><button className="btn small" onClick={() => setDlg('students')}>Add students</button></div>
        <p className="subnote" style={{ marginBottom: 10 }}>The roll list of this batch. {b.joined} have joined so far.</p>
        {data.roster.students.length === 0 ? <p className="subnote">No students in this batch yet.</p> : (
          <div className="tablewrap"><table className="tbl" style={{ minWidth: 520 }}><thead><tr><th>Roll number</th><th>Name</th><th>Branch</th><th>Account</th><th /></tr></thead><tbody>
            {data.roster.students.map((s: any) => <tr key={s.id}><td><b>{s.rollNumber}</b></td><td>{s.fullName ?? '—'}</td><td>{s.branchName}</td><td><span className={`badge ${s.registered ? 'on' : ''}`}>{s.registered ? 'Joined' : 'Not yet'}</span></td>
              <td className="actions"><button className="link-btn danger" onClick={() => void removeStudent(s.id)}>Remove</button></td></tr>)}</tbody></table></div>
        )}
      </section>

      {dlg === 'edit' && <BatchModal batch={b} colleges={data.colleges} onClose={() => setDlg(null)} onDone={done} />}
      {dlg === 'students' && <AddStudents batch={b} onClose={() => setDlg(null)} onDone={done} />}
      {dlg === 'code' && <JoinCodeModal prefill={{ collegeId: b.collegeId, batchId: b.id, label: `${b.collegeName}, ${b.name}`, programme: b.name }} onClose={() => setDlg(null)} onDone={done} />}
      {dlg === 'delete' && <Confirm danger title="Delete batch?" label="Delete" onClose={() => setDlg(null)} text={<>Delete <b>{b.name}</b>? This only works while no student has joined it. Otherwise mark it inactive.</>}
        onConfirm={async () => { await api.del(`/admin/batches/${id}`); toast('Batch deleted'); nav('/app/batches'); }} />}
    </div>
  );
}
