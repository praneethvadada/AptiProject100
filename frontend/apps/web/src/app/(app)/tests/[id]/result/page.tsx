import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { durationText, focusText, negativeText, solutionsText, type ExamResult } from '@nebriqo/shared';
import { Icon } from '@/components/Icon';
import { LateNote } from '@/components/LateNote';
import { Banner, ButtonLink, Card, cls } from '@/components/ui';
import { serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Result' };

const signed = (n: number) => String(n).replace('-', '−');
const TOPICS_SHOWN = 6;

/** "typical 1 min 5 s, target 1 min", or nothing when nothing was answered. */
const pace = (x: { medianSeconds: number | null; targetSeconds: number | null }) =>
  x.medianSeconds === null || x.targetSeconds === null ? null : `typical ${durationText(x.medianSeconds)}, target ${durationText(x.targetSeconds)}`;

function TopicRow({ t }: { t: ExamResult['topics'][number] }) {
  return (
    <li className="flex items-start justify-between gap-3 border-t border-line py-2 first:border-t-0">
      <span className="min-w-0"><span className="block">{t.topic.name}</span>{pace(t) && <span className={cls('block text-[13px]', t.slow ? 'text-warn' : 'text-slate')}>{t.slow ? 'Slow: ' : ''}{pace(t)}</span>}</span>
      <span className="flex-none text-slate">{t.correct} of {t.total}</span>
    </li>
  );
}

/** Results and analysis (R-19; AS-06; wireframes L16, L16-S1). */
export default async function Result({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ attempt?: string }> }) {
  const [{ id }, { attempt }] = await Promise.all([params, searchParams]);
  let r: ExamResult;
  try { r = await serverApi<ExamResult>(`/v1/tests/${encodeURIComponent(id)}/result${attempt ? `?attempt=${encodeURIComponent(attempt)}` : ''}`); }
  catch (e) { if (e instanceof ServerApiError && ['not_finished', 'test_not_found'].includes(e.code)) redirect(`/tests/${id}`); throw e; }
  const s = r.score;
  const first = r.workOn[0];
  return (
    <div className="flex flex-col gap-4">
      <Link href="/tests" className="inline-flex min-h-11 w-fit items-center gap-1.5 font-semibold text-violet"><Icon name="back" size={18} />Tests</Link>
      {r.timedOut.length > 0 && <Banner kind="info" title="Submitted when the time ran out">We marked the answers saved before the end{r.sections.length > 1 ? `: ${r.timedOut.join(', ')}` : ''}.</Banner>}
      <LateNote testId={r.testId} />
      {focusText(r.focus) && <Banner kind="info" title="Recorded during this test">{focusText(r.focus)}</Banner>}
      {r.running && <Banner kind="warn" title="Your next attempt is running" action={<ButtonLink href={`/tests/${r.testId}/take`}>Continue it</ButtonLink>}>Its timer has started.</Banner>}
      {r.attempts.length > 1 && (
        <nav aria-label="Attempts" className="flex flex-wrap gap-2">
          {r.attempts.map((a) => <a key={a.no} href={`/tests/${r.testId}/result?attempt=${a.no}`} aria-current={a.no === r.attempt ? 'page' : undefined}
            className={cls('inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 text-[14px] font-semibold no-underline', a.no === r.attempt ? 'border-violet bg-lav text-violet' : 'border-control bg-white text-ink')}>Attempt {a.no} · {a.percent}%</a>)}
        </nav>
      )}
      <div>
        <h1 className="m-0 text-[28px] font-bold leading-tight">{r.negative ? `${signed(s.marks)} of ${s.outOf} marks` : `${s.correct} of ${s.outOf}`} · {s.percent}%</h1>
        <p className="m-0 text-slate">{r.title} · {r.minutes} minute{r.minutes === 1 ? '' : 's'}</p>
      </div>

      <section aria-label="Accuracy and speed" className="card p-4">
        <dl className="m-0 grid grid-cols-3 gap-3 text-center">
          <div><dt className="text-[13px] text-slate">Accuracy</dt><dd className="m-0 text-[22px] font-bold">{r.accuracyPercent === null ? '–' : `${r.accuracyPercent}%`}</dd></div>
          <div><dt className="text-[13px] text-slate">Typical time</dt><dd className={cls('m-0 text-[22px] font-bold', r.slow && 'text-warn')}>{r.medianSeconds === null ? '–' : durationText(r.medianSeconds)}</dd></div>
          <div><dt className="text-[13px] text-slate">Right in time</dt><dd className="m-0 text-[22px] font-bold">{r.withinTarget} of {s.outOf}</dd></div>
        </dl>
        <p className="m-0 mt-3 text-[14px] text-slate">
          {s.correct} right · {s.wrong} wrong · {s.unanswered} not answered. Accuracy counts the questions you answered
          {r.targetSeconds === null ? '.' : `; the target is about ${durationText(r.targetSeconds)} a question.`} {r.negative ? negativeText(r.negative) : ''}
        </p>
      </section>

      <section aria-label="By section" className="card p-4">
        <ul className="m-0 list-none p-0">
          {r.sections.map((x) => (
            <li key={x.name} className="border-t border-line py-2 first:border-t-0">
              <div className="flex justify-between gap-3"><span>{x.name}</span><span className="flex-none text-slate">{x.correct} of {x.total}{r.negative ? ` · ${signed(x.marks)} marks` : ''} · {durationText(x.seconds)}</span></div>
              {x.accuracyPercent !== null && <p className={cls('m-0 text-[13px]', x.slow ? 'text-warn' : 'text-slate')}>{x.accuracyPercent}% of those answered{pace(x) ? ` · ${x.slow ? 'slow: ' : ''}${pace(x)}` : ''}</p>}
            </li>
          ))}
        </ul>
      </section>

      {first && (
        <Card className="flex flex-col gap-3">
          <h2 className="m-0 text-[17px] font-bold">Work on these</h2>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {r.workOn.map((w) => <li key={w.topic.id}><Link href={`/practice/${w.topic.id}`} className="inline-flex min-h-11 items-center rounded-full bg-lav px-3.5 font-semibold text-violet no-underline">{w.topic.name}{w.why === 'speed' ? ' (speed)' : ''}</Link></li>)}
          </ul>
          <ButtonLink href={`/practice/${first.topic.id}`} variant="secondary" full>{`Practise ${first.topic.name}`}</ButtonLink>
        </Card>
      )}

      <section aria-labelledby="topics" className="card p-4">
        <h2 id="topics" className="m-0 text-[17px] font-bold">By topic</h2>
        <p className="m-0 text-[13px] text-slate">The ones to strengthen come first.</p>
        <ul className="m-0 mt-1 list-none p-0">{r.topics.slice(0, TOPICS_SHOWN).map((t) => <TopicRow key={t.topic.id} t={t} />)}</ul>
        {r.topics.length > TOPICS_SHOWN && (
          <details className="border-t border-line">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold text-violet">Show all {r.topics.length} topics</summary>
            <ul className="m-0 list-none p-0">{r.topics.slice(TOPICS_SHOWN).map((t) => <TopicRow key={t.topic.id} t={t} />)}</ul>
          </details>
        )}
      </section>

      {/* A full page load: switching to the solutions inside the app sometimes did nothing after a first visit. */}
      {r.solutions.open
        ? <ButtonLink href={`/tests/${r.testId}/solutions?attempt=${r.attempt}`} full icon="book" fullPage>See the solutions</ButtonLink>
        : <Card className="flex items-center gap-3"><span className="flex-none text-slate"><Icon name="lock" size={22} /></span><p className="m-0 text-[15px] text-slate">{solutionsText(r.solutions, new Date().toISOString())}</p></Card>}
      {r.canRetry && <ButtonLink href={`/tests/${r.testId}`} full variant="secondary" icon="refresh">{`Try again (${r.attempts.length} of ${r.attemptsAllowed} attempts used)`}</ButtonLink>}
      <ButtonLink href="/home" full variant="secondary">Back to home</ButtonLink>
    </div>
  );
}
