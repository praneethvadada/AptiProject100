'use client';
import { useState } from 'react';
import { waitingText } from '@nebriqo/shared';
import { api } from '@/lib/api';
import { clearPhone, flush, waiting } from '@/lib/outbox';
import { useStudent } from './Offline';
import { Banner, Button } from './ui';

/** Signing out removes what was saved on the phone, so work still waiting to be sent is sent first, or the student is asked. */
export function SignOut() {
  const userId = useStudent();
  const [busy, setBusy] = useState(false);
  const [unsent, setUnsent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function signOut(anyway = false) {
    setBusy(true); setError(null);
    if (!anyway && waiting(userId).length) {
      await flush(userId).catch(() => undefined);
      const left = waitingText(waiting(userId));
      if (left) { setUnsent(left); setBusy(false); return; }
    }
    try { await api('/v1/auth/signout', { method: 'POST' }); }
    catch { setError('You are still signed in: NEBRIQO could not be reached. Try again when you are online.'); setBusy(false); return; }
    await clearPhone().catch(() => undefined);
    window.location.assign('/');
  }
  return (
    <div className="flex flex-col gap-3">
      {error && <Banner kind="err" title="Not signed out">{error}</Banner>}
      {unsent && <Banner kind="warn" title="Not everything is sent" action={<Button variant="danger" loading={busy} onClick={() => void signOut(true)}>Sign out and lose it</Button>}>{unsent} Signing out removes it from this phone.</Banner>}
      <Button variant="secondary" loading={busy} onClick={() => void signOut()}>Sign out</Button>
    </div>
  );
}
