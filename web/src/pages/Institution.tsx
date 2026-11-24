import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, get, post } from '../lib/api';
import { Field, Notice, TextInput, useLoad } from '../components/ui';
import { FlowLayout } from '../components/layouts';
import { useSession } from '../lib/session';

type Named = { id: string; name: string };

/* ================= Student sign in: college + roll number + password ================= */
export function InstitutionSignIn() {
  const nav = useNavigate();
  const { signedIn } = useSession();
  const colleges = useLoad(() => get('/public/colleges') as Promise<{ colleges: Named[] }>, []);
  const [mode, setMode] = useState<'roll' | 'email'>('roll');
  const [f, setF] = useState({ collegeId: '', rollNumber: '', email: '', password: '' });
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const r = await post('/login', mode === 'roll' ? { collegeId: f.collegeId, rollNumber: f.rollNumber.trim(), password: f.password } : { email: f.email.trim(), password: f.password });
      signedIn(r);
      nav('/app', { replace: true });
    } catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }
  const ready = f.password && (mode === 'roll' ? f.collegeId && f.rollNumber.trim() : f.email.trim());
  return (
    <FlowLayout title="Sign in" back="/">
      <h1>Sign in</h1>
      <p className="sub">Use the college and roll number you signed up with.</p>
      <form onSubmit={submit} noValidate>
        {mode === 'roll' ? (
          <>
            <Field label="College">
              <select className="input" value={f.collegeId} onChange={set('collegeId')} autoFocus>
                <option value="">{colleges.loading ? 'Loading colleges…' : 'Select your college'}</option>
                {colleges.data?.colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Roll number"><TextInput value={f.rollNumber} onChange={set('rollNumber')} autoComplete="username" autoCapitalize="characters" spellCheck={false} /></Field>
          </>
        ) : (
          <Field label="Email"><TextInput type="email" value={f.email} onChange={set('email')} autoComplete="username" autoFocus /></Field>
        )}
        <Field label="Password"><TextInput type="password" value={f.password} onChange={set('password')} autoComplete="current-password" /></Field>
        {err && <Notice tone="err" title={err.code === 'INVALID_CREDENTIALS' ? 'Those details are not right' : undefined}>{err.code === 'INVALID_CREDENTIALS' ? 'Check your college, roll number and password.' : err.errors[0]?.message ?? err.message}</Notice>}
        <button className="btn block" disabled={busy || !ready}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <div className="grow" />
      <div className="flow-foot">
        <button className="link-btn" type="button" onClick={() => { setMode(mode === 'roll' ? 'email' : 'roll'); setErr(null); }}>{mode === 'roll' ? 'Sign in with email instead' : 'Sign in with college and roll number'}</button>
        <p className="muted" style={{ textAlign: 'center', marginTop: 8 }}>New here? <Link to="/signup">Create your account</Link></p>
        <p className="muted" style={{ textAlign: 'center' }}>Forgot your password? Ask your administrator to reset it.</p>
        <p className="muted" style={{ textAlign: 'center' }}>Staff or admin? <Link to="/staff-login">Sign in here</Link></p>
      </div>
    </FlowLayout>
  );
}

/* ================= Student sign up: checked against the college's master data ================= */
export function StudentSignup() {
  const nav = useNavigate();
  const { signedIn } = useSession();
  const colleges = useLoad(() => get('/public/colleges') as Promise<{ colleges: Named[] }>, []);
  const [f, setF] = useState({ collegeId: '', branchId: '', rollNumber: '', fullName: '', email: '', phone: '', password: '', confirm: '' });
  const [branches, setBranches] = useState<Named[]>([]);
  const [loadingB, setLoadingB] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    setBranches([]);
    if (!f.collegeId) return;
    setLoadingB(true);
    get(`/public/colleges/${f.collegeId}/branches`).then((r) => setBranches(r.branches)).catch(() => {}).finally(() => setLoadingB(false));
  }, [f.collegeId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null); setMismatch(false);
    if (f.password !== f.confirm) { setMismatch(true); return; }
    setBusy(true);
    try {
      const r = await post('/signup', {
        collegeId: f.collegeId, branchId: f.branchId, rollNumber: f.rollNumber.trim(), fullName: f.fullName.trim(),
        email: f.email.trim() || undefined, phone: f.phone.trim() || undefined, password: f.password,
      });
      signedIn(r);                       // approved automatically: straight to home
      nav('/app', { replace: true });
    } catch (x) { setErr(x as ApiError); window.scrollTo({ top: 0, behavior: 'smooth' }); } finally { setBusy(false); }
  }
  const fe = (k: string) => err?.field(k);
  const rejected = err?.code === 'SIGNUP_REJECTED';
  const ready = f.collegeId && f.branchId && f.rollNumber.trim() && f.fullName.trim() && f.password.length >= 8 && f.confirm;

  return (
    <FlowLayout title="Create your account" back="/signin">
      <h1>Create your account</h1>
      <p className="sub">Use the details your college has on record. If they match, you go straight in.</p>
      {rejected && <Notice tone="warn" title="Your details do not match the college records">Check the fields marked below. If everything looks right, ask your administrator to check your entry.</Notice>}
      {err && !rejected && !err.errors.length && <Notice tone="err">{err.message}</Notice>}
      {err?.code === 'ALREADY_REGISTERED' && <Notice tone="info">This roll number already has an account. <Link to="/signin">Sign in instead</Link>.</Notice>}
      <form onSubmit={submit} noValidate>
        <Field label="College" error={fe('collegeId')}>
          <select className="input" value={f.collegeId} onChange={(e) => setF({ ...f, collegeId: e.target.value, branchId: '' })} aria-invalid={!!fe('collegeId')} autoFocus>
            <option value="">{colleges.loading ? 'Loading colleges…' : colleges.data?.colleges.length ? 'Select your college' : 'No colleges available yet'}</option>
            {colleges.data?.colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Branch" error={fe('branchId')}>
          <select className="input" value={f.branchId} onChange={set('branchId')} disabled={!f.collegeId} aria-invalid={!!fe('branchId')}>
            <option value="">{!f.collegeId ? 'Select a college first' : loadingB ? 'Loading branches…' : branches.length ? 'Select your branch' : 'No branches added yet'}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
        <div className="row2">
          <Field label="Roll number" error={fe('rollNumber')}><TextInput value={f.rollNumber} onChange={set('rollNumber')} autoCapitalize="characters" spellCheck={false} autoComplete="off" invalid={!!fe('rollNumber')} /></Field>
          <Field label="Full name" error={fe('fullName')}><TextInput value={f.fullName} onChange={set('fullName')} autoComplete="name" invalid={!!fe('fullName')} /></Field>
        </div>
        <div className="row2">
          <Field label="Email (optional)" error={fe('email')}><TextInput type="email" value={f.email} onChange={set('email')} autoComplete="email" invalid={!!fe('email')} /></Field>
          <Field label="Mobile (optional)" error={fe('phone')}><TextInput type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" invalid={!!fe('phone')} /></Field>
        </div>
        <div className="row2">
          <Field label="Password" hint="At least 8 characters, with a letter and a number" error={fe('password')}><TextInput type="password" value={f.password} onChange={set('password')} autoComplete="new-password" invalid={!!fe('password')} /></Field>
          <Field label="Confirm password" error={mismatch ? 'The passwords do not match' : undefined}><TextInput type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" invalid={mismatch} /></Field>
        </div>
        <Notice tone="info" icon="lock">Once you sign up, these details can only be changed by your administrator.</Notice>
        <button className="btn block" disabled={busy || !ready}>{busy ? 'Checking your details…' : 'Create account'}</button>
      </form>
      <div className="grow" />
      <p className="muted" style={{ textAlign: 'center', marginTop: 16 }}>Already have an account? <Link to="/signin">Sign in</Link></p>
    </FlowLayout>
  );
}

/* ================= Demo hub: individual learners (not part of phase 1) ================= */
export function DemoHub() {
  return (
    <FlowLayout title="Preview" back="/signin">
      <h1>Individual learners</h1>
      <p className="sub">Signing up on your own, with a mobile code, a join code or a parent’s agreement, is planned for a later phase. These screens are working demos so you can see where it is heading.</p>
      <Notice tone="info" title="Phase 1 is for institution students">Students sign up with their college, branch and roll number. <Link to="/signup">Create your account</Link> or <Link to="/signin">sign in</Link>.</Notice>
      <div className="stack" style={{ marginTop: 12 }}>
        <Link className="btn outline block" to="/demo/signin">Demo: sign in with a mobile code</Link>
        <Link className="btn outline block" to="/join">Demo: join on my own or with a join code</Link>
        <Link className="btn outline block" to="/plans">Preview: plans</Link>
      </div>
    </FlowLayout>
  );
}
