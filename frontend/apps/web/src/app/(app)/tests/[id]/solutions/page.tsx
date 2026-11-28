import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { durationText, type ExamSolutions } from '@nebriqo/shared';
import { Icon } from '@/components/Icon';
import { QuestionContext } from '@/components/QuestionContext';
import { Card, cls } from '@/components/ui';
import { serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Solutions' };

type Question = ExamSolutions['sections'][number]['questions'][number];

function Solution({ q }: { q: Question }) {
  const verdict = q.correct ? 'Right' : q.yourKey ? 'Not right' : 'Not answered';
  return (
    <li className="flex flex-col gap-2">
      {q.context && <QuestionContext context={q.context} />}
      <Card as="article" className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <p className="m-0 text-[13px] text-slate">Question {q.no} · {q.topic.name}</p>
          <p className={cls('m-0 inline-flex flex-none items-center gap-1 text-[14px] font-semibold', q.correct ? 'text-ok' : q.yourKey ? 'text-err' : 'text-slate')}>
            {(q.correct || q.yourKey) && <Icon name={q.correct ? 'check' : 'x'} size={15} strokeWidth={2.4} />}{verdict}
          </p>
        </div>
        <h3 className="m-0 whitespace-pre-line text-[17px] font-medium leading-snug">{q.stem}</h3>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {q.options.map((o) => {
            const right = o.key === q.correctKey, mine = o.key === q.yourKey;
            return (
              <li key={o.key} className={cls('flex items-start justify-between gap-3 rounded-[12px] border-[1.5px] px-3.5 py-2.5', right ? 'border-ok bg-ok-bg' : mine ? 'border-err bg-err-bg' : 'border-line')}>
                <span className="min-w-0 break-words"><b className="mr-2">{o.key}</b>{o.text}</span>
                {(right || mine) && <span className={cls('flex-none text-[13px] font-semibold', right ? 'text-ok' : 'text-err')}>{right && mine ? 'Your answer, correct' : right ? 'Correct answer' : 'Your answer'}</span>}
              </li>
            );
          })}
        </ul>
        {q.solution && <p className="m-0 text-[15px]"><span className="font-semibold">Worked solution: </span>{q.solution}</p>}
        <p className={cls('m-0 text-[13px]', q.yourKey && q.seconds > q.targetSeconds ? 'text-warn' : 'text-slate')}>{q.yourKey ? `You took ${durationText(q.seconds)}; the target is ${durationText(q.targetSeconds)}.` : `The target is ${durationText(q.targetSeconds)}.`}</p>
      </Card>
    </li>
  );
}

/** Every question with the right answer and the working, open once the test is over for everyone (AS-06). */
export default async function Solutions({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string; attempt?: string }> }) {
  const [{ id }, { show, attempt }] = await Promise.all([params, searchParams]);
  let data: ExamSolutions;
  try { data = await serverApi<ExamSolutions>(`/v1/tests/${encodeURIComponent(id)}/solutions${attempt ? `?attempt=${encodeURIComponent(attempt)}` : ''}`); }
  catch (e) { if (e instanceof ServerApiError && ['solutions_not_open', 'not_finished', 'test_not_found'].includes(e.code)) redirect(`/tests/${id}/result`); throw e; }
  const wrongOnly = show === 'missed';
  const sections = data.sections.map((s) => ({ ...s, questions: wrongOnly ? s.questions.filter((q) => !q.correct) : s.questions })).filter((s) => s.questions.length);
  const all = data.sections.flatMap((s) => s.questions);
  // Plain links: these pages are loaded whole, like the one that leads here.
  const tab = (href: string, on: boolean, label: string) => <a href={href} aria-current={on ? 'page' : undefined} className={cls('inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 text-[14px] font-semibold no-underline', on ? 'border-violet bg-lav text-violet' : 'border-control bg-white text-ink')}>{label}</a>;
  return (
    <div className="flex flex-col gap-4">
      <Link href={`/tests/${id}/result?attempt=${data.attempt}`} className="inline-flex min-h-11 w-fit items-center gap-1.5 font-semibold text-violet"><Icon name="back" size={18} />Result</Link>
      <div><h1 className="m-0 text-[24px] font-bold">Solutions</h1><p className="m-0 text-slate">{data.title}</p></div>
      <nav aria-label="Which questions" className="flex flex-wrap gap-2">
        {tab(`/tests/${id}/solutions?attempt=${data.attempt}`, !wrongOnly, `All ${all.length}`)}
        {tab(`/tests/${id}/solutions?attempt=${data.attempt}&show=missed`, wrongOnly, `Missed ${all.filter((q) => !q.correct).length}`)}
      </nav>
      {sections.length === 0 && <Card><p className="m-0">You got every question right.</p></Card>}
      {sections.map((s) => (
        <section key={s.name} aria-label={s.name} className="flex flex-col gap-3">
          <h2 className="m-0 text-[17px] font-bold">{s.name}</h2>
          <ol className="m-0 flex list-none flex-col gap-4 p-0">{s.questions.map((q) => <Solution key={q.id} q={q} />)}</ol>
        </section>
      ))}
    </div>
  );
}
