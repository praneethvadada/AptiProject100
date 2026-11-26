import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { visitorHeaders } from './visitor';
import type { AccessSummary, Me, RoadmapView, TopicCard } from '@nebriqo/shared';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

export class ServerApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) { super(message); }
}

/** Server-side call to the API with the learner's cookies. A lost session sends the learner to sign in and back. */
export async function serverApi<T>(path: string): Promise<T> {
  const jar = await cookies();
  const res = await fetch(`${API_URL}${path}`, { headers: { cookie: jar.toString(), ...visitorHeaders(await headers()) }, cache: 'no-store' });
  if (res.status === 401) {
    const h = await headers();
    const here = h.get('x-pathname') ?? '/home';
    redirect(`/signin?reason=expired&next=${encodeURIComponent(here)}`);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ServerApiError(res.status, data?.error ?? 'internal_error', data?.message ?? 'Something went wrong.');
  return data as T;
}

/**
 * Everything a learner page needs at the top, fetched once per page view (the layout and the page share it).
 * Sends people who have not finished joining back to the right step, and learners whose guardian withdrew agreement to "Your access".
 */
export const learnerContext = cache(async (): Promise<{ me: Me; access: AccessSummary }> => {
  const me = await serverApi<Me>('/v1/me');
  if (me.consentState === 'pending') redirect('/join/guardian');
  if (me.consentState === 'withdrawn') {
    const here = (await headers()).get('x-pathname') ?? '';
    if (!here.startsWith('/access') && !here.startsWith('/account')) redirect('/access');
  } else if (!me.onboarded) redirect('/join/about');
  const access = await serverApi<AccessSummary>('/v1/access/summary');
  return { me, access };
});

export const getTopics = cache(() => serverApi<TopicCard[]>('/v1/content/topics'));
export const getRoadmap = cache(() => serverApi<RoadmapView>('/v1/roadmap'));

export const features = { plans: process.env.NEXT_PUBLIC_FEATURE_PLANS === 'true' };
