import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDateIST, type BookmarkItem, type TopicCard } from '@nebriqo/shared';
import { AccessCard } from '@/components/AccessCard';
import { Chip } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { getTopics, learnerContext, serverApi } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Lessons' };

export default async function Lessons() {
  const [{ me, access }, topics, bookmarks] = await Promise.all([learnerContext(), getTopics(), serverApi<BookmarkItem[]>('/v1/content/bookmarks')]);
  const allowanceUsed = access.topicsPerWeek !== null && access.topicsStartedThisWeek >= access.topicsPerWeek;
  const opensOn = formatDateIST(access.weekResetsOn, { weekday: 'long' });
  const weeks = [...new Set(topics.map((t) => t.week))];

  const chip = (t: TopicCard) => {
    if (t.lessonStatus === 'in_preparation') return <Chip kind="prep">In preparation</Chip>;
    if (t.chunksTotal > 0 && t.chunksRead >= t.chunksTotal) return <Chip kind="done">Read</Chip>;
    if (t.chunksRead > 0) return <Chip kind="reading">Part {t.chunksRead + 1} of {t.chunksTotal}</Chip>;
    if (allowanceUsed && !t.startedByMe) return <Chip kind="wait">Opens {opensOn}</Chip>;
    return <Chip kind="new">Not started</Chip>;
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-[24px] font-bold">Lessons</h1>
      {access.topicsPerWeek !== null && <AccessCard me={me} access={access} />}
      {bookmarks.length > 0 && (
        <section aria-labelledby="bookmarks" className="flex flex-col gap-2">
          <h2 id="bookmarks" className="m-0 flex items-center gap-2 text-lg font-semibold"><Icon name="bookmark" size={18} className="text-violet" />Bookmarks</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {bookmarks.map((b) => (
              <li key={`${b.topicId}-${b.partOrder}`}>
                <Link href={`/learn/${b.topicId}?part=${b.partOrder}`} className="card flex min-h-14 flex-col gap-0.5 px-4 py-3 no-underline hover:border-violet">
                  <span className="font-semibold">{b.partTitle}</span>
                  <span className="text-[13px] text-slate">{b.topicName}</span>
                  {b.note && <span className="mt-1 text-[14px] text-ink">{b.note}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {topics.length === 0 ? (
        <section className="card flex flex-col items-center gap-2 p-8 text-center">
          <Icon name="book" size={32} className="text-violet" />
          <h2 className="m-0 text-lg font-semibold">Your lessons will appear here</h2>
          <p className="m-0 text-[15px] text-slate">The first lessons for your goal are being added. Check back soon.</p>
        </section>
      ) : weeks.map((w) => (
        <section key={w} aria-labelledby={`w${w}`} className="flex flex-col gap-2">
          <h2 id={`w${w}`} className="m-0 text-sm font-semibold text-slate">Week {w}</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {topics.filter((t) => t.week === w).map((t) => (
              <li key={t.id}>
                <Link href={`/learn/${t.id}`} className="card flex min-h-16 items-center justify-between gap-3 px-4 py-3 no-underline hover:border-violet">
                  <span className="flex min-w-0 flex-col"><span className="font-semibold">{t.name}</span><span className="text-[13px] text-slate">{t.track}</span></span>
                  {chip(t)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
