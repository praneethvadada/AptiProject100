import type { Metadata } from 'next';
import Link from 'next/link';
import { dayText, formatDateIST, type ReviewItem, type ReviewView } from '@nebriqo/shared';
import { Icon } from '@/components/Icon';
import { LevelChip } from '@/components/LevelChip';
import { StartSession } from '@/components/StartSession';
import { ButtonLink, Card, Muted } from '@/components/ui';
import { learnerContext, serverApi } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Review' };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What to come back to today: remedial lessons, topics due for spaced review, and the mistake book. */
export default async function ReviewPage() {
  await learnerContext();
  const r = await serverApi<ReviewView>('/v1/review');
  const ready = r.due.filter((d) => d.hasQuestions);
  const canReview = ready.length > 0 || r.mixTopics > 0;
  const row = (d: ReviewItem, when: string) => (
    <li key={d.topic.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
      <span className="flex min-w-0 flex-col">
        <Link href={`/practice/${d.topic.id}`} className="font-semibold text-ink">{d.topic.code ? `${d.topic.code} · ` : ''}{d.topic.name}</Link>
        <span className="text-[13px] text-slate">{when}{d.lastPassed === false ? ' · last review not passed' : ''}</span>
      </span>
      <LevelChip status={d.status} />
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="m-0 text-[24px] font-bold">Review</h1>
        <Muted>Coming back to a topic after a gap is what makes it stay.</Muted>
      </div>

      {r.remedials.length > 0 && (
        <section aria-labelledby="lessons" className="flex flex-col gap-2">
          <h2 id="lessons" className="m-0 text-lg font-semibold">Lessons for repeated mistakes</h2>
          {r.remedials.map((m) => (
            <Card key={m.id} as="article" className="flex flex-col gap-2 border-[#FDE68A]">
              <p className="m-0 text-[13px] text-slate">{m.topic.code ? `${m.topic.code} · ` : ''}{m.topic.name}</p>
              <h3 className="m-0 text-[17px] font-semibold">Repeated mistake: {m.title}</h3>
              <p className="m-0 text-[14px] text-slate">{m.streak} of {m.need} right in a row. {m.need - m.streak} more to clear it.</p>
              <ButtonLink href={`/review/lesson/${m.id}`} full icon="book">Open the lesson</ButtonLink>
            </Card>
          ))}
        </section>
      )}

      <Card as="section" className="flex flex-col gap-3">
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold"><Icon name="refresh" size={18} className="text-violet" />Spaced review</h2>
        {ready.length > 0 ? (
          <>
            <p className="m-0 text-[15px]">{plural(ready.length, 'topic')} due today.</p>
            <ul className="m-0 list-none p-0">{ready.map((d) => row(d, d.dueOn === r.today ? 'Due today' : `Was due ${dayText(d.dueOn, r.today)}`))}</ul>
          </>
        ) : (
          <Muted>{r.upcoming.length ? `Nothing is due today. The next review is ${dayText(r.upcoming[0]!.dueOn, r.today)}.` : 'Nothing to review yet. A topic joins this list when you reach Mastered in it.'}</Muted>
        )}
        {r.mixTopics > 0 && <p className="m-0 text-[14px] text-slate">Mixed practice is on: questions from {plural(r.mixTopics, 'mastered topic')} are blended in, so you practise choosing the method.</p>}
        {canReview && <StartSession request={{ kind: 'review' }} icon="refresh">{ready.length ? 'Start today’s review' : 'Start a mixed set'}</StartSession>}
        {r.due.length > ready.length && <p className="m-0 text-[13px] text-slate">{plural(r.due.length - ready.length, 'more topic')} due {r.due.length - ready.length === 1 ? 'has' : 'have'} no questions yet and {r.due.length - ready.length === 1 ? 'waits' : 'wait'} until they are added.</p>}
        {r.upcoming.length > 0 && (
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-violet">Coming up</summary>
            <ul className="m-0 list-none p-0">{r.upcoming.map((d) => row(d, `${formatDateIST(d.dueOn, { day: 'numeric', month: 'long' })}, ${dayText(d.dueOn, r.today)}`))}</ul>
          </details>
        )}
      </Card>

      <Card as="section" className="flex flex-col gap-3">
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold"><Icon name="book" size={18} className="text-violet" />Mistake book</h2>
        {r.mistakes.open === 0 ? (
          <Muted>Questions you get wrong are kept here and come back until you can do them.</Muted>
        ) : (
          <>
            <p className="m-0 text-[15px]">{plural(r.mistakes.open, 'question')} in your book; <b>{r.mistakes.due}</b> due today.
              {r.mistakes.due === 0 && r.mistakes.nextDueOn ? ` The next comes back ${dayText(r.mistakes.nextDueOn, r.today)}.` : ''}</p>
            {r.mistakes.due > 0 && <StartSession request={{ kind: 'mistakes' }}>{`Try ${Math.min(10, r.mistakes.due)} of them`}</StartSession>}
            <ButtonLink href="/review/mistakes" variant="secondary" full>See the mistake book</ButtonLink>
          </>
        )}
      </Card>
    </div>
  );
}
