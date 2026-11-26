import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import type { PracticeSession } from '@nebriqo/shared';
import { PracticeRunner } from '@/components/PracticeRunner';
import { learnerContext, serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Practice' };

export default async function SessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const [{ sessionId }] = await Promise.all([params, learnerContext()]);
  let session: PracticeSession;
  try { session = await serverApi<PracticeSession>(`/v1/practice/sessions/${encodeURIComponent(sessionId)}`); }
  catch (e) { if (e instanceof ServerApiError && (e.status === 404 || e.status === 400)) notFound(); throw e; }
  if (session.session.completed) redirect(`/practice/results/${sessionId}`);
  return <PracticeRunner initial={session} />;
}
