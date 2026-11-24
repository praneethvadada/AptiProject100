import type { Metadata } from 'next';
import { FlowShell } from '@/components/FlowShell';
import { Banner, ButtonLink, WhatHappens } from '@/components/ui';
import { serverApi } from '@/lib/server-api';
import type { Me } from '@nebriqo/shared';
import { redirect } from 'next/navigation';

export const metadata: Metadata = { title: 'Ask a parent or guardian' };

/**
 * Learners under 18 wait here until a guardian agrees (system design 6.4). The guardian request screens (J4 to J6)
 * come with the guardian release; until then this page explains the wait honestly and keeps nothing else.
 */
export default async function GuardianWait() {
  const me = await serverApi<Me>('/v1/me');
  if (me.onboarded && me.consentState !== 'pending') redirect('/home');
  return (
    <FlowShell title="Join NEBRIQO">
      <h1 className="m-0 text-[22px] font-bold">Ask a parent or guardian</h1>
      <p className="m-0 text-[15px] text-ink">{me.firstName ? `${me.firstName}, a` : 'A'} parent or guardian needs to agree before NEBRIQO keeps any of your learning. This is what the law in India asks for learners under 18.</p>
      <Banner kind="info" title="We will message you when you can continue">
        The step to send your guardian a request is being set up. We will send an SMS to {me.mobileMasked ?? 'your number'} as soon as it opens, and you can carry on from here.
      </Banner>
      <WhatHappens title="Until your guardian agrees" items={[
        'We keep only your mobile number, name and date of birth.',
        'No lessons, answers or progress are saved.',
        'Your school or batch does not see anything yet.',
      ]} />
      <ButtonLink href="/help#under-18" variant="secondary" full>Read how agreement works</ButtonLink>
      <ButtonLink href="/" variant="ghost" full>Back to the NEBRIQO home page</ButtonLink>
    </FlowShell>
  );
}
