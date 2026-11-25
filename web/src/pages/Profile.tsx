import { useState, type FormEvent } from 'react';
import { ApiError, authed, tokenStore } from '../lib/api';
import { useSession } from '../lib/session';
import { Field, Notice, TextInput } from '../components/ui';

const roleLabel = (r: string) => r.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** Change-password form. `forced` is used right after an admin created the account or reset the password. */
export function ChangePasswordForm({ forced }: { forced?: boolean }) {
  const { reload } = useSession();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [err, setErr] = useState<ApiError | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setDone(false); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null); setDone(false); setMismatch(false);
    if (f.next !== f.confirm) { setMismatch(true); return; }
    setBusy(true);
    try {
      const r = await authed('POST', '/change-password', { currentPassword: f.current, newPassword: f.next });
      tokenStore.set({ accessToken: r.accessToken, refreshToken: r.refreshToken }); // other sessions were signed out
      setF({ current: '', next: '', confirm: '' }); setDone(true);
      await reload();
    } catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate>
      {forced && <Notice tone="warn" title="Choose a new password">Your administrator gave you a temporary password. Set your own to continue.</Notice>}
      <Field label={forced ? 'Temporary password' : 'Current password'} error={err?.field('currentPassword')}><TextInput type="password" autoComplete="current-password" value={f.current} onChange={set('current')} invalid={!!err?.field('currentPassword')} /></Field>
      <Field label="New password" hint="At least 8 characters, with a letter and a number" error={err?.field('newPassword')}><TextInput type="password" autoComplete="new-password" value={f.next} onChange={set('next')} invalid={!!err?.field('newPassword')} /></Field>
      <Field label="Confirm new password" error={mismatch ? 'The passwords do not match' : undefined}><TextInput type="password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} invalid={mismatch} /></Field>
      {err && !err.errors.length && <Notice tone="err">{err.message}</Notice>}
      {done && <Notice tone="ok" title="Password changed">You are still signed in on this device. Other devices were signed out.</Notice>}
      <button className="btn" disabled={busy || !f.current || !f.next || !f.confirm}>{busy ? 'Saving…' : 'Change password'}</button>
    </form>
  );
}

/** Profile page for every role. Details are read-only: only an administrator can change them. */
export function ProfileView() {
  const { user } = useSession();
  if (!user) return null;
  const s = (user as any).student as { rollNumber: string; collegeName: string; branchName: string } | undefined;
  const rows: [string, string | null | undefined][] = [
    ['Name', user.fullName], ['Role', roleLabel(user.role)],
    ...(s ? ([['College', s.collegeName], ['Branch', s.branchName], ['Roll number', s.rollNumber]] as [string, string][]) : []),
    ['Email', user.email], ['Mobile', (user as any).phone ?? user.mobile],
  ];
  const hasPassword = user.hasPassword !== false;
  return (
    <div className="stack profile-grid">
      <section className="cardx">
        <h2>Your profile</h2>
        <dl className="kv-list">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '—'}</dd></div>)}</dl>
        <Notice tone="info" icon="lock">These details can only be changed by your administrator.</Notice>
      </section>
      {hasPassword && <section className="cardx"><h2>Change password</h2><ChangePasswordForm /></section>}
    </div>
  );
}
