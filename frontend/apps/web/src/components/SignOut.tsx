'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Button } from './ui';

export function SignOut() {
  const [busy, setBusy] = useState(false);
  return <Button variant="secondary" loading={busy} onClick={async () => { setBusy(true); try { await api('/v1/auth/signout', { method: 'POST' }); } finally { window.location.assign('/'); } }}>Sign out</Button>;
}
