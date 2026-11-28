'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { itemText, type DailyPlan, type DayItem, type PracticeSession } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { Banner, cls } from './ui';
import { Icon } from './Icon';
import { MISSION_BUTTON } from './mission';

const SESSIONS = { warmup: 'warmup', review: 'review', mistakes: 'mistakes' } as const;
const lessonHref = (item: DayItem, day: DailyPlan) => (item.id === 'learn' ? `/learn/${day.topic?.id}` : item.id === 'practise' ? `/practice/${day.topic?.id}` : null);

/** Starting today's items: lessons and topic practice have their own pages; the rest start a session straight away. */
function useStart() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function start(kind: keyof typeof SESSIONS) {
    setBusy(kind); setError(null);
    try {
      const s = await api<PracticeSession>('/v1/practice/sessions', { body: { kind: SESSIONS[kind] } });
      router.push(`/practice/session/${s.session.id}`);
    } catch (e) {
      // No connection: what was saved on the phone can still be done.
      if (e instanceof ApiFailure && e.status === 0) return window.location.assign('/offline');
      setError(e instanceof ApiFailure ? e.message : 'That did not start. Please try again.');
      setBusy(null);
      if (e instanceof ApiFailure && e.code === 'nothing_due') router.refresh();     // done elsewhere meanwhile
    }
  }
  return { start, busy, error };
}

/** One item: a link or a button while it is to do, plain once it is done. */
function Action({ item, day, className, children, start, busy }: { item: DayItem; day: DailyPlan; className: string; children: ReactNode; start: ReturnType<typeof useStart>['start']; busy: string | null }) {
  const href = lessonHref(item, day);
  if (href) return <Link href={href} className={className}>{children}</Link>;
  const kind = item.id as keyof typeof SESSIONS;
  return <button type="button" className={className} disabled={!!busy} aria-busy={busy === kind || undefined} onClick={() => void start(kind)}>{children}</button>;
}

/** The day's mission and checklist (wireframe L1; LP-06). */
export function DayPlan({ day, mission }: { day: DailyPlan; mission: { title: string; text: string } }) {
  const { start, busy, error } = useStart();
  const next = day.items.find((i) => !i.done);
  const row = 'flex w-full items-center gap-3 py-3.5 text-left';
  return (
    <>
      {next ? (
        <section aria-labelledby="mission" className="mission-card on-dark rounded-[16px] bg-cosmos p-5 text-white">
          <p className="m-0 flex items-center gap-2 text-[15px] font-semibold text-mint"><Icon name="star" size={18} />Today’s Mission</p>
          <h2 id="mission" className="m-0 mt-2 text-[22px] font-bold leading-snug text-white">{mission.title}</h2>
          <p className="m-0 mt-2 text-[15px] text-[#CBD5E1]">{mission.text}</p>
          <Action item={next} day={day} start={start} busy={busy} className={MISSION_BUTTON}><Icon name="arrow" size={18} />{day.done ? 'Continue today’s plan' : 'Start today’s plan'}</Action>
        </section>
      ) : (
        <section aria-labelledby="mission" className="rounded-[16px] border border-[#A7F3D0] bg-ok-bg p-5">
          <p className="m-0 flex items-center gap-2 text-[15px] font-semibold text-ok"><Icon name="check" size={18} strokeWidth={2.4} />Plan done for today</p>
          <h2 id="mission" className="m-0 mt-2 text-[22px] font-bold leading-snug">Orbit complete. See you tomorrow.</h2>
          <p className="m-0 mt-2 text-[15px] text-slate">Want more? A 60-second sprint keeps your speed up.</p>
          <Link href="/drills" className="mt-3 inline-flex min-h-11 items-center rounded-[10px] border-[1.5px] border-violet bg-white px-5 py-3 font-semibold text-violet no-underline">Try a sprint</Link>
        </section>
      )}
      {error && <Banner kind="err" title="That did not start">{error}</Banner>}

      <section aria-labelledby="today" className="card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="today" className="m-0 text-[19px] font-bold">Today’s plan</h2>
          <span className="text-[14px] text-slate">{day.done} of {day.total} done</span>
        </div>
        <ul className="m-0 mt-1 list-none p-0">
          {day.items.map((item) => {
            const body = (
              <>
                <span aria-hidden="true" className={cls('flex h-7 w-7 flex-none items-center justify-center rounded-lg border-2', item.done ? 'border-ok bg-ok text-white' : 'border-control bg-white')}>{item.done && <Icon name="check" size={16} strokeWidth={2.8} />}</span>
                <span className={cls('min-w-0 flex-1 text-[16px]', item.done ? 'text-slate line-through' : 'text-ink')}>{itemText(item, day)}<span className="sr-only">{item.done ? ', done' : ', to do'}</span></span>
                <span className="flex-none text-[14px] text-slate">{item.minutes} min</span>
              </>
            );
            return (
              <li key={item.id} className="border-t border-line first:border-t-0">
                {item.done ? <div className={row}>{body}</div> : <Action item={item} day={day} start={start} busy={busy} className={cls(row, 'min-h-14 no-underline hover:bg-bg')}>{body}</Action>}
              </li>
            );
          })}
        </ul>
        {!day.topic && <p className="m-0 mt-2 border-t border-line pt-3 text-[14px] text-slate">No new topic is ready to learn yet: lessons and questions are being added. <Link href="/roadmap" className="font-semibold text-violet">See your roadmap</Link></p>}
      </section>
    </>
  );
}
