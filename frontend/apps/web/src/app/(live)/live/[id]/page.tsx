import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { LiveState } from '@nebriqo/shared';
import { LiveRoom } from '@/components/LiveRoom';
import { serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Live class' };

/** A class the student has joined (wireframe L19). */
export default async function LiveClass({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const state = await serverApi<LiveState>(`/v1/live/${encodeURIComponent(id)}`).catch((e) => {
    if (e instanceof ServerApiError && (e.status === 404 || e.status === 403)) redirect('/live');
    throw e;
  });
  return <LiveRoom initial={state} />;
}
