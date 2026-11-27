'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { DrillKind, DrillRun } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { cls } from './ui';

export const FRESH_DRILL = 'nbq.drill.fresh';

/** Makes a new run and opens it. The run's page starts its clock only when it was opened from here. */
export function useStartDrill() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function start(kind: DrillKind, skill: string) {
    setBusy(true); setError(null);
    try {
      const run = await api<DrillRun>('/v1/drills', { body: { kind, skill } });
      try { sessionStorage.setItem(FRESH_DRILL, run.id); } catch { /* storage blocked: the run page offers to start */ }
      router.push(`/drills/${run.id}`);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : 'The drill did not start. Please try again.');
      setBusy(false);
    }
  }
  return { start, busy, error };
}

/** A drill to choose, with the best to beat. */
export function DrillButton({ kind, skill, name, detail, className }: { kind: DrillKind; skill: string; name: string; detail: string; className?: string }) {
  const { start, busy, error } = useStartDrill();
  return (
    <>
      <button type="button" disabled={busy} aria-busy={busy || undefined} onClick={() => void start(kind, skill)}
        className={cls('card flex min-h-16 w-full flex-col items-start justify-center px-4 py-3 text-left hover:border-violet disabled:opacity-70', className)}>
        <span className="font-semibold">{name}</span>
        <span className="text-[13px] text-slate">{detail}</span>
      </button>
      {error && <p role="alert" className="m-0 text-[14px] text-err">{error}</p>}
    </>
  );
}
