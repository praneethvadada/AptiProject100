import type { Metadata } from 'next';
import { Icon, type IconName } from '@/components/Icon';
import { ButtonLink } from '@/components/ui';

export const metadata: Metadata = { title: 'Made for everyone' };

const GROUPS: { id: string; icon: IconName; title: string; text: string; href: string; cta: string }[] = [
  { id: 'learners', icon: 'user', title: 'Learners', text: 'Know what to learn next, practise at the right pace and see your progress every day.', href: '/join', cta: 'Start free' },
  { id: 'guardians', icon: 'shield', title: 'Parents and guardians', text: 'Learners under 18 need your agreement before NEBRIQO keeps any learning. You will get a short weekly summary of your child’s learning and full control of their data, including withdrawing your agreement at any time.', href: '/help#under-18', cta: 'How agreement works' },
  { id: 'trainers', icon: 'people', title: 'Trainers', text: 'Run live classes from phones, see who is stuck and on what, and teach from ready guides.', href: '/institutions', cta: 'How classes work' },
  { id: 'institutions', icon: 'chart', title: 'Institutions and programmes', text: 'Seats, batches, reports and readiness for every learner you bring on board.', href: '/institutions', cta: 'Talk to us' },
  { id: 'content', icon: 'book', title: 'Content team', text: 'Turn books into reviewed lessons and questions, with every wrong option tied to its mistake.', href: '/institutions', cta: 'Learn more' },
];

export default function ForEveryone() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="m-0 mb-8 font-display text-3xl font-bold">Made for everyone who helps a learner grow</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {GROUPS.map((g) => (
          <section key={g.id} id={g.id} className="card flex scroll-mt-6 flex-col gap-3 p-5" aria-labelledby={`${g.id}-h`}>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-lav text-violet"><Icon name={g.icon} size={22} /></span>
            <h2 id={`${g.id}-h`} className="m-0 text-lg font-semibold">{g.title}</h2>
            <p className="m-0 flex-1 text-[15px] text-slate">{g.text}</p>
            <ButtonLink href={g.href} variant="secondary" className="w-fit">{g.cta}</ButtonLink>
          </section>
        ))}
      </div>
    </div>
  );
}
