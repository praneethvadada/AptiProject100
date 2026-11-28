import type { Metadata } from 'next';
import { GuardianConsent } from '@/components/GuardianConsent';

// The link is personal: it is not listed by search engines, and its address is not passed on to other sites.
export const metadata: Metadata = { title: 'Your agreement', robots: { index: false, follow: false }, referrer: 'no-referrer' };

/** The page a parent or guardian opens from the message (wireframes J6, J6-S1 to J6-S4). No sign-in. */
export default async function GuardianLink({ params }: { params: Promise<{ token: string }> }) {
  return <GuardianConsent token={(await params).token} />;
}
