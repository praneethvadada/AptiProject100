import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { GuardianRequest, Me } from '@nebriqo/shared';
import { GuardianStep } from '@/components/GuardianStep';
import { serverApi } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Ask a parent or guardian' };

/** Learners under 18 ask a parent or guardian here, and wait (wireframes J4, J5 with J4-S1, J5-S1, J5-S2). */
export default async function Guardian() {
  const me = await serverApi<Me>('/v1/me');
  if (me.onboarded && (me.consentState === 'given' || me.consentState === 'not_needed')) redirect('/home');
  const request = await serverApi<GuardianRequest>('/v1/guardian/request');
  if (request.state === 'not_needed') redirect('/join/about');
  return <GuardianStep initial={request} firstName={me.firstName} />;
}
