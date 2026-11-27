import type { Metadata } from 'next';
import Link from 'next/link';
import { missionText, type BaselineStatus, type DailyPlan, type LiveWhere, type StudyPlan } from '@nebriqo/shared';
import { AccessCard } from '@/components/AccessCard';
import { AttentionBanner } from '@/components/AttentionBanner';
import { DayPlan } from '@/components/DayPlan';
import { LightNotice } from '@/components/LightMode';
import { SaveDay } from '@/components/SaveDay';
import { MISSION_BUTTON } from '@/components/mission';
import { Icon } from '@/components/Icon';
import { Journey } from '@/components/Journey';
import { Banner, ButtonLink, Card } from '@/components/ui';
import { learnerContext, serverApi, ServerApiError } from '@/lib/server-api';
import { greeting } from '@/lib/learning';

export const metadata: Metadata = { title: 'Home' };

/** Before the plan exists the day's mission is the next step towards it: the baseline, then building the plan. */
function stepBefore(baseline: BaselineStatus | null, planned: boolean): { title: string; text: string; label: string; href: string } | null {
  if (!baseline || baseline.state === 'not_ready' || planned) return null;
  if (baseline.state === 'finished') return { title: 'Build your study plan', text: 'Your baseline is done. See where you start and get your plan week by week.', label: 'See where you start', href: '/baseline/result' };
  if (baseline.state === 'in_progress') return { title: 'Your baseline test is running', text: 'The clock keeps going while you are away. Your saved answers are waiting.', label: 'Continue the test', href: '/baseline/test' };
  if (baseline.state === 'between_parts') return { title: 'Finish your baseline test', text: `Part ${(baseline.stage ?? 1) + 1} starts when you are ready.`, label: 'Go to the next part', href: '/baseline/test' };
  return { title: 'Take your baseline test', text: `${baseline.plan.questions} questions, ${baseline.plan.minutes} minutes, in ${baseline.plan.parts.length} parts. You can pause between parts.`, label: 'Start the baseline', href: '/baseline' };
}

/** Home (wireframe L1): where you are, today's mission and plan, the streak and one mistake to fix. */
export default async function Home({ searchParams }: { searchParams: Promise<{ welcome?: string; joined?: string }> }) {
  const [{ me, access }, sp] = await Promise.all([learnerContext(), searchParams]);
  // Home still opens if a service cannot be reached. A lost session still goes to sign-in.
  const optional = <T,>(path: string) => serverApi<T>(path).catch((e) => { if (e instanceof ServerApiError) return null; throw e; });
  const [baseline, plan, live] = await Promise.all([optional<BaselineStatus>('/v1/baseline'), optional<StudyPlan>('/v1/plan'), optional<LiveWhere>('/v1/live')]);
  const planned = plan?.built ? plan : null;
  const tested = baseline?.state === 'finished';
  // If the plan cannot be read, do not ask for it to be built again.
  const step = stepBefore(baseline, plan?.built !== false);
  const day = step ? null : await optional<DailyPlan>('/v1/today');
  const welcome = sp.welcome === '1' || sp.welcome === 'joined';
  const firstName = me.firstName ?? 'there';

  const about = step && !tested ? 'Your first step is the baseline test. It shows what you already know, so your plan skips it.'
    : day?.week ? `Week ${day.week} of ${day.totalWeeks}.${day.topic ? ` Today is about ${day.topic.name}.` : ''}`
      : [me.profile ? `Goal: ${me.profile.goalName}` : '', me.institution ? `${me.institution.cohortName}, ${me.institution.name}` : ''].filter(Boolean).join(' · ');

  return (
    <div className="flex flex-col gap-4">
      <LightNotice />
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[24px] font-bold">{welcome ? `Welcome, ${firstName}` : `${greeting()}, ${firstName}`}</h1>
        <p className="m-0 text-[15px] text-slate">{about}</p>
      </div>

      {sp.joined === '1' && me.institution && <Banner kind="ok" title={`You have a place in ${me.institution.cohortName}`}>Your progress carried over, and every topic is open to you now.</Banner>}
      {access.attention && <AttentionBanner g={access.attention} />}

      <section className="card p-3" aria-label="Your path">
        <Journey at={planned ? 3 : tested ? 2 : 1} note={!planned && (!baseline || baseline.state === 'not_ready') ? 'Opens soon' : 'You are here'} />
      </section>

      {step ? (
        <section aria-labelledby="mission" className="mission-card on-dark rounded-[16px] bg-cosmos p-5 text-white">
          <p className="m-0 flex items-center gap-2 text-[15px] font-semibold text-mint"><Icon name="star" size={18} />Today’s Mission</p>
          <h2 id="mission" className="m-0 mt-2 text-[22px] font-bold leading-snug text-white">{step.title}</h2>
          <p className="m-0 mt-2 text-[15px] text-[#CBD5E1]">{step.text}</p>
          <Link href={step.href} className={MISSION_BUTTON}><Icon name="arrow" size={18} />{step.label}</Link>
        </section>
      ) : day && day.total > 0 ? (
        <DayPlan day={day} mission={{ title: day.topic?.name ?? 'Keep what you know fresh', text: missionText(day) }} />
      ) : (
        <Card className="flex flex-col gap-3">
          <h2 className="m-0 text-lg font-semibold">{day ? 'Nothing is ready for today yet' : 'Today’s plan cannot be loaded'}</h2>
          <p className="m-0 text-[15px] text-slate">{day ? 'Lessons and questions are being added each week. Your roadmap shows what is open.' : 'Try again in a moment. Your roadmap and lessons are still open.'}</p>
          <ButtonLink href={day ? '/roadmap' : '/home'}>{day ? 'Open your roadmap' : 'Try again'}</ButtonLink>
        </Card>
      )}

      {day && (
        <Card className="flex items-center gap-3">
          <span className="flex-none text-amber"><Icon name="bolt" size={26} /></span>
          <div>
            <p className="m-0 text-[17px] font-bold">{day.streak > 0 ? `${day.streak}-day streak` : 'Start a streak'}</p>
            <p className="m-0 text-[14px] text-slate">Warm-up plus one more item each day</p>
          </div>
        </Card>
      )}

      {day && !step && <SaveDay day={day} />}

      {live?.batch && (
        <Link href="/live" className="card flex min-h-16 items-center justify-between gap-3 px-4 py-3 no-underline hover:border-violet">
          <span className="flex flex-col"><span className="font-semibold">Join a live class</span><span className="text-[14px] text-slate">With the code your trainer shows</span></span>
          <Icon name="arrow" size={18} className="flex-none text-violet" />
        </Link>
      )}

      <Link href="/drills" className="card flex min-h-16 items-center justify-between gap-3 px-4 py-3 no-underline hover:border-violet">
        <span className="flex flex-col"><span className="font-semibold">Speed drills</span><span className="text-[14px] text-slate">60-second sprints, shortcuts, and your speed by topic</span></span>
        <Icon name="arrow" size={18} className="flex-none text-violet" />
      </Link>

      {day?.remedial && (
        <Card className="flex flex-col gap-3">
          <div className="flex gap-3">
            <span className="mt-0.5 flex-none text-err"><Icon name="flag" size={22} /></span>
            <div>
              <p className="m-0 text-[17px] font-bold">One mistake to fix</p>
              <p className="m-0 text-[15px] text-slate">You keep repeating this one: {day.remedial.title}.</p>
            </div>
          </div>
          <ButtonLink href={`/review/lesson/${day.remedial.id}`} variant="secondary" full>Fix it now</ButtonLink>
        </Card>
      )}

      <AccessCard me={me} access={access} />
      {planned && <Link href="/roadmap" className="inline-flex min-h-11 items-center gap-1.5 self-center font-semibold text-violet">See your whole plan<Icon name="arrow" size={18} /></Link>}
    </div>
  );
}
