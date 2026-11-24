import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDateIST } from '@nebriqo/shared';
import { AccessCard } from '@/components/AccessCard';
import { AttentionBanner } from '@/components/AttentionBanner';
import { Icon } from '@/components/Icon';
import { Journey } from '@/components/Journey';
import { Banner, ButtonLink, Chip } from '@/components/ui';
import { getTopics, learnerContext } from '@/lib/server-api';
import { greeting, minutesFor, nextLesson } from '@/lib/learning';

export const metadata: Metadata = { title: 'Home' };

export default async function Home({ searchParams }: { searchParams: Promise<{ welcome?: string; joined?: string }> }) {
  const [{ me, access }, topics, sp] = await Promise.all([learnerContext(), getTopics(), searchParams]);
  const canStartNew = access.topicsPerWeek === null || access.topicsStartedThisWeek < access.topicsPerWeek;
  const next = nextLesson(topics, canStartNew);
  // On the free plan with this week's topics used, show topics already started first, then what opens next week, clearly marked.
  const upcoming = topics
    .filter((t) => t.lessonStatus === 'published' && t.chunksRead < t.chunksTotal && t.id !== next?.topic.id)
    .sort((a, b) => Number(b.startedByMe) - Number(a.startedByMe))
    .slice(0, 3);
  const opensOn = formatDateIST(access.weekResetsOn, { weekday: 'long' });
  const welcome = sp.welcome === '1' || sp.welcome === 'joined';
  const firstName = me.firstName ?? 'there';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[24px] font-bold">{welcome ? `Welcome, ${firstName}` : `${greeting()}, ${firstName}`}</h1>
        <p className="m-0 text-[15px] text-slate">{me.profile ? `Goal: ${me.profile.goalName}` : ''}{me.institution ? ` · ${me.institution.cohortName}, ${me.institution.name}` : ''}</p>
      </div>

      {sp.joined === '1' && me.institution && <Banner kind="ok" title={`You have a place in ${me.institution.cohortName}`}>Your progress carried over, and every topic is open to you now.</Banner>}
      {access.attention && <AttentionBanner g={access.attention} />}

      <section className="card p-3" aria-label="Your path">
        <Journey at={1} note="Opens soon" />
        <p className="m-0 mt-2 px-1 text-center text-[13px] text-slate">Your baseline test is being prepared. Start with the lessons for your first weeks now; they count towards your plan.</p>
      </section>

      {next ? (
        <section aria-labelledby="mission" className="rounded-[14px] bg-violet p-5 text-white">
          <p id="mission" className="m-0 text-sm font-semibold text-[#E9E3FF]">Today’s Mission</p>
          <h2 className="m-0 mt-1 text-[22px] font-bold text-white">{next.resume ? `Continue ${next.topic.name}` : next.first ? `Read your first lesson: ${next.topic.name}` : `Next lesson: ${next.topic.name}`}</h2>
          <p className="m-0 mt-1 text-[15px] text-[#F3F0FF]">
            {next.resume ? `Part ${next.topic.chunksRead + 1} of ${next.topic.chunksTotal}. About ${minutesFor(next.topic.chunksTotal - next.topic.chunksRead)} minutes left.` : `${next.topic.chunksTotal} short parts, about ${minutesFor(next.topic.chunksTotal)} minutes, with one step for you to try in each worked example.`}
          </p>
          <ButtonLink href={`/learn/${next.topic.id}`} variant="on-dark" className="mt-4">{next.resume ? 'Continue the lesson' : 'Start the lesson'}</ButtonLink>
        </section>
      ) : (
        <section className="card p-5">
          {canStartNew ? (
            <>
              <h2 className="m-0 text-lg font-semibold">You have read every lesson that is ready</h2>
              <p className="m-0 mt-1 text-[15px] text-slate">New lessons are being added each week. Ask to be told when one is ready from its page in Lessons.</p>
            </>
          ) : (
            <>
              <h2 className="m-0 text-lg font-semibold">You have finished this week’s topics</h2>
              <p className="m-0 mt-1 text-[15px] text-slate">Well done. Two new topics open on {opensOn}. Until then, reading a lesson again is a good way to make it stay.</p>
            </>
          )}
        </section>
      )}

      <AccessCard me={me} access={access} />

      {upcoming.length > 0 && (
        <section aria-labelledby="up-next" className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 id="up-next" className="m-0 text-lg font-semibold">Up next</h2>
            <Link href="/learn" className="inline-flex min-h-11 items-center font-semibold text-violet">All lessons</Link>
          </div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {upcoming.map((t) => (
              <li key={t.id}>
                <Link href={`/learn/${t.id}`} className="card flex min-h-14 items-center justify-between gap-3 px-4 py-3 no-underline hover:border-violet">
                  <span className="flex flex-col"><span className="font-semibold">{t.name}</span><span className="text-[13px] text-slate">{t.track} · Week {t.week}</span></span>
                  {t.chunksRead > 0 ? <Chip kind="reading">Part {t.chunksRead + 1} of {t.chunksTotal}</Chip> : !canStartNew && !t.startedByMe ? <Chip kind="wait">Opens {opensOn}</Chip> : <Icon name="arrow" size={18} className="text-violet" />}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
