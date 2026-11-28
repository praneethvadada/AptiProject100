import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { TestView } from '@nebriqo/shared';
import { TestRunner } from '@/components/TestRunner';
import { serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Test' };

export default async function TakeTest({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let view: TestView;
  try { view = await serverApi<TestView>(`/v1/tests/${encodeURIComponent(id)}/attempt`); }
  catch (e) { if (e instanceof ServerApiError && (e.code === 'test_not_started' || e.code === 'test_not_found')) redirect(`/tests/${id}`); throw e; }
  if (view.status === 'finished') redirect(`/tests/${id}/result`);
  return <TestRunner key={view.id} initial={view} />;
}
