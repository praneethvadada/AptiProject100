import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { TestView } from '@nebriqo/shared';
import { TestRunner } from '@/components/TestRunner';
import { serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Baseline test' };

export default async function TestPage() {
  let view: TestView;
  try { view = await serverApi<TestView>('/v1/baseline/attempt'); }
  catch (e) { if (e instanceof ServerApiError && e.code === 'test_not_started') redirect('/baseline'); throw e; }
  if (view.status === 'finished') redirect('/baseline/result');
  return <TestRunner initial={view} />;
}
