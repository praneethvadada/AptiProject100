'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { PracticeSession } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { Banner, Button } from './ui';
import type { IconName } from './Icon';

export type SessionRequest = { kind: 'review' } | { kind: 'mistakes' } | { kind: 'warmup' } | { kind: 'contrast'; remedialId: string };

/** Starts a review, mistakes or contrast session and opens it. */
export function StartSession({ request, children, icon = 'bolt', variant }: { request: SessionRequest; children: string; icon?: IconName; variant?: 'primary' | 'secondary' }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function start() {
    setBusy(true); setError(null);
    try {
      const s = await api<PracticeSession>('/v1/practice/sessions', { body: request });
      router.push(`/practice/session/${s.session.id}`);
    } catch (e) {
      if (e instanceof ApiFailure && e.status === 0) return window.location.assign('/offline');
      setError(e instanceof ApiFailure ? e.message : 'The session did not start. Please try again.');
      setBusy(false);
      // Something else may have changed (done in another tab): show the page as it is now.
      if (e instanceof ApiFailure && (e.code === 'nothing_due' || e.code === 'remedial_not_found')) router.refresh();
    }
  }
  return (
    <div className="flex flex-col gap-2">
      {error && <Banner kind="err" title="The session did not start">{error}</Banner>}
      <Button full variant={variant} loading={busy} icon={icon} onClick={() => void start()}>{children}</Button>
    </div>
  );
}
