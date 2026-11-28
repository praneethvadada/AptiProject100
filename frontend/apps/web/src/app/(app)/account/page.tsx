import type { Metadata } from 'next';
import Link from 'next/link';
import { CATEGORY_LABEL, formatDateIST } from '@nebriqo/shared';
import { LightSetting } from '@/components/LightMode';
import { SignOut } from '@/components/SignOut';
import { Card } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { learnerContext } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Account' };

export default async function Account() {
  const { me, access } = await learnerContext();
  const rows: [string, string][] = [
    ['Name', me.displayName ?? ''],
    ...(me.mobileMasked ? [['Mobile', me.mobileMasked] as [string, string]] : []),
    ...(me.emailMasked ? [['Email', me.emailMasked] as [string, string]] : []),
    ...(me.profile ? [['I am', CATEGORY_LABEL[me.profile.category]] as [string, string], ['Goal', me.profile.goalName] as [string, string], ['Hours a week', String(me.profile.hoursPerWeek)] as [string, string]] : []),
    ...(me.profile?.targetDate ? [['Target date', formatDateIST(me.profile.targetDate)] as [string, string]] : []),
  ];
  const links: [string, string][] = [['/access', 'Your access'], ['/join-code', access.plan === 'free' ? 'I have a join code' : 'Add another join code'], ['/help', 'Help'], ['/privacy', 'Privacy']];
  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-[24px] font-bold">Account</h1>
      <Card>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[15px]">
          {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-slate">{k}</dt><dd className="m-0 font-medium">{v}</dd></div>)}
        </dl>
        {me.institution && <p className="m-0 mt-3 text-[13px] text-slate">Your goal and pace are set by {me.institution.cohortName}, {me.institution.name}.</p>}
      </Card>
      <nav aria-label="Account" className="card divide-y divide-line p-0">
        {links.map(([h, l]) => <Link key={h} href={h} className="flex min-h-14 items-center justify-between px-4 font-semibold no-underline">{l}<Icon name="arrow" size={18} className="text-violet" /></Link>)}
      </nav>
      <LightSetting />
      <p className="m-0 text-[13px] text-slate">To change your details, download a copy of your data or delete your account, write to support@nebriqo.com. These move into this page soon.</p>
      <SignOut />
    </div>
  );
}
