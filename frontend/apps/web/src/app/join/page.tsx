'use client';
import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { LEARNER_CATEGORIES, type LearnerCategory } from '@nebriqo/shared';
import { FlowShell } from '@/components/FlowShell';
import { Icon, type IconName } from '@/components/Icon';
import { Journey } from '@/components/Journey';
import { writeJoin } from '@/lib/join-state';

const CHOICES: { path: 'own' | 'code' | 'institution'; icon: IconName; title: string; text: string; href: string }[] = [
  { path: 'own', icon: 'user', title: 'On my own', text: 'Start free with the baseline test. Upgrade only if you want the full roadmap.', href: '/join/verify?path=own' },
  { path: 'code', icon: 'people', title: 'With a join code', text: 'Your school, college, coaching centre or programme gave you a code.', href: '/join/verify?path=code' },
  { path: 'institution', icon: 'shield', title: 'For my institution', text: 'You want NEBRIQO for the learners at your school, college or centre.', href: '/institutions' },
];

const SELF_SIGNUP = process.env.NEXT_PUBLIC_FEATURE_SELF_SIGNUP === 'true';
const VISIBLE = CHOICES.filter((c) => SELF_SIGNUP || c.path !== 'own');   // no public sign-up in release 1

function J1() {
  const sp = useSearchParams();
  useEffect(() => {
    document.title = 'Join NEBRIQO';
    const c = sp.get('category');
    if (c && (LEARNER_CATEGORIES as readonly string[]).includes(c)) writeJoin({ category: c as LearnerCategory });
  }, [sp]);
  const preferred = sp.get('path');
  return (
    <FlowShell title="Join NEBRIQO" back="/">
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[22px] font-bold">How are you joining NEBRIQO?</h1>
        <p className="m-0 text-[15px] text-slate">One account works for all of these. You can add more later.</p>
      </div>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {VISIBLE.map((c) => (
          <li key={c.path}>
            <Link href={c.href} onClick={() => c.path !== 'institution' && writeJoin({ path: c.path })}
              className={`card flex min-h-[88px] items-center gap-4 p-4 no-underline hover:border-violet ${preferred === c.path ? 'border-violet ring-1 ring-violet' : ''}`}>
              <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-lav text-violet"><Icon name={c.icon} size={22} /></span>
              <span className="flex flex-1 flex-col gap-0.5"><span className="text-[17px] font-semibold">{c.title}</span><span className="text-[15px] text-slate">{c.text}</span></span>
              <span className="text-violet"><Icon name="arrow" size={20} /></span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="card p-3"><Journey at={0} /></div>
      <p className="m-0 text-center text-sm text-slate">Already have an account? <Link href="/signin" className="font-semibold text-violet">Sign in</Link></p>
    </FlowShell>
  );
}
export default function Page() { return <Suspense><J1 /></Suspense>; }
