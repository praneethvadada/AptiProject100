import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lateText, negativeText, whenText, windowText, type TestIntro } from '@nebriqo/shared';
import { Icon } from '@/components/Icon';
import { StartTest } from '@/components/StartTest';
import { Banner, ButtonLink, Card } from '@/components/ui';
import { serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Test' };

/** What the test is and how it runs, before the clock starts. */
export default async function TestStart({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let t: TestIntro;
  try { t = await serverApi<TestIntro>(`/v1/tests/${encodeURIComponent(id)}`); }
  catch (e) { if (e instanceof ServerApiError && (e.status === 404 || e.status === 400)) notFound(); throw e; }
  const full = t.minutes * 60;
  const short = t.secondsIfStartedNow !== null && t.closesAt && t.secondsIfStartedNow < full ? lateText({ seconds: t.secondsIfStartedNow, fullSeconds: full }, t.closesAt) : null;
  const rules = [
    'The timer runs on NEBRIQO’s clock and keeps running if you leave.',
    'Answers are saved as you give them. Without a connection they wait on your phone and are sent when it returns.',
    t.timing === 'sections' && t.sections.length > 1 ? 'Sections come one after another, each with its own time. You cannot go back to an earlier section.' : 'One timer covers the whole test: move between questions as you like.',
    negativeText(t.negative),
    'Stay on the test screen. Leaving it, or leaving full screen, is recorded and your trainer can see it.',
    t.attemptsAllowed > 1 ? `You can take this test ${t.attemptsAllowed} times. Each attempt has a new paper, and your latest score is the one shown. Use one device.` : 'You have one attempt. Use one device.',
  ];
  return (
    <div className="flex flex-col gap-4">
      <Link href="/tests" className="inline-flex min-h-11 w-fit items-center gap-1.5 font-semibold text-violet"><Icon name="back" size={18} />Tests</Link>
      <div>
        <h1 className="m-0 text-[24px] font-bold">{t.title}</h1>
        <p className="m-0 text-[15px] text-slate">{t.questions} questions · {t.minutes} minutes{t.state === 'open' || t.state === 'upcoming' ? ` · ${windowText(t.opensAt, t.closesAt, t.serverNow)}` : ''}</p>
      </div>
      <section aria-labelledby="sections" className="card p-4">
        <h2 id="sections" className="m-0 text-[17px] font-bold">{t.sections.length === 1 ? 'What it covers' : 'Sections'}</h2>
        <ul className="m-0 mt-1 list-none p-0">
          {t.sections.map((s) => <li key={s.name} className="flex justify-between gap-3 border-t border-line py-2 first:border-t-0"><span>{s.name}</span><span className="flex-none text-slate">{s.questions} questions{s.minutes ? ` · ${s.minutes} min` : ''}</span></li>)}
        </ul>
      </section>
      <Card><h2 className="m-0 text-[17px] font-bold">How it works</h2><ul className="m-0 mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[15px]">{rules.map((r) => <li key={r}>{r}</li>)}</ul></Card>

      {(t.state === 'open' || t.canRetry) && short && <Banner kind="info" title={short.title}>{short.text}</Banner>}
      {t.state === 'open' && t.needsBaseline && <Banner kind="warn" title="Take your baseline test first" action={<ButtonLink href="/baseline" variant="secondary">Go to the baseline</ButtonLink>}>The final test is made to match it, so that your progress can be compared.</Banner>}
      {t.state === 'open' && !t.needsBaseline && <StartTest testId={t.id} />}
      {t.state === 'upcoming' && <Banner kind="info" title="Not open yet">It opens {whenText(t.opensAt!)}. Come back then.</Banner>}
      {t.state === 'missed' && <Banner kind="warn" title="This test has closed">{windowText(null, t.closesAt, t.serverNow)}.</Banner>}
      {t.state === 'in_progress' && <ButtonLink href={`/tests/${t.id}/take`} full icon="clock">Continue the test</ButtonLink>}
      {t.canRetry && (
        <>
          <p className="m-0 text-[15px] text-slate">You have used {t.attemptsUsed} of {t.attemptsAllowed} attempts. {windowText(null, t.closesAt, t.serverNow)}.</p>
          <StartTest testId={t.id} again />
        </>
      )}
      {t.state === 'finished' && <ButtonLink href={`/tests/${t.id}/result`} full variant={t.canRetry ? 'secondary' : 'primary'}>See my result</ButtonLink>}
    </div>
  );
}
