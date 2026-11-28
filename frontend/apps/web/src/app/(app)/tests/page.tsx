import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDateIST, windowText, type TestList } from '@nebriqo/shared';
import { Icon } from '@/components/Icon';
import { Banner, ButtonLink, Card } from '@/components/ui';
import { serverApi } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Tests' };

/** Tests (wireframes L14, L14-S1): what is open or coming, topic tests and past results. */
export default async function Tests() {
  const data = await serverApi<TestList>('/v1/tests');
  const topics = data.tests.filter((t) => t.type === 'topic' && (t.state === 'open' || t.canRetry));
  const planned = data.tests.filter((t) => t.state === 'in_progress' || (t.type !== 'topic' && (t.state === 'open' || t.state === 'upcoming' || t.canRetry)))
    .sort((a, b) => Number(b.state === 'in_progress') - Number(a.state === 'in_progress') || Number(a.state === 'upcoming') - Number(b.state === 'upcoming'));
  const past = data.tests.filter((t) => t.state === 'finished' || t.state === 'missed');
  return (
    <div className="flex flex-col gap-4">
      <h1 className="m-0 text-[24px] font-bold">Tests</h1>
      {!data.complete && <Banner kind="warn" title="Some tests may be missing">We could not check your batch just now. Open this page again in a moment.</Banner>}

      {planned.length === 0 && <Card><p className="m-0 text-[16px] text-slate">Nothing is scheduled right now. Your next test will appear here when it is opened.</p></Card>}
      {planned.map((t) => (
        <Card key={t.id} className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="m-0 text-[17px] font-bold">{t.title}</h2>
            <p className="m-0 text-[14px] text-slate">
              {t.state === 'in_progress' ? 'Running now: the timer has started' : windowText(t.opensAt, t.closesAt, data.serverNow)} · {t.questions} questions · {t.minutes} minutes{t.canRetry ? ` · ${t.attemptsUsed} of ${t.attemptsAllowed} attempts used` : t.state === 'open' && t.attemptsAllowed > 1 ? ` · ${t.attemptsAllowed} attempts` : ''}
            </p>
          </div>
          {t.state === 'in_progress' ? <ButtonLink href={`/tests/${t.id}/take`} className="flex-none">Continue</ButtonLink>
            : <ButtonLink href={`/tests/${t.id}`} variant={t.state === 'open' ? 'primary' : 'secondary'} className="flex-none">{t.canRetry ? 'Try again' : t.state === 'open' ? 'Start' : 'Details'}</ButtonLink>}
        </Card>
      ))}

      {topics.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="m-0 text-[17px] font-bold">Topic tests</h2>
          <p className="m-0 text-[15px] text-slate">Know a topic already? Check yourself with a short timed test.</p>
          <div className="flex flex-wrap gap-2">{topics.map((t) => <ButtonLink key={t.id} href={`/tests/${t.id}`} variant="secondary">{t.title.replace(/^Topic test: /, '')}</ButtonLink>)}</div>
        </Card>
      )}

      {!data.baseline && (
        <Link href="/baseline" className="card flex min-h-16 items-center justify-between gap-3 px-4 py-3 no-underline hover:border-violet">
          <span className="flex flex-col"><span className="font-semibold">Baseline test</span><span className="text-[14px] text-slate">It shows what you already know, so your plan can skip it</span></span>
          <Icon name="arrow" size={18} className="flex-none text-violet" />
        </Link>
      )}

      {(past.length > 0 || data.baseline) && (
        <section aria-labelledby="past" className="card p-4">
          <h2 id="past" className="m-0 text-[17px] font-bold">Past results</h2>
          <ul className="m-0 mt-1 list-none p-0">
            {past.map((t) => (
              <li key={t.id} className="border-t border-line first:border-t-0">
                {t.state === 'finished'
                  ? <Link href={`/tests/${t.id}/result`} className="flex min-h-12 items-center justify-between gap-3 py-2 no-underline"><span>{t.title}</span><span className="flex-none text-slate">{t.percent}%{t.finishedAt ? ` · ${formatDateIST(t.finishedAt, { day: 'numeric', month: 'short' })}` : ''}</span></Link>
                  : <p className="m-0 flex min-h-12 items-center justify-between gap-3 py-2"><span>{t.title}</span><span className="flex-none text-[14px] text-slate">{windowText(null, t.closesAt, data.serverNow)}, not taken</span></p>}
              </li>
            ))}
            {data.baseline && <li className="border-t border-line first:border-t-0"><Link href="/baseline/result" className="flex min-h-12 items-center justify-between gap-3 py-2 no-underline"><span>Baseline</span><span className="flex-none text-slate">{data.baseline.percent}%</span></Link></li>}
          </ul>
        </section>
      )}
    </div>
  );
}
