import Link from 'next/link';
import { formatDateIST, type AccessSummary, type Me } from '@nebriqo/shared';
import { Icon } from './Icon';

/** Where this learner's access comes from, said the same way on Home, Lessons and Your access. */
export function AccessCard({ me, access }: { me: Me; access: AccessSummary }) {
  const place = access.grants.find((g) => g.sourceType !== 'free' && g.state !== 'ended');
  if (place) {
    return (
      <section className="card flex gap-3 p-4" aria-label="Your access">
        <span className="text-ok"><Icon name="shield" size={22} /></span>
        <p className="m-0 text-[15px]">
          Your access comes from <strong>{place.orgName}</strong>, {place.cohortName}{place.endsAt ? `, until ${formatDateIST(place.endsAt)}` : ''}. Every topic is open to you.
        </p>
      </section>
    );
  }
  const used = Math.min(access.topicsStartedThisWeek, access.topicsPerWeek ?? 2);
  return (
    <section className="card flex flex-col gap-3 p-4" aria-label="Your access">
      <div className="flex gap-3">
        <span className="text-violet"><Icon name="star" size={22} /></span>
        <div className="flex flex-col gap-1">
          <p className="m-0 text-[15px]">You are on the free plan: two new topics a week. You have started <strong>{used} of {access.topicsPerWeek}</strong> this week.</p>
          <p className="m-0 text-[13px] text-slate">The count starts again on {formatDateIST(access.weekResetsOn, { weekday: 'long', day: 'numeric', month: 'long' })}. Topics you have started stay open.</p>
        </div>
      </div>
      <Link href="/join-code" className="inline-flex min-h-11 w-fit items-center gap-1.5 font-semibold text-violet">{me.institution ? 'Add another join code' : 'I have a join code'}<Icon name="arrow" size={16} /></Link>
    </section>
  );
}
