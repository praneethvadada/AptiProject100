import type { Metadata } from 'next';
import Link from 'next/link';
import { areaSpeedText, formatDateIST, speedSentence, type Dashboard } from '@nebriqo/shared';
import { Icon } from '@/components/Icon';
import { Journey } from '@/components/Journey';
import { StartSession } from '@/components/StartSession';
import { Banner, ButtonLink, Card, Muted } from '@/components/ui';
import { learnerContext, serverApi } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Progress' };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The student's progress (RP-01; wireframes L17 and L17D): mastery, speed, mistakes, test scores and activity. */
export default async function ProgressPage() {
  await learnerContext();
  const d = await serverApi<Dashboard>('/v1/dashboard');
  const tested = d.tests.scores.length > 0;
  const total = d.areas.reduce((t, a) => ({ mastered: t.mastered + a.mastered, total: t.total + a.total }), { mastered: 0, total: 0 });
  const m = d.mistakes;
  return (
    <div data-wide className="flex flex-col gap-4">
      <h1 className="m-0 text-[26px] font-bold">Progress</h1>

      {d.activity.quietWeek && (
        <Banner kind="info" title="No practice last week" action={<StartSession request={{ kind: 'warmup' }} variant="secondary" icon="bolt">Start the warm-up</StartSession>}>
          That is all right. A 10-minute warm-up today restarts your streak.
        </Banner>
      )}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-5">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="card p-3" aria-label="Your path"><Journey at={d.planBuilt ? 3 : tested ? 2 : 1} /></section>

          <Card as="section" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="m-0 text-lg font-semibold">Mastery by area</h2>
              <span className="text-[14px] text-slate">{total.mastered} of {total.total} topics</span>
            </div>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {d.areas.map((a) => (
                <li key={a.key}>
                  <div className="flex items-baseline justify-between gap-3"><span className="text-[16px]">{a.name}</span><span className="text-[14px] text-slate">{a.percent}%</span></div>
                  <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-[#F1F5F9]" role="img" aria-label={`${a.name}: ${a.mastered} of ${a.total} topics mastered`}><div className="h-full rounded-full bg-ok" style={{ width: `${a.percent}%` }} /></div>
                  {a.practised + a.learning > 0 && <p className="m-0 mt-1 text-[13px] text-slate">{[a.practised && `${a.practised} practised`, a.learning && `${a.learning} being learnt`].filter(Boolean).join(', ')}</p>}
                </li>
              ))}
            </ul>
            <Link href="/roadmap" className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-violet">See each topic<Icon name="arrow" size={18} /></Link>
          </Card>

          {d.activity.early ? (
            // Wireframe L17-S1: a trend from a day or two would mislead.
            <Card as="section" className="flex flex-col gap-2">
              <span className="text-violet"><Icon name="chart" size={34} /></span>
              <h2 className="m-0 text-xl font-bold">Your speed and activity appear after a few days</h2>
              <Muted>{tested ? 'Practise for a few days.' : 'Take the baseline and practise for a few days.'} Trends need at least {d.trendDays} days of answers; you have {d.activity.days}.</Muted>
              <ButtonLink href="/home" variant="secondary" full className="mt-1">Go to today’s plan</ButtonLink>
            </Card>
          ) : (
            <Card as="section" className="flex flex-col gap-3">
              <h2 className="m-0 text-lg font-semibold">Speed</h2>
              {d.speed.length ? d.speed.slice(0, 3).map((t) => <p key={t.topic.id} className="m-0 text-[15px] text-slate">{speedSentence(t)}</p>) : <Muted>No topic stands out as slow or careless.</Muted>}
              <Link href="/drills" className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-violet">Time for each topic and speed drills<Icon name="arrow" size={18} /></Link>
            </Card>
          )}

          <Card as="section" className="flex flex-col gap-3">
            <h2 className="m-0 text-lg font-semibold">Mistakes</h2>
            {m.common.length === 0 && !m.book ? <Muted>No mistakes to show yet. Questions you get wrong are kept for you to try again.</Muted> : (
              <>
                {m.common.length > 0 && (
                  <>
                    <p className="m-0 text-[14px] text-slate">Most often in the last {m.days} days:</p>
                    <ul className="m-0 flex list-none flex-col p-0">
                      {m.common.map((x) => <li key={x.title} className="flex items-start justify-between gap-3 border-t border-line py-2 first:border-t-0"><span className="flex min-w-0 flex-col"><span className="text-[15px] first-letter:uppercase">{x.title}</span><span className="text-[13px] text-slate">{x.topic.name}</span></span><span className="flex-none text-[14px] text-slate">{plural(x.times, 'time')}</span></li>)}
                    </ul>
                  </>
                )}
                {m.sureWrong > 0 && <p className="m-0 text-[14px] text-slate">You were sure but wrong {m.sureWrong} of {m.sure} times you said so.</p>}
                {m.book !== null && <p className="m-0 text-[15px]">{plural(m.book, 'question')} in your mistake book{m.lessons ? `, ${plural(m.lessons, 'short lesson')} waiting` : ''}.</p>}
                <ButtonLink href="/review" variant="secondary" full>Go to Review</ButtonLink>
              </>
            )}
          </Card>

          {d.learningGain && (
            <Card as="section" className="flex items-center justify-between gap-3">
              <div>
                <h2 className="m-0 text-lg font-semibold">Learning gain</h2>
                <p className="m-0 text-[14px] text-slate">Baseline {d.learningGain.baseline}% → final {d.learningGain.final}%</p>
                <p className="m-0 mt-1 text-[13px] text-slate">{d.learningGain.change < 0 ? 'Your final score was lower than your baseline.' : d.learningGain.share === null ? 'Your baseline was already full marks.' : 'The share of the marks you could still gain that you did gain.'}</p>
              </div>
              <span className="flex-none text-[32px] font-bold text-violet">{d.learningGain.share === null ? `${d.learningGain.change}` : String(d.learningGain.share).replace('-', '−')}%</span>
            </Card>
          )}

          <Card as="section" className="flex flex-col gap-2">
            <h2 className="m-0 text-lg font-semibold">Test scores</h2>
            {!d.tests.available ? <Muted>Your test scores cannot be loaded just now.</Muted> : tested ? (
              <>
                {d.tests.scores.map((t) => <div key={t.testId ?? 'baseline'} className="flex items-center justify-between gap-3"><span className="flex min-w-0 flex-col"><Link href={t.testId ? `/tests/${t.testId}/result` : '/baseline/result'} className="font-semibold text-ink">{t.name}</Link><span className="text-[13px] text-slate">{formatDateIST(t.takenAt)}</span></span><span className="flex-none text-[24px] font-bold text-violet">{t.percent}%</span></div>)}
                {!d.learningGain && <p className="m-0 text-[14px] text-slate">Your learning gain shows after the final test, compared with your baseline.</p>}
              </>
            ) : <><Muted>No test taken yet.</Muted><ButtonLink href="/baseline" variant="secondary" full>See the baseline test</ButtonLink></>}
          </Card>

          {!d.activity.early && (
            <Card as="section" className="flex flex-col gap-1">
              <h2 className="m-0 text-lg font-semibold">{d.activity.active} of {d.activity.of} days active</h2>
              {d.planCompletion && <Muted>Plan completion {d.planCompletion.percent}%: {d.planCompletion.done} of {d.planCompletion.due} topics due by week {d.week} practised.</Muted>}
            </Card>
          )}
        </div>

        {/* On a computer the same facts as a table (wireframe L17D). */}
        <Card as="section" className="hidden lg:sticky lg:top-20 lg:block">
          <h2 className="m-0 text-lg font-semibold">Table view</h2>
          <table className="mt-2 w-full border-collapse text-[15px]">
            <thead><tr className="text-slate"><th scope="col" className="py-2 text-left">Area</th><th scope="col" className="py-2 text-right">Mastered</th><th scope="col" className="py-2 text-right">Speed</th></tr></thead>
            <tbody>
              {d.areas.map((a) => <tr key={a.key} className="border-t border-line"><th scope="row" className="py-2 text-left font-normal">{a.name}</th><td className="py-2 text-right">{a.mastered} of {a.total}</td><td className="py-2 text-right">{areaSpeedText(a.speed)}</td></tr>)}
              <tr className="border-t border-line"><th scope="row" className="py-2 text-left font-normal">Total</th><td className="py-2 text-right">{total.mastered} of {total.total}</td><td /></tr>
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
