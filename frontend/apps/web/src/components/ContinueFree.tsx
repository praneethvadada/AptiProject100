'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { Button } from './ui';

export function ContinueFree({ grantId, label = 'Continue on the free plan' }: { grantId: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button full loading={busy} onClick={async () => {
      setBusy(true);
      try { await api(`/v1/access/grants/${grantId}/notice-seen`, { method: 'POST' }); } catch { /* still go home; the notice simply shows again */ }
      router.push('/home'); router.refresh();
    }}>{label}</Button>
  );
}
