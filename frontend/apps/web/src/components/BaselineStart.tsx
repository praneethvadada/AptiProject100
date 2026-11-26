'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { TestView } from '@nebriqo/shared';
import { api, ApiFailure, newKey } from '@/lib/api';
import { Banner, Button } from './ui';

/** Starting the test starts the clock, so it is one deliberate button. */
export function BaselineStart({ label }: { label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function start() {
    setBusy(true); setError(null);
    try {
      let device = newKey();
      try { device = sessionStorage.getItem('nbq.test.device') ?? device; sessionStorage.setItem('nbq.test.device', device); } catch { /* storage blocked */ }
      await api<TestView>('/v1/baseline/start', { body: { deviceId: device } });
      router.push('/baseline/test');
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : 'The test did not start. Please try again.');
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-2">
      {error && <Banner kind="err" title="The test did not start">{error}</Banner>}
      <Button full loading={busy} icon="arrow" onClick={() => void start()}>{label}</Button>
    </div>
  );
}
