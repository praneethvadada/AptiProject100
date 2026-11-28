import type { Metadata } from 'next';
import { formatDateIST } from '@nebriqo/shared';
import { ContinueFree } from '@/components/ContinueFree';
import { Banner, ButtonLink, Card } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { features, learnerContext } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Your access' };
const DAY = 86_400_000;

/** P7 Access ending and ended, with P7-S1 ended, P7-S2 grace period and P7-S3 guardian withdrew consent. */
export default async function AccessPage() {
  const { me, access } = await learnerContext();
  const g = access.attention;

  if (me.consentState === 'withdrawn') {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="m-0 text-[24px] font-bold">Your access has paused</h1>
        <Banner kind="warn" title="Your guardian has withdrawn their agreement">We have stopped keeping your learning, as the law asks. If this was a mistake, send your guardian a new request.</Banner>
        <p className="m-0 text-[15px]">To have what was saved erased, write to support@nebriqo.com.</p>
        <ButtonLink href="/join/guardian" fullPage>Ask my guardian again</ButtonLink>
      </div>
    );
  }

  const stays = <Card><p className="m-0 mb-1 flex items-center gap-2 font-semibold text-ok"><Icon name="check" size={18} />Stays with you</p><p className="m-0 text-[15px]">Every topic level, answer, test result, lesson you have read and your progress.</p></Card>;
  const changes = <Card><p className="m-0 mb-1 flex items-center gap-2 font-semibold"><Icon name="info" size={18} className="text-info" />Changes</p><p className="m-0 text-[15px]">Free plan: two new topics a week, practice levels 1 and 2, one sample mock. Live classes end with your batch.</p></Card>;

  if (!g) {
    const place = access.grants.find((x) => x.sourceType !== 'free' && x.state !== 'ended');
    return (
      <div className="flex flex-col gap-4">
        <h1 className="m-0 text-[24px] font-bold">Your access</h1>
        {place
          ? <Banner kind="ok" title={`Your place from ${place.orgName} is active`}>{place.cohortName}{place.endsAt ? `, until ${formatDateIST(place.endsAt)}` : ''}. Every topic is open to you. We will remind you 14, 7 and 1 days before it ends.</Banner>
          : <Banner kind="info" title="You are on the free plan">Two new topics a week. A join code from your school, college or programme opens every topic.</Banner>}
        {!place && <ButtonLink href="/join-code" variant="secondary" className="w-fit">I have a join code</ButtonLink>}
      </div>
    );
  }

  const graceEnd = g.endsAt ? new Date(new Date(g.endsAt).getTime() + g.graceDays * DAY) : null;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="m-0 text-[24px] font-bold">What happens to your learning</h1>
      {g.state === 'ending' && <Banner kind="warn" title={`Your place from ${g.orgName} ends in ${g.daysLeft} ${g.daysLeft === 1 ? 'day' : 'days'}`}>On {formatDateIST(g.endsAt!)}.</Banner>}
      {g.state === 'grace' && <Banner kind="warn" title={`Your place ended on ${formatDateIST(g.endsAt!)}. You have ${g.daysLeft} more ${g.daysLeft === 1 ? 'day' : 'days'} of full access.`}>{g.orgName} may renew it. If not, you move to the free plan on {formatDateIST(graceEnd!)}.</Banner>}
      {g.state === 'ended' && <Banner kind="info" title={`Your place from ${g.orgName} ended on ${formatDateIST(g.endsAt!)}`}>You are on the free plan now. {g.orgName} no longer sees your new learning.</Banner>}
      {stays}
      {changes}
      <div className="flex flex-col gap-2">
        {g.state === 'ended' ? <ContinueFree grantId={g.id} /> : <ButtonLink href="/home" full>Back to my learning</ButtonLink>}
        <ButtonLink href="/join-code" variant="secondary" full>I have a new join code</ButtonLink>
        {features.plans && <ButtonLink href="/plans" variant="ghost" full>Choose Pro</ButtonLink>}
      </div>
    </div>
  );
}
