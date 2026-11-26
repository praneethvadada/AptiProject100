import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import type { PracticeResult } from '@nebriqo/shared';
import { PracticeSummary } from '@/components/PracticeSummary';
import { learnerContext, serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Practice results' };

export default async function ResultsPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const [{ sessionId }] = await Promise.all([params, learnerContext()]);
  let result: PracticeResult;
  try { result = await serverApi<PracticeResult>(`/v1/practice/sessions/${encodeURIComponent(sessionId)}/results`); }
  catch (e) {
    if (e instanceof ServerApiError && e.code === 'not_finished') redirect(`/practice/session/${sessionId}`);
    if (e instanceof ServerApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  return <PracticeSummary result={result} />;
}
