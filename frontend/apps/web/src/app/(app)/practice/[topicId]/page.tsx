import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { PracticeTopic } from '@nebriqo/shared';
import { PracticeStart } from '@/components/PracticeStart';
import { learnerContext, serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Practice' };

export default async function PracticePage({ params }: { params: Promise<{ topicId: string }> }) {
  const [{ topicId }] = await Promise.all([params, learnerContext()]);
  let topic: PracticeTopic;
  try { topic = await serverApi<PracticeTopic>(`/v1/practice/topics/${encodeURIComponent(topicId)}`); }
  catch (e) { if (e instanceof ServerApiError && e.status === 404) notFound(); throw e; }
  return <PracticeStart topic={topic} />;
}
