import type { Metadata } from 'next';
import Link from 'next/link';
import { dayText, type MistakeBook } from '@nebriqo/shared';
import { Icon } from '@/components/Icon';
import { StartSession } from '@/components/StartSession';
import { ButtonLink, Card, Chip, Muted } from '@/components/ui';
import { learnerContext, serverApi } from '@/lib/server-api';
import { todayIST } from '@/lib/learning';

export const metadata: Metadata = { title: 'Mistake book' };

export default async function MistakesPage() {
  await learnerContext();
  const book = await serverApi<MistakeBook>('/v1/practice/mistakes');
  const due = book.mistakes.filter((m) => m.due).length;
  const today = todayIST();
  return (
    <div className="flex flex-col gap-4">
      <Link href="/review" className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-violet"><Icon name="back" size={18} />Review</Link>
      <div>
        <h1 className="m-0 text-[24px] font-bold">Mistake book</h1>
        <Muted>A question leaves the book after you get it right {book.steps} times, each after a longer gap.</Muted>
      </div>
      {due > 0 && <StartSession request={{ kind: 'mistakes' }}>{`Try ${Math.min(10, due)} due today`}</StartSession>}
      {book.mistakes.length === 0 ? (
        <Card className="flex flex-col gap-3">
          <p className="m-0">Your mistake book is empty.</p>
          <ButtonLink href="/roadmap" variant="secondary" full icon="map">Go to the roadmap</ButtonLink>
        </Card>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {book.mistakes.map((m) => (
            <li key={m.questionId}>
              <Card as="article" className="flex flex-col gap-1.5">
                <p className="m-0 text-[13px] text-slate">{m.topic.code ? `${m.topic.code} · ` : ''}{m.topic.name}</p>
                <p className="m-0 break-words font-semibold">{m.stem}</p>
                <p className="m-0 text-[14px]">{m.mistake ? <>The mistake: {m.mistake}.</> : 'A careless slip.'}{m.timesWrong > 1 ? ` Wrong ${m.timesWrong} times.` : ''}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {m.due ? <Chip kind="prep">Due today</Chip> : <Chip kind="new">Comes back {dayText(m.dueOn, today)}</Chip>}
                  <span className="text-[13px] text-slate">{m.step} of {book.steps} passed</span>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
