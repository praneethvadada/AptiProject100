import type { Metadata } from 'next';
import { JoinLive } from '@/components/JoinLive';
import { LiveFrame } from '@/components/LiveFrame';
import type { LiveWhere } from '@nebriqo/shared';
import { learnerContext, serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Live class' };

/** Join a live class (wireframe L18). The QR code on the projector opens this page with the code filled in. */
export default async function Live({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const [{ me }, sp, where] = await Promise.all([learnerContext(), searchParams,
    serverApi<LiveWhere>('/v1/live').catch((e) => { if (e instanceof ServerApiError) return null; throw e; })]);
  return (
    <LiveFrame title="Live class">
      <JoinLive initialCode={String(sp.code ?? '').replace(/\D/g, '').slice(0, 6)} name={me.displayName ?? me.firstName ?? 'yourself'} place={where?.batch ? `${where.batch.name} · ${where.batch.collegeName}` : null} />
    </LiveFrame>
  );
}
