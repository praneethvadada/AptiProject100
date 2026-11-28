'use client';
import { useEffect, useState } from 'react';
import { withWaiting } from '@nebriqo/shared';
import { savedLessons, savedSessions, type SavedLesson, type SavedSession } from '@/lib/outbox';
import { PracticeRunner } from './PracticeRunner';
import { useStudent, useWaiting } from './Offline';
import { Banner, Card } from './ui';
import { Icon } from './Icon';

/** Practice and lessons kept on the phone (R-16; wireframe L5-S1). Works with no connection: everything comes from the phone. */
export function SavedPractice() {
  const userId = useStudent();
  const { ops, ready } = useWaiting();
  const [saved, setSaved] = useState<{ sessions: SavedSession[]; lessons: SavedLesson[] } | null>(null);
  const [open, setOpen] = useState<SavedSession | null>(null);
  const [missed, setMissed] = useState(false);

  // Sent here because another page could not load: open it straight away if it is saved.
  useEffect(() => {
    const from = new URLSearchParams(window.location.search).get('from');
    if (!from) return;
    const wanted = savedSessions(userId).find((s) => from === `/practice/session/${s.pack.session.id}`);
    if (wanted) setOpen(wanted); else setMissed(true);
  }, [userId]);
  // Read again after closing a session, so the counts are current.
  useEffect(() => { setSaved({ sessions: savedSessions(userId), lessons: savedLessons(userId) }); }, [userId, open, ops]);

  if (open) {
    const key = open.pack.key;
    // The latest copy, with anything still waiting to be sent counted as answered.
    const now = savedSessions(userId).find((s) => s.pack.session.id === open.pack.session.id) ?? open;
    const pack = withWaiting(now.pack, ops, (questionId, chosen) => key[questionId]?.correctKey === chosen);
    const leave = () => { window.history.replaceState(null, '', '/offline'); setMissed(false); setOpen(null); window.scrollTo({ top: 0 }); };
    return <PracticeRunner key={pack.session.id} initial={pack} onLeave={leave} />;
  }
  if (!saved || !ready) return <p role="status" className="m-0 text-slate">Looking on this phone…</p>;

  const sessions = saved.sessions.filter((s) => !s.pack.session.completed);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="m-0 text-[24px] font-bold">Saved on this phone</h1>
        <p className="m-0 text-[15px] text-slate">These open without a connection. What you answer is sent when you are back online.</p>
      </div>
      {missed && <Banner kind="off" title="That page needs a connection">Here is what you can do meanwhile.</Banner>}
      {!sessions.length && !saved.lessons.length && (
        <Card><p className="m-0 text-[15px]">Nothing is saved yet. When you are online, choose <b>Save today for offline</b> on Home, or <b>Save for offline</b> on a lesson.</p></Card>
      )}
      {sessions.length > 0 && (
        <section aria-labelledby="saved-practice" className="card p-4">
          <h2 id="saved-practice" className="m-0 text-[18px] font-bold">Practice</h2>
          <ul className="m-0 mt-1 list-none p-0">
            {sessions.map((s) => {
              const answered = new Set([...s.pack.answers.map((a) => a.questionId)]).size;
              const name = s.pack.session.kind === 'topic' ? `Practise: ${s.pack.topic.name}` : s.pack.topic.name;
              return (
                <li key={s.pack.session.id} className="border-t border-line first:border-t-0">
                  <button type="button" onClick={() => setOpen(s)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2.5 text-left">
                    <span><span className="block font-semibold">{name}</span><span className="block text-[14px] text-slate">{answered} of {s.pack.session.total} answered</span></span>
                    <Icon name="arrow" size={18} className="flex-none text-violet" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {saved.lessons.length > 0 && (
        <section aria-labelledby="saved-lessons" className="card p-4">
          <h2 id="saved-lessons" className="m-0 text-[18px] font-bold">Lessons</h2>
          <ul className="m-0 mt-1 list-none p-0">
            {saved.lessons.map((l) => (
              <li key={l.topicId} className="border-t border-line first:border-t-0">
                {/* A full page load, so the saved copy can answer it. */}
                <a href={`/learn/${l.topicId}`} className="flex min-h-14 items-center justify-between gap-3 py-2.5 font-semibold no-underline">{l.name}<Icon name="arrow" size={18} className="flex-none text-violet" /></a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
