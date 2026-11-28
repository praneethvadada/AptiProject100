'use client';
import { useEffect, useState } from 'react';
import { dayPack, listText, type DailyPlan, type PracticeSession, type SessionPack } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { savePage, saveLessonOffline } from '@/lib/offline';
import { savedSessions, saveSession } from '@/lib/outbox';
import { useStudent, useWaiting } from './Offline';
import { Banner, Button, Card } from './ui';

const istDay = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** Today's practice and lesson, downloaded in advance for use with no connection (R-16; spec 21 "Low bandwidth"). */
export function SaveDay({ day }: { day: DailyPlan }) {
  const userId = useStudent();
  const { ready, online, ops } = useWaiting();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const pack = dayPack(day);

  // What was saved earlier today and is still unfinished.
  useEffect(() => {
    setSaved(savedSessions(userId).filter((s) => !s.pack.session.completed && istDay(s.savedAt) === day.date).map((s) => (s.pack.session.kind === 'topic' ? `Practise: ${s.pack.topic.name}` : s.pack.topic.name)));
  }, [userId, day.date, ops]);

  if (!pack.sessions.length && !pack.lesson) return null;

  async function save() {
    setBusy(true); setFailed([]);
    const got: string[] = [], missed: string[] = [];
    try { await savePage('/offline'); } catch { setFailed(['The saved-practice page could not be stored on this phone.']); setBusy(false); return; }
    for (const item of pack.sessions) {
      const request = JSON.stringify(item.request);
      // Saved already today: keep that one, with whatever has been answered in it.
      if (savedSessions(userId).some((s) => s.request === request && !s.pack.session.completed && istDay(s.savedAt) === day.date)) { got.push(item.name); continue; }
      try {
        const s = await api<PracticeSession>('/v1/practice/sessions', { body: item.request });
        if (!saveSession(userId, await api<SessionPack>(`/v1/practice/sessions/${s.session.id}/pack`), request)) throw new Error('no room');
        got.push(item.name);
      } catch (e) { missed.push(`${item.name}: ${e instanceof ApiFailure ? e.message : 'this phone could not keep it.'}`); }
    }
    if (pack.lesson) {
      try { if (!(await saveLessonOffline(userId, pack.lesson.id, pack.lesson.name))) throw new Error('not supported'); got.push(`Lesson: ${pack.lesson.name}`); }
      catch { missed.push(`Lesson: ${pack.lesson.name} could not be saved.`); }
    }
    setSaved(got); setFailed(missed); setBusy(false);
  }

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="m-0 text-[17px] font-bold">Weak connection later?</h2>
        <p className="m-0 text-[14px] text-slate">Save today’s practice and lesson on this phone. They open without a connection.</p>
      </div>
      {saved.length > 0 && <Banner kind="ok" title="Saved on this phone" action={<a href="/offline" className="inline-flex min-h-11 items-center font-semibold text-violet">Open saved practice</a>}>{listText(saved, 8)}.</Banner>}
      {failed.length > 0 && <Banner kind="warn" title="Not everything was saved">{failed.map((f) => <p key={f} className="m-0">{f}</p>)}</Banner>}
      <Button full variant="secondary" icon="phone" loading={busy} disabled={!ready || !online} onClick={() => void save()}>{saved.length ? 'Save again' : 'Save today for offline'}</Button>
    </Card>
  );
}
