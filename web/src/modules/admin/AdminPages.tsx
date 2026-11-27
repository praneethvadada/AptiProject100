import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';
import { Field, Icon, Notice, TextInput, useLoad } from '../../components/ui';
import { BatchPage, BatchesPage } from './Batches';
import { JoinCodeModal } from './JoinCodeModal';
import { AuditPage } from './Audit';
import { RoadmapPage } from './Roadmap';
import { SettingsPage } from './Settings';
import { PatternsPage } from './Patterns';
import { TestRoutes } from '../trainer/tests';
import { ResultRoutes } from '../trainer/results';
import { Confirm, Loading, Modal, PageHead, Pager, Problem, api, csvCell, download, roleLabel, useToast, when } from '../../shell/kit';

function NameCodeModal({ title, initial, withDomains, onSave, onClose }: { title: string; initial?: { name: string; code: string | null; emailDomains?: string[] }; withDomains?: boolean; onSave: (v: { name: string; code: string; domains: string[] }) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [code, setCode] = useState(initial?.code ?? '');
  const [domains, setDomains] = useState((initial?.emailDomains ?? []).join(', '));
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); setErr(null); try { await onSave({ name, code, domains: domains.split(/[\s,;]+/).filter(Boolean) }); } catch (x) { setErr(x as ApiError); setBusy(false); } }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Name" error={err?.field('name')}><TextInput value={name} onChange={(e) => setName(e.target.value)} autoFocus invalid={!!err?.field('name')} /></Field>
        <Field label="Code (optional)" error={err?.field('code')}><TextInput value={code} onChange={(e) => setCode(e.target.value)} /></Field>
        {withDomains && <Field label="Student email domains (optional)" hint="Students sign in with a code sent to their college email, for example campus.edu. Separate several with commas." error={err?.field('emailDomains') ?? err?.field('emailDomains.0')}><TextInput value={domains} onChange={(e) => setDomains(e.target.value)} placeholder="campus.edu" /></Field>}
        {err && !err.errors.length && <Notice tone="err">{err.message}</Notice>}
        <div className="foot"><button type="button" className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save'}</button></div>
      </form>
    </Modal>
  );
}

/* ============ Overview ============ */
function Overview() {
  const { data, error, loading, reload } = useLoad(async () => {
    const [c, u, j, e] = await Promise.all([api.get('/admin/colleges'), api.get('/admin/users?limit=1'), api.get('/admin/join-codes'), api.get('/admin/enquiries')]);
    return { colleges: c.colleges as any[], people: u.total as number, codes: j.joinCodes as any[], enquiries: e.enquiries as any[] };
  }, []);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const branches = data.colleges.reduce((n, c) => n + c.branchCount, 0);
  const students = data.colleges.reduce((n, c) => n + c.studentCount, 0);
  const steps = [
    ['Add a college', data.colleges.length > 0, '/app/colleges'],
    ['Add its branches', branches > 0, '/app/colleges'],
    ['Add students to the master list', students > 0, '/app/colleges'],
    ['Create a join code', data.codes.length > 0, '/app/join-codes'],
    ['Add staff (authors, reviewers, coordinators, trainers)', data.people > 1, '/app/people'],
  ] as const;
  return (
    <div className="stack">
      <PageHead title="Overview" />
      <div className="stat-grid">
        <Link className="stat" to="/app/colleges"><b>{data.colleges.length}</b><span>Colleges · {branches} branches</span></Link>
        <Link className="stat" to="/app/colleges"><b>{students}</b><span>Students on master lists</span></Link>
        <Link className="stat" to="/app/join-codes"><b>{data.codes.filter((c) => c.active).length}</b><span>Active join codes</span></Link>
        <Link className="stat" to="/app/people"><b>{data.people}</b><span>Accounts</span></Link>
        <Link className="stat" to="/app/enquiries"><b>{data.enquiries.length}</b><span>Institution enquiries</span></Link>
      </div>
      <section className="cardx"><h2>Getting started</h2>
        <ul className="checklist">{steps.map(([t, done, to]) => <li key={t}><span className="box" style={done ? { background: 'var(--teal)', borderColor: 'var(--teal)' } : undefined}>{done && <Icon name="check" size={18} />}</span><span style={{ flex: 1 }}>{t}</span>{!done && <Link className="link-btn" to={to}>Go</Link>}</li>)}</ul></section>
    </div>
  );
}

/* ============ Colleges ============ */
function Colleges() {
  const { data, error, loading, reload } = useLoad(() => api.get('/admin/colleges'), []);
  const toast = useToast();
  const [dlg, setDlg] = useState<null | { kind: 'new' } | { kind: 'edit' | 'delete'; c: any }>(null);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const done = (m: string) => { setDlg(null); toast(m); reload(); };
  return (
    <div className="stack">
      <PageHead title="Colleges"><button className="btn" onClick={() => setDlg({ kind: 'new' })}>Add college</button></PageHead>
      {data.colleges.length === 0 ? <Notice tone="info" title="No colleges yet">Add your first college, then its branches and students.</Notice> : (
        <div className="tablewrap"><table className="tbl"><thead><tr><th>College</th><th>Code</th><th>Email domains</th><th>Branches</th><th>Students</th><th /></tr></thead><tbody>
          {data.colleges.map((c: any) => (
            <tr key={c.id}><td><Link to={`/app/colleges/${c.id}`}><b>{c.name}</b></Link></td><td>{c.code ?? '—'}</td><td>{c.emailDomains?.length ? c.emailDomains.join(', ') : '—'}</td><td>{c.branchCount}</td><td>{c.studentCount}</td>
              <td className="actions"><Link className="link-btn" to={`/app/colleges/${c.id}`}>Open</Link><button className="link-btn" onClick={() => setDlg({ kind: 'edit', c })}>Edit</button><button className="link-btn danger" onClick={() => setDlg({ kind: 'delete', c })}>Delete</button></td></tr>
          ))}</tbody></table></div>
      )}
      {dlg?.kind === 'new' && <NameCodeModal title="Add college" withDomains onClose={() => setDlg(null)} onSave={async (v) => { await api.post('/admin/colleges', { name: v.name, code: v.code, emailDomains: v.domains }); done('College added'); }} />}
      {dlg?.kind === 'edit' && <NameCodeModal title="Edit college" withDomains initial={dlg.c} onClose={() => setDlg(null)} onSave={async (v) => { await api.patch(`/admin/colleges/${dlg.c.id}`, { name: v.name, code: v.code, emailDomains: v.domains }); done('College updated'); }} />}
      {dlg?.kind === 'delete' && <Confirm danger title="Delete college?" label="Delete" onClose={() => setDlg(null)} text={<>Delete <b>{dlg.c.name}</b>? This only works when it has no branches or students.</>} onConfirm={async () => { await api.del(`/admin/colleges/${dlg.c.id}`); done('College deleted'); }} />}
    </div>
  );
}

/* ============ One college: its branches ============ */
function College() {
  const { id = '' } = useParams();
  const { data, error, loading, reload } = useLoad(async () => {
    const [c, b] = await Promise.all([api.get(`/admin/colleges/${id}`), api.get(`/admin/colleges/${id}/branches`)]);
    return { college: c.college, branches: b.branches as any[] };
  }, [id]);
  const toast = useToast();
  const [dlg, setDlg] = useState<null | { kind: 'new' } | { kind: 'edit' | 'delete'; b: any }>(null);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const done = (m: string) => { setDlg(null); toast(m); reload(); };
  return (
    <div className="stack">
      <PageHead title={data.college.name} crumbs={<><Link to="/app/colleges">Colleges</Link> / {data.college.name}</>}><Link className="btn outline" to={`/app/batches?college=${id}`}>Batches</Link><button className="btn" onClick={() => setDlg({ kind: 'new' })}>Add branch</button></PageHead>
      {data.branches.length === 0 ? <Notice tone="info" title="No branches yet">Add the branches (departments or courses) of this college.</Notice> : (
        <div className="tablewrap"><table className="tbl"><thead><tr><th>Branch</th><th>Code</th><th>Students</th><th /></tr></thead><tbody>
          {data.branches.map((b: any) => (
            <tr key={b.id}><td><Link to={`/app/branches/${b.id}`}><b>{b.name}</b></Link></td><td>{b.code ?? '—'}</td><td>{b.studentCount}</td>
              <td className="actions"><Link className="link-btn" to={`/app/branches/${b.id}`}>Students</Link><button className="link-btn" onClick={() => setDlg({ kind: 'edit', b })}>Edit</button><button className="link-btn danger" onClick={() => setDlg({ kind: 'delete', b })}>Delete</button></td></tr>
          ))}</tbody></table></div>
      )}
      {dlg?.kind === 'new' && <NameCodeModal title="Add branch" onClose={() => setDlg(null)} onSave={async (v) => { await api.post(`/admin/colleges/${id}/branches`, { name: v.name, code: v.code }); done('Branch added'); }} />}
      {dlg?.kind === 'edit' && <NameCodeModal title="Edit branch" initial={dlg.b} onClose={() => setDlg(null)} onSave={async (v) => { await api.patch(`/admin/branches/${dlg.b.id}`, { name: v.name, code: v.code }); done('Branch updated'); }} />}
      {dlg?.kind === 'delete' && <Confirm danger title="Delete branch?" label="Delete" onClose={() => setDlg(null)} text={<>Delete <b>{dlg.b.name}</b>? This only works when it has no students.</>} onConfirm={async () => { await api.del(`/admin/branches/${dlg.b.id}`); done('Branch deleted'); }} />}
    </div>
  );
}

/* ============ One branch: master students ============ */
function StudentModal({ branchId, student, onClose, onDone }: { branchId: string; student?: any; onClose: () => void; onDone: (m: string) => void }) {
  const [f, setF] = useState({ rollNumber: student?.rollNumber ?? '', fullName: student?.fullName ?? '', email: student?.email ?? '', phone: student?.phone ?? '' });
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      if (student) await api.patch(`/admin/students/${student.id}`, f); else await api.post(`/admin/branches/${branchId}/students`, f);
      onDone(student ? 'Student updated' : 'Student added');
    } catch (x) { setErr(x as ApiError); setBusy(false); }
  }
  return (
    <Modal title={student ? 'Edit student' : 'Add student'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Roll number / registration number" error={err?.field('rollNumber')}><TextInput value={f.rollNumber} onChange={set('rollNumber')} autoFocus invalid={!!err?.field('rollNumber')} /></Field>
        <Field label="Name (optional)" error={err?.field('fullName')}><TextInput value={f.fullName} onChange={set('fullName')} /></Field>
        <Field label="Email (optional)" error={err?.field('email')}><TextInput type="email" value={f.email} onChange={set('email')} invalid={!!err?.field('email')} /></Field>
        <Field label="Mobile (optional)" error={err?.field('phone')}><TextInput type="tel" value={f.phone} onChange={set('phone')} invalid={!!err?.field('phone')} /></Field>
        {student?.registered && <Notice tone="info">This student has signed up. Changes here also update their account.</Notice>}
        {err && !err.errors.length && <Notice tone="err">{err.message}</Notice>}
        <div className="foot"><button type="button" className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !f.rollNumber.trim()}>{busy ? 'Saving…' : 'Save'}</button></div>
      </form>
    </Modal>
  );
}

type BulkFail = { row: number; rollNumber?: string | null; email?: string | null; errors: { field: string; message: string }[] };
function FailTable({ failed, keyName }: { failed: BulkFail[]; keyName: 'rollNumber' | 'email' }) {
  if (!failed.length) return null;
  return (
    <div className="tablewrap" style={{ maxHeight: 260, overflowY: 'auto', marginTop: 10 }}><table className="tbl" style={{ minWidth: 420 }}><thead><tr><th>Row</th><th>{keyName === 'email' ? 'Email' : 'Roll number'}</th><th>Why it was not saved</th></tr></thead>
      <tbody>{failed.map((f) => <tr key={f.row}><td>{f.row}</td><td>{(f as any)[keyName] ?? '—'}</td><td>{f.errors.map((e) => e.message).join(' ')}</td></tr>)}</tbody></table></div>
  );
}

function BulkStudents({ branchId, onClose, onDone }: { branchId: string; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [res, setRes] = useState<any>(null);
  async function upload() {
    if (!file) return;
    setBusy(true); setErr(null);
    try { const form = new FormData(); form.append('file', file); setRes(await api.post(`/admin/branches/${branchId}/students/bulk`, form)); onDone(); }
    catch (e) { const x = e as ApiError; if (x.status === 422 && (x as any)) { setErr(x); } else setErr(x); } finally { setBusy(false); }
  }
  return (
    <Modal title="Bulk add students" wide onClose={onClose}>
      <p className="subnote">Upload an Excel (.xlsx) or CSV file. The first row holds the column names: <b>rollNumber</b> (required), fullName, email and phone. Valid rows are saved; the rest are listed so you can fix and upload them again.</p>
      <p style={{ margin: '10px 0 14px' }}><button className="link-btn" style={{ padding: 0 }} onClick={() => download('students-template.csv', 'rollNumber,fullName,email,phone\n21CS001,Asha Rao,asha@example.com,9876543210\n21CS002,Ben Joy,,\n')}>Download a template</button></p>
      <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Excel or CSV file" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setRes(null); setErr(null); }} />
      {err && <Notice tone="err">{err.message}</Notice>}
      {res && <><Notice tone={res.inserted ? 'ok' : 'warn'} title={`Saved ${res.inserted} of ${res.total} rows`}>{res.failedCount ? `${res.failedCount} rows were not saved.` : 'Every row was saved.'}</Notice><FailTable failed={res.failed} keyName="rollNumber" /></>}
      <div className="foot"><button className="btn outline" onClick={onClose}>{res ? 'Close' : 'Cancel'}</button>{!res && <button className="btn" disabled={!file || busy} onClick={() => void upload()}>{busy ? 'Uploading…' : 'Upload'}</button>}</div>
    </Modal>
  );
}

function Branch() {
  const { id = '' } = useParams();
  const [q, setQ] = useState('');
  const [reg, setReg] = useState('');
  const [page, setPage] = useState(1);
  const head = useLoad(async () => { const b = await api.get(`/admin/branches/${id}`); const c = await api.get(`/admin/colleges/${b.branch.collegeId}`); return { branch: b.branch, college: c.college }; }, [id]);
  const list = useLoad(() => api.get(`/admin/branches/${id}/students?page=${page}&limit=20${q ? `&search=${encodeURIComponent(q)}` : ''}${reg ? `&registered=${reg}` : ''}`), [id, page, q, reg]);
  const toast = useToast();
  const [dlg, setDlg] = useState<null | { kind: 'new' | 'bulk' } | { kind: 'edit' | 'delete'; s: any }>(null);
  const [typing, setTyping] = useState('');
  useEffect(() => { const t = setTimeout(() => { setQ(typing); setPage(1); }, 300); return () => clearTimeout(t); }, [typing]);
  if (head.error) return <Problem error={head.error} onRetry={head.reload} />;
  const done = (m: string) => { setDlg(null); toast(m); list.reload(); head.reload(); };
  const b = head.data?.branch, c = head.data?.college;
  return (
    <div className="stack">
      <PageHead title={b ? b.name : 'Branch'} crumbs={c && <><Link to="/app/colleges">Colleges</Link> / <Link to={`/app/colleges/${c.id}`}>{c.name}</Link> / {b?.name}</>}>
        <button className="btn outline" onClick={() => setDlg({ kind: 'bulk' })}>Bulk upload</button><button className="btn" onClick={() => setDlg({ kind: 'new' })}>Add student</button></PageHead>
      <div className="toolbar">
        <input className="input" type="search" placeholder="Search roll number, name or email" aria-label="Search students" value={typing} onChange={(e) => setTyping(e.target.value)} />
        <select className="input" aria-label="Signed up filter" value={reg} onChange={(e) => { setReg(e.target.value); setPage(1); }} style={{ maxWidth: 200 }}><option value="">All students</option><option value="true">Signed up</option><option value="false">Not signed up yet</option></select>
        <span className="grow" />{b && <span className="subnote">{b.studentCount} students on the master list</span>}
      </div>
      {list.loading && !list.data ? <Loading /> : list.error ? <Problem error={list.error} onRetry={list.reload} /> : (
        <>
          {list.data.total === 0 && !q && !reg ? <Notice tone="info" title="No students yet">Add students one by one or upload a CSV. This list is the master data that signups and join codes are checked against.</Notice> : (
            <div className="tablewrap"><table className="tbl"><thead><tr><th>Roll number</th><th>Name</th><th>Email</th><th>Mobile</th><th>Account</th><th /></tr></thead><tbody>
              {list.data.students.map((s: any) => (
                <tr key={s.id}><td><b>{s.rollNumber}</b></td><td>{s.fullName ?? '—'}</td><td>{s.email ?? '—'}</td><td>{s.phone ?? '—'}</td>
                  <td>{s.registered ? <span className={`badge ${s.accountStatus === 'disabled' ? 'off' : 'on'}`}>{s.accountStatus === 'disabled' ? 'Disabled' : 'Signed up'}</span> : <span className="badge">Not yet</span>}</td>
                  <td className="actions"><button className="link-btn" onClick={() => setDlg({ kind: 'edit', s })}>Edit</button><button className="link-btn danger" onClick={() => setDlg({ kind: 'delete', s })}>Delete</button></td></tr>
              ))}
              {list.data.students.length === 0 && <tr><td colSpan={6} className="subnote">No students match.</td></tr>}</tbody></table></div>
          )}
          <Pager page={page} limit={20} total={list.data.total} onPage={setPage} />
        </>
      )}
      {dlg?.kind === 'new' && <StudentModal branchId={id} onClose={() => setDlg(null)} onDone={done} />}
      {dlg?.kind === 'edit' && <StudentModal branchId={id} student={dlg.s} onClose={() => setDlg(null)} onDone={done} />}
      {dlg?.kind === 'bulk' && <BulkStudents branchId={id} onClose={() => setDlg(null)} onDone={() => { list.reload(); head.reload(); }} />}
      {dlg?.kind === 'delete' && <Confirm danger title="Delete student?" label="Delete" onClose={() => setDlg(null)} text={<>Delete <b>{dlg.s.rollNumber}</b>?{dlg.s.registered ? ' They have signed up, so their login account will be deleted too.' : ''} This cannot be undone.</>} onConfirm={async () => { await api.del(`/admin/students/${dlg.s.id}`); done('Student deleted'); }} />}
    </div>
  );
}

/* ============ Join codes ============ */
function JoinCodes() {
  const { data, error, loading, reload } = useLoad(async () => {
    const [j, c] = await Promise.all([api.get('/admin/join-codes'), api.get('/admin/colleges')]);
    return { codes: j.joinCodes as any[], colleges: new Map<string, string>(c.colleges.map((x: any) => [x.id, x.name])) };
  }, []);
  const toast = useToast();
  const [dlg, setDlg] = useState<null | { kind: 'new' } | { kind: 'delete'; c: any }>(null);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const toggle = async (c: any) => { try { await api.patch(`/admin/join-codes/${c.id}`, { active: !c.active }); toast(c.active ? 'Code paused' : 'Code activated'); reload(); } catch (e) { toast((e as ApiError).message); } };
  const copy = (code: string) => navigator.clipboard?.writeText(code).then(() => toast(`Copied ${code}`)).catch(() => toast(code));
  return (
    <div className="stack">
      <PageHead title="Join codes"><button className="btn" onClick={() => setDlg({ kind: 'new' })}>Create join code</button></PageHead>
      <p className="subnote">Give a code to a batch. Learners enter it when they join and get a place with that school, college or programme.</p>
      {data.codes.length === 0 ? <Notice tone="info" title="No join codes yet">Create one to bring a batch of learners in.</Notice> : (
        <div className="tablewrap"><table className="tbl" style={{ minWidth: 820 }}><thead><tr><th>Code</th><th>Name</th><th>College</th><th>Valid until</th><th>Places</th><th>Roll list</th><th>Status</th><th /></tr></thead><tbody>
          {data.codes.map((c: any) => (
            <tr key={c.id}><td><b>{c.code}</b> <button className="link-btn" style={{ padding: '2px 6px' }} onClick={() => copy(c.code)} aria-label={`Copy ${c.code}`}>Copy</button></td>
              <td>{c.label}{c.programme && <div className="sub">{c.programme}</div>}</td><td>{c.collegeId ? data.colleges.get(c.collegeId) ?? '—' : '—'}</td><td>{c.validUntil ?? 'No end'}</td>
              <td>{c.used}{c.capacity ? ` of ${c.capacity}` : ''}</td><td>{c.requiresRegistration ? 'Checked' : 'Not checked'}</td>
              <td><span className={`badge ${c.active ? 'on' : 'off'}`}>{c.active ? 'Active' : 'Paused'}</span></td>
              <td className="actions"><button className="link-btn" onClick={() => void toggle(c)}>{c.active ? 'Pause' : 'Activate'}</button><button className="link-btn danger" onClick={() => setDlg({ kind: 'delete', c })}>Delete</button></td></tr>
          ))}</tbody></table></div>
      )}
      {dlg?.kind === 'new' && <JoinCodeModal onClose={() => setDlg(null)} onDone={(m) => { setDlg(null); toast(m); reload(); }} />}
      {dlg?.kind === 'delete' && <Confirm danger title="Delete join code?" label="Delete" onClose={() => setDlg(null)} text={<>Delete <b>{dlg.c.code}</b>? The {dlg.c.used} learners who joined with it will lose their link to this batch. To stop new joins without that, pause it instead.</>} onConfirm={async () => { await api.del(`/admin/join-codes/${dlg.c.id}`); setDlg(null); toast('Join code deleted'); reload(); }} />}
    </div>
  );
}

/* ============ People (staff + learners) ============ */

function TempPassword({ value }: { value: string }) {
  const toast = useToast();
  return <div className="secret" aria-label="Temporary password"><span>{value}</span><button className="link-btn" onClick={() => navigator.clipboard?.writeText(value).then(() => toast('Copied'))}>Copy</button></div>;
}

function StaffModal({ roles, user, onClose, onDone }: { roles: any[]; user?: any; onClose: () => void; onDone: (m: string) => void }) {
  const creatable = roles.filter((r) => r.adminCreatable);
  const [f, setF] = useState({ role: user?.role ?? creatable[0]?.key ?? '', fullName: user?.fullName ?? '', email: user?.email ?? '', phone: user?.phone ?? '', password: '' });
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ temp?: string; name: string } | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      if (user) { await api.patch(`/admin/users/${user.id}`, { role: f.role !== user.role ? f.role : undefined, fullName: f.fullName, email: f.email, phone: f.phone }); onDone('Account updated'); return; }
      const r = await api.post('/admin/users', { role: f.role, fullName: f.fullName, email: f.email, phone: f.phone || undefined, password: f.password || undefined });
      if (r.temporaryPassword) setMade({ temp: r.temporaryPassword, name: r.user.fullName }); else onDone('Account created');
    } catch (x) { setErr(x as ApiError); setBusy(false); }
  }
  if (made) return (
    <Modal title="Account created" onClose={() => onDone('Account created')}>
      <Notice tone="ok" title={`${made.name} can now sign in`}>Share this temporary password. It is shown only once, and they will be asked to change it at first sign-in.</Notice>
      <TempPassword value={made.temp!} /><div className="foot"><button className="btn" onClick={() => onDone('Account created')}>Done</button></div>
    </Modal>
  );
  return (
    <Modal title={user ? 'Edit account' : 'Add staff'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Role" error={err?.field('role')}><select className="input" value={f.role} onChange={set('role')}>{creatable.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select></Field>
        <Field label="Full name" error={err?.field('fullName')}><TextInput value={f.fullName} onChange={set('fullName')} autoFocus /></Field>
        <Field label="Email" error={err?.field('email')}><TextInput type="email" value={f.email} onChange={set('email')} invalid={!!err?.field('email')} /></Field>
        <Field label="Mobile (optional)" error={err?.field('phone')}><TextInput type="tel" value={f.phone} onChange={set('phone')} /></Field>
        {!user && <Field label="Password (optional)" hint="Leave blank to generate a temporary one" error={err?.field('password')}><TextInput type="text" autoComplete="off" value={f.password} onChange={set('password')} /></Field>}
        {err && !err.errors.length && <Notice tone="err">{err.message}</Notice>}
        <div className="foot"><button type="button" className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !f.fullName.trim() || !f.email.trim()}>{busy ? 'Saving…' : 'Save'}</button></div>
      </form>
    </Modal>
  );
}

function BulkStaff({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [res, setRes] = useState<any>(null);
  async function upload() {
    if (!file) return;
    setBusy(true); setErr(null);
    try { const form = new FormData(); form.append('file', file); setRes(await api.post('/admin/users/bulk', form)); onDone(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  const temps = (res?.created ?? []).filter((c: any) => c.temporaryPassword);
  return (
    <Modal title="Bulk add staff" wide onClose={onClose}>
      <p className="subnote">Upload an Excel (.xlsx) or CSV file with the columns <b>role, fullName, email</b> and optionally phone and password. Roles: content_author, content_reviewer, programme_coordinator, trainer.</p>
      <p style={{ margin: '10px 0 14px' }}><button className="link-btn" style={{ padding: 0 }} onClick={() => download('staff-template.csv', 'role,fullName,email,phone,password\ntrainer,Tina Trainer,tina@example.com,9000000000,\ncontent_author,Al Author,al@example.com,,\n')}>Download a template</button></p>
      <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Excel or CSV file" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setRes(null); setErr(null); }} />
      {err && <Notice tone="err">{err.message}</Notice>}
      {res && (
        <>
          <Notice tone={res.createdCount ? 'ok' : 'warn'} title={`Created ${res.createdCount} of ${res.total} accounts`}>{res.failedCount ? `${res.failedCount} rows were not created.` : 'Every row was created.'}</Notice>
          {temps.length > 0 && (
            <div className="stack"><Notice tone="info" title="Temporary passwords">They are shown only now. Download them and share each one privately; every person must change it at first sign-in.</Notice>
              <button className="btn outline small" onClick={() => download('temporary-passwords.csv', `email,fullName,temporaryPassword\n${temps.map((c: any) => [c.user.email, c.user.fullName, c.temporaryPassword].map(csvCell).join(',')).join('\n')}\n`)}>Download temporary passwords</button></div>
          )}
          <FailTable failed={res.failed} keyName="email" />
        </>
      )}
      <div className="foot"><button className="btn outline" onClick={onClose}>{res ? 'Close' : 'Cancel'}</button>{!res && <button className="btn" disabled={!file || busy} onClick={() => void upload()}>{busy ? 'Uploading…' : 'Upload'}</button>}</div>
    </Modal>
  );
}

function People() {
  const { user: me } = useSession();
  const roles = useLoad(() => api.get('/admin/roles'), []);
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [typing, setTyping] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setQ(typing); setPage(1); }, 300); return () => clearTimeout(t); }, [typing]);
  const list = useLoad(() => api.get(`/admin/users?page=${page}&limit=20${role ? `&role=${role}` : ''}${status ? `&status=${status}` : ''}${q ? `&search=${encodeURIComponent(q)}` : ''}`), [page, role, status, q]);
  const toast = useToast();
  const [dlg, setDlg] = useState<null | { kind: 'new' | 'bulk' } | { kind: 'edit' | 'reset' | 'delete' | 'toggle'; u: any }>(null);
  const [reset, setReset] = useState<string | null>(null);
  const rolesList: any[] = roles.data?.roles ?? [];
  const done = (m: string) => { setDlg(null); toast(m); list.reload(); };
  return (
    <div className="stack">
      <PageHead title="People"><button className="btn outline" onClick={() => setDlg({ kind: 'bulk' })}>Bulk add staff</button><button className="btn" onClick={() => setDlg({ kind: 'new' })} disabled={!rolesList.length}>Add staff</button></PageHead>
      <div className="toolbar">
        <input className="input" type="search" placeholder="Search name, email or roll number" aria-label="Search people" value={typing} onChange={(e) => setTyping(e.target.value)} />
        <select className="input" aria-label="Role" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} style={{ maxWidth: 220 }}><option value="">All roles</option>{rolesList.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select>
        <select className="input" aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} style={{ maxWidth: 160 }}><option value="">Any status</option><option value="active">Active</option><option value="disabled">Disabled</option></select>
      </div>
      {list.loading && !list.data ? <Loading /> : list.error ? <Problem error={list.error} onRetry={list.reload} /> : (
        <>
          <div className="tablewrap"><table className="tbl" style={{ minWidth: 760 }}><thead><tr><th>Name</th><th>Role</th><th>Contact</th><th>Status</th><th>Last sign-in</th><th /></tr></thead><tbody>
            {list.data.users.map((u: any) => {
              const isStaff = !['student', 'admin'].includes(u.role);
              return (
                <tr key={u.id}><td><b>{u.fullName}</b>{u.student && <div className="sub">{u.student.rollNumber} · {u.student.collegeName}</div>}</td><td><span className="badge role">{roleLabel(u.role)}</span></td>
                  <td>{u.email ?? u.mobile ?? '—'}</td><td><span className={`badge ${u.status === 'active' ? 'on' : 'off'}`}>{u.status === 'active' ? 'Active' : 'Disabled'}</span></td><td>{when(u.lastLoginAt)}</td>
                  <td className="actions">{u.role !== 'admin' && (<>
                    {isStaff && <button className="link-btn" onClick={() => setDlg({ kind: 'edit', u })}>Edit</button>}
                    {u.email && <button className="link-btn" onClick={() => setDlg({ kind: 'reset', u })}>Reset password</button>}
                    <button className="link-btn" onClick={() => setDlg({ kind: 'toggle', u })}>{u.status === 'active' ? 'Disable' : 'Enable'}</button>
                    <button className="link-btn danger" onClick={() => setDlg({ kind: 'delete', u })}>Delete</button></>)}
                    {u.id === me?.id && <span className="sub">You</span>}</td></tr>
              );
            })}
            {list.data.users.length === 0 && <tr><td colSpan={6} className="subnote">No one matches.</td></tr>}</tbody></table></div>
          <Pager page={page} limit={20} total={list.data.total} onPage={setPage} />
        </>
      )}
      {dlg?.kind === 'new' && <StaffModal roles={rolesList} onClose={() => setDlg(null)} onDone={done} />}
      {dlg?.kind === 'edit' && <StaffModal roles={rolesList} user={dlg.u} onClose={() => setDlg(null)} onDone={done} />}
      {dlg?.kind === 'bulk' && <BulkStaff onClose={() => setDlg(null)} onDone={() => list.reload()} />}
      {dlg?.kind === 'toggle' && <Confirm title={dlg.u.status === 'active' ? 'Disable account?' : 'Enable account?'} label={dlg.u.status === 'active' ? 'Disable' : 'Enable'} danger={dlg.u.status === 'active'} onClose={() => setDlg(null)}
        text={dlg.u.status === 'active' ? <><b>{dlg.u.fullName}</b> will be signed out and will not be able to sign in until you enable the account again. Their data is kept.</> : <><b>{dlg.u.fullName}</b> will be able to sign in again.</>}
        onConfirm={async () => { await api.patch(`/admin/users/${dlg.u.id}`, { status: dlg.u.status === 'active' ? 'disabled' : 'active' }); done('Account updated'); }} />}
      {dlg?.kind === 'reset' && <Confirm title="Reset password?" label="Reset password" onClose={() => setDlg(null)} text={<>Generate a new temporary password for <b>{dlg.u.fullName}</b>? Their current password stops working and they are signed out everywhere.</>}
        onConfirm={async () => { const r = await api.post(`/admin/users/${dlg.u.id}/reset-password`, {}); setDlg(null); setReset(r.temporaryPassword ?? null); list.reload(); }} />}
      {reset && <Modal title="Temporary password" onClose={() => setReset(null)}><Notice tone="ok" title="Password reset">Share this privately. It is shown only once, and they must change it at next sign-in.</Notice><TempPassword value={reset} /><div className="foot"><button className="btn" onClick={() => setReset(null)}>Done</button></div></Modal>}
      {dlg?.kind === 'delete' && <Confirm danger title="Delete account?" label="Delete" onClose={() => setDlg(null)} text={<>Delete the account of <b>{dlg.u.fullName}</b>?{dlg.u.role === 'student' ? ' Their record on the master list stays, so they could sign up again.' : ''} This cannot be undone.</>} onConfirm={async () => { await api.del(`/admin/users/${dlg.u.id}`); done('Account deleted'); }} />}
    </div>
  );
}

/* ============ Enquiries ============ */
function Enquiries() {
  const { data, error, loading, reload } = useLoad(() => api.get('/admin/enquiries'), []);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  return (
    <div className="stack">
      <PageHead title="Enquiries" />
      <p className="subnote">Messages from the “Talk to us” form on the Institutions page. Newest first.</p>
      {data.enquiries.length === 0 ? <Notice tone="info" title="No enquiries yet">They will appear here when an institution fills in the form.</Notice> : (
        <div className="tablewrap"><table className="tbl" style={{ minWidth: 720 }}><thead><tr><th>Received</th><th>Name</th><th>Organisation</th><th>Mobile</th><th>Learners</th><th>Message</th></tr></thead><tbody>
          {data.enquiries.map((e: any) => <tr key={e.id}><td>{when(e.createdAt)}</td><td><b>{e.name}</b></td><td>{e.organisation}</td><td><a href={`tel:${e.mobile}`}>{e.mobile}</a></td><td>{e.learners ?? '—'}</td><td>{e.message ?? '—'}</td></tr>)}</tbody></table></div>
      )}
    </div>
  );
}

export function AdminRoutes() {
  return (
    <Routes>
      <Route index element={<Overview />} />
      <Route path="colleges" element={<Colleges />} />
      <Route path="colleges/:id" element={<College />} />
      <Route path="branches/:id" element={<Branch />} />
      <Route path="batches" element={<BatchesPage />} />
      <Route path="batches/:id" element={<BatchPage />} />
      <Route path="join-codes" element={<JoinCodes />} />
      <Route path="people" element={<People />} />
      <Route path="enquiries" element={<Enquiries />} />
      <Route path="audit" element={<AuditPage />} />
      <Route path="roadmap" element={<RoadmapPage />} />
      <Route path="settings" element={<SettingsPage />} />
      <Route path="patterns" element={<PatternsPage />} />
      <Route path="tests/*" element={<TestRoutes />} />
      <Route path="results/*" element={<ResultRoutes />} />
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
