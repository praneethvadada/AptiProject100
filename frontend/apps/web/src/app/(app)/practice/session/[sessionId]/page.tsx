import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import type { SessionPack } from '@nebriqo/shared';
import { PracticeRunner } from '@/components/PracticeRunner';
import { learnerContext, serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Practice' };

export default async function SessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const [{ sessionId }] = await Promise.all([params, learnerContext()]);
  // With its answer key, so the questions go on if the connection drops (R-16).
  let session: SessionPack;
  try { session = await serverApi<SessionPack>(`/v1/practice/sessions/${encodeURIComponent(sessionId)}/pack`); }
  catch (e) { if (e instanceof ServerApiError && (e.status === 404 || e.status === 400)) notFound(); throw e; }
  if (session.session.completed) redirect(`/practice/results/${sessionId}`);
  return <PracticeRunner key={sessionId} initial={session} />;
}
