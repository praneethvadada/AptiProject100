import Link from 'next/link';
import { Constellation } from '@/components/Constellation';
import { HeroPath } from '@/components/HeroPath';
import { Icon, type IconName } from '@/components/Icon';

const WAYS: { icon: IconName; title: string; text: string; href: string; cta: string }[] = [
  { icon: 'user', title: 'On my own', text: 'Sign up with your mobile number, take the free baseline and upgrade only if you want the full roadmap.', href: '/join?path=own', cta: 'Join on my own' },
  { icon: 'people', title: 'With a join code', text: 'Your school, college, coaching centre or programme gives you a code. Your progress stays yours, always.', href: '/join?path=code', cta: 'Use my join code' },
  { icon: 'shield', title: 'For my institution', text: 'Seats, batches, trainers and reports for every learner you bring on board.', href: '/institutions', cta: 'Talk to us' },
];
const WHY: { icon: IconName; title: string; text: string }[] = [
  { icon: 'star', title: 'Topics in the right order', text: '78 topics, each opening only when the topics it needs are in place.' },
  { icon: 'flag', title: 'Every mistake teaches', text: 'Each wrong answer names the mistake behind it and shows the method.' },
  { icon: 'people', title: 'Trainers see the class live', text: 'Phones vote, the projector shows the result within 2 seconds.' },
];
const STEPS = [
  ['Choose your goal', 'Campus placements, bank exams, Class 10 foundations and more. Batch learners get the goal from their batch.'],
  ['Take the baseline', 'About 58 minutes in two parts. It finds what you already know, so your plan skips it.'],
  ['Get your roadmap', 'Topics in the order they build on each other, paced to your hours a week.'],
  ['Learn and practise', 'Short lessons, then practice at your level. Wrong answers name the mistake and show the method.'],
  ['Mock tests', 'Timed tests in the pattern of the companies and exams you are aiming for.'],
  ['Ready', 'You know where you stand in every topic, with your results to show for it.'],
];

export default function HomePage() {
  return (
    <>
      <section className="on-dark bg-cosmos text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-8 sm:px-6 md:grid-cols-[1.1fr_1fr] md:pt-14">
          <div className="flex flex-col gap-5">
            <p className="m-0 font-display text-sm font-semibold tracking-wide text-[#C4B5FD]">Where Intelligence Takes Shape.</p>
            <h1 className="m-0 font-display text-[34px] font-bold leading-tight text-white sm:text-5xl">Aptitude, learnt in the right order.</h1>
            <p className="m-0 max-w-xl text-[17px] text-[#E2E8F0]">Start with a free baseline test, get a roadmap built around what you already know, and practise until you are test-ready.</p>
            <HeroPath />
          </div>
          <div className="hidden justify-center md:flex"><Constellation /></div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6" aria-labelledby="ways">
        <h2 id="ways" className="m-0 mb-6 font-display text-2xl font-bold">Three ways to join</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {WAYS.map((w) => (
            <Link key={w.title} href={w.href} className="card group flex flex-col gap-3 p-5 no-underline hover:border-violet">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-lav text-violet"><Icon name={w.icon} size={22} /></span>
              <h3 className="m-0 text-lg font-semibold">{w.title}</h3>
              <p className="m-0 flex-1 text-[15px] text-slate">{w.text}</p>
              <span className="inline-flex items-center gap-1.5 font-semibold text-violet">{w.cta}<Icon name="arrow" size={16} /></span>
            </Link>
          ))}
        </div>
      </section>

      <section id="how" className="border-y border-line bg-white" aria-labelledby="how-title">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <h2 id="how-title" className="m-0 mb-6 font-display text-2xl font-bold">How it works</h2>
          <ol className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-violet text-sm font-bold text-white">{i + 1}</span>
                <div><h3 className="m-0 text-base font-semibold">{t}</h3><p className="m-0 text-[15px] text-slate">{d}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6" aria-label="Why NEBRIQO">
        <div className="grid gap-6 md:grid-cols-3">
          {WHY.map((w) => (
            <div key={w.title} className="flex gap-3">
              <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-lav text-violet"><Icon name={w.icon} size={20} /></span>
              <div><h3 className="m-0 text-base font-semibold">{w.title}</h3><p className="m-0 text-[15px] text-slate">{w.text}</p></div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
