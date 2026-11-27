'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { TestView } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { deviceId } from '@/lib/device';
import { Banner, Button } from './ui';

/** Starts the attempt (the clock begins) and opens the exam screen. `again`: another attempt at a finished test. */
export function StartTest({ testId, again = false }: { testId: string; again?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function start() {
    setBusy(true); setError(null);
    // Tests are taken in full screen where the browser can; it must be asked for straight from the button press.
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    try {
      const view = await api<TestView>(`/v1/tests/${testId}/start`, { body: { deviceId: deviceId(), ...(again ? { newAttempt: true } : {}) } });
      router.push(view.status === 'finished' ? `/tests/${testId}/result` : `/tests/${testId}/take`);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : 'The test did not start. Please try again.');
      setBusy(false);
      // The window may have opened or closed since this page was loaded.
      if (e instanceof ApiFailure && ['not_open_yet', 'window_closed', 'no_attempts_left'].includes(e.code)) router.refresh();
    }
  }
  return (
    <div className="flex flex-col gap-2">
      {error && <Banner kind="err" title="The test did not start">{error}</Banner>}
      <Button full loading={busy} icon="clock" onClick={() => void start()}>{again ? 'Start another attempt' : 'Start the test'}</Button>
    </div>
  );
}
