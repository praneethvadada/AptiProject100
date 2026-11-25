import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, post } from '../lib/api';
import { Field, Notice, TextInput } from '../components/ui';
import { FlowLayout } from '../components/layouts';
import { homeFor } from '../lib/useOtp';
import { useSession } from '../lib/session';
import { LearnerApp } from './Learner';
import { ConsoleShell } from '../shell/ConsoleShell';
import { moduleFor } from '../shell/registry';
import { ChangePasswordForm, ProfileView } from './Profile';

/** Email + password sign in for admin and staff (authors, reviewers, coordinators, trainers). */
export function StaffLogin() {
  const nav = useNavigate();
  const { signedIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { const r = await post('/login', { email, password }); signedIn(r); nav(homeFor(r.user), { replace: true }); }
    catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }
  return (
    <FlowLayout title="Staff sign in" back="/signin">
      <h1>Staff sign in</h1>
      <p className="sub">For admins, content team, coordinators and trainers.</p>
      <form onSubmit={submit} noValidate>
        <Field label="Email"><TextInput type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></Field>
        <Field label="Password"><TextInput type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {err && <Notice tone="err">{err.code === 'INVALID_CREDENTIALS' ? 'Email or password is not right.' : err.errors[0]?.message ?? err.message}</Notice>}
        <button className="btn block" disabled={busy || !email || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <div className="grow" />
      <p className="muted" style={{ textAlign: 'center' }}>Student? <Link to="/signin">Sign in with your mobile number</Link></p>
    </FlowLayout>
  );
}

/** Signed-in landing. The real learner and admin apps come in the next phases. */
export function AppHome() {
  const { user, loading, signOut } = useSession();
  const loc = useLocation();
  const notice = (loc.state as { notice?: string } | null)?.notice;
  if (loading) return <FlowLayout brand><p className="muted">Loading…</p></FlowLayout>;
  if (!user) return <Navigate to="/signin" replace />;
  if (user.role === 'student' && (user.consentStatus === 'pending' || user.consentStatus === 'declined')) return <Navigate to="/join/waiting" replace />;
  const first = user.fullName.split(' ')[0];
  const learner = user.role === 'student';
  return (
    <FlowLayout brand>
      <h1>Hello, {first}</h1>
      <p className="sub">You are signed in as {learner ? 'a learner' : user.role.replace(/_/g, ' ')}.</p>
      {notice && <Notice tone="warn">{notice}</Notice>}
      {user.memberships?.map((m) => <Notice key={m.label} tone="ok" icon="flag" title={m.label}>{m.programme ? `${m.programme} programme. ` : ''}{m.validUntil ? `Your place runs until ${new Date(`${m.validUntil}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.` : ''}</Notice>)}
      <Notice tone="info" title="Your console is coming">The tools for your role arrive in a later phase. For now you can see your details and change your password.</Notice>
      <ProfileView />
      <div className="grow" />
      <button className="btn outline block" onClick={() => void signOut()}>Sign out</button>
    </FlowLayout>
  );
}

/** /app/*: learners get the learning app; other roles get a placeholder until their consoles exist. */
export function AppEntry() {
  const { user, loading } = useSession();
  if (loading) return <FlowLayout brand><p className="muted">Loading…</p></FlowLayout>;
  if (!user) return <Navigate to="/signin" replace />;
  if (user.role === 'student' && (user.consentStatus === 'pending' || user.consentStatus === 'declined')) return <Navigate to="/join/waiting" replace />;
  if (user.mustChangePassword) {
    return <FlowLayout brand><h1>Set a new password</h1><p className="sub">Hello, {user.fullName.split(' ')[0]}.</p><ChangePasswordForm forced /></FlowLayout>;
  }
  if (user.role === 'student') return <LearnerApp />;
  const mod = moduleFor(user.role);
  if (mod) return <ConsoleShell module={mod} />;
  return <AppHome />;
}
