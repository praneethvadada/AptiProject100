import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { DrillRun } from '@nebriqo/shared';
import { DrillRunner } from '@/components/DrillRunner';
import { serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Drill' };

export default async function DrillPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  let run: DrillRun;
  try { run = await serverApi<DrillRun>(`/v1/drills/${encodeURIComponent(runId)}`); }
  catch (e) { if (e instanceof ServerApiError && (e.status === 404 || e.status === 400)) notFound(); throw e; }
  // A new key for each run: "Try again" starts with nothing left over.
  return <DrillRunner key={run.id} run={run} />;
}
