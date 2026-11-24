import Link from 'next/link';
import { formatDateIST, type Grant } from '@nebriqo/shared';
import { Banner } from './ui';

/** Shown on Home when a place is ending, in its extra days, or has just ended (P7, S9). */
export function AttentionBanner({ g }: { g: Grant }) {
  const link = <Link href="/access" className="inline-flex min-h-11 items-center font-semibold text-violet">See what happens to your learning</Link>;
  if (g.state === 'ending') return <Banner kind="warn" title={`Your place from ${g.orgName} ends in ${g.daysLeft} ${g.daysLeft === 1 ? 'day' : 'days'}`} action={link}>On {formatDateIST(g.endsAt!)}. Everything you learn stays with you.</Banner>;
  if (g.state === 'grace') return <Banner kind="warn" title={`Your place from ${g.orgName} has ended`} action={link}>You have {g.daysLeft} more {g.daysLeft === 1 ? 'day' : 'days'} of full access while {g.orgName} decides whether to renew it.</Banner>;
  return <Banner kind="info" title={`Your place from ${g.orgName} ended on ${formatDateIST(g.endsAt!)}`} action={link}>You are on the free plan now. Everything you learnt stays here.</Banner>;
}
