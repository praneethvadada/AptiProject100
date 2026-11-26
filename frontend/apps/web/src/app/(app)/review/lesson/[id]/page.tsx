import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { RemedialLesson } from '@nebriqo/shared';
import { Icon } from '@/components/Icon';
import { StartSession } from '@/components/StartSession';
import { Banner, ButtonLink, Card } from '@/components/ui';
import { learnerContext, serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Lesson for a repeated mistake' };

/** A remedial lesson (MC-04): what goes wrong, the student's own answers where it did, then contrast questions. */
export default async function RemedialPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }] = await Promise.all([params, learnerContext()]);
  let lesson: RemedialLesson;
  try { lesson = await serverApi<RemedialLesson>(`/v1/practice/remedials/${encodeURIComponent(id)}`); }
  catch (e) { if (e instanceof ServerApiError && e.status === 404) notFound(); throw e; }
  const text = (s: string) => <p className="m-0 whitespace-pre-line text-[16px]">{s}</p>;

  return (
    <div className="flex flex-col gap-4">
      <Link href="/review" className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-violet"><Icon name="back" size={18} />Review</Link>
      <div>
        <p className="m-0 text-[13px] text-slate">{lesson.topic.code ? `${lesson.topic.code} · ` : ''}{lesson.topic.name}</p>
        <h1 className="m-0 text-[24px] font-bold">The mistake: {lesson.title}</h1>
      </div>

      {lesson.status === 'cleared' && <Banner kind="ok" title="You cleared this one">You answered {lesson.need} in a row correctly where this mistake was possible.</Banner>}

      {(lesson.description || lesson.example) && (
        <Card as="section" className="flex flex-col gap-3">
          {lesson.description && <><h2 className="m-0 text-lg font-semibold">What goes wrong</h2>{text(lesson.description)}</>}
          {lesson.example && <div className="rounded-lg bg-warn-bg px-3 py-2"><p className="m-0 text-[13px] font-semibold text-warn">For example</p>{text(lesson.example)}</div>}
        </Card>
      )}
      {lesson.lesson && <Card as="section" className="flex flex-col gap-2"><h2 className="m-0 text-lg font-semibold">How to avoid it</h2>{text(lesson.lesson)}</Card>}

      {lesson.yourQuestions.length > 0 && (
        <section aria-labelledby="yours" className="flex flex-col gap-2">
          <h2 id="yours" className="m-0 text-lg font-semibold">Where it happened to you</h2>
          {lesson.yourQuestions.map((q) => (
            <Card key={q.stem} as="article" className="flex flex-col gap-1.5">
              <p className="m-0 break-words font-semibold">{q.stem}</p>
              <p className="m-0 flex items-start gap-2 text-[15px]"><Icon name="x" size={17} className="mt-0.5 flex-none text-err" /><span>You answered <b>{q.yourAnswer}</b>.{q.why ? ` ${q.why}` : ''}</span></p>
              <p className="m-0 flex items-start gap-2 text-[15px]"><Icon name="check" size={17} className="mt-0.5 flex-none text-ok" /><span>The answer is <b>{q.rightAnswer}</b>.{q.solution ? ` ${q.solution}` : ''}</span></p>
              {q.shortcut && <p className="m-0 flex items-start gap-2 text-[15px]"><Icon name="bolt" size={17} className="mt-0.5 flex-none text-violet" /><span>{q.shortcut}</span></p>}
            </Card>
          ))}
        </section>
      )}

      {lesson.status === 'open' ? (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-[14px] text-slate">Contrast questions are ones where this mistake is possible. {lesson.need} right in a row clears it ({lesson.streak} so far). There is no timer.</p>
          <StartSession request={{ kind: 'contrast', remedialId: lesson.id }}>Try contrast questions</StartSession>
        </div>
      ) : (
        <ButtonLink href="/review" full>Back to Review</ButtonLink>
      )}
    </div>
  );
}
