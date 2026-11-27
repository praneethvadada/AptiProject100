'use client';
/** The student's side of weak connections (R-16; wireframes L1-S4, S2): sends waiting work and says what is going on. */
import { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { sentText, waitingText, type OutboxOp } from '@nebriqo/shared';
import { savePage } from '@/lib/offline';
import { CHANGED, claimPhone, flush, savedLessons, savedSessions, waiting, type SentDetail } from '@/lib/outbox';
import { Banner } from './ui';
import { Icon } from './Icon';

const RETRY_MS = 15_000;
const PAGES_KEPT = 'nbq.pages-kept';
const Student = createContext('');
/** The signed-in student's id, which every saved or waiting item is filed under. */
export const useStudent = () => useContext(Student);

export function OfflineProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  useEffect(() => {
    let stopped = false;
    const run = () => { if (!stopped && waiting(userId).length) void flush(userId); };
    void claimPhone(userId).catch(() => undefined).then(() => {
      run();
      // The saved-practice page must already be on the phone when the connection goes.
      if (process.env.NODE_ENV !== 'production' || !navigator.onLine) return;
      try { if (sessionStorage.getItem(PAGES_KEPT) === userId) return; } catch { return; }
      Promise.all([savePage('/offline'), savePage('/home')]).then(() => sessionStorage.setItem(PAGES_KEPT, userId)).catch(() => undefined);
    });
    const seen = () => { if (document.visibilityState === 'visible') run(); };
    const timer = setInterval(run, RETRY_MS);
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', seen);
    return () => { stopped = true; clearInterval(timer); window.removeEventListener('online', run); document.removeEventListener('visibilitychange', seen); };
  }, [userId]);
  return <Student.Provider value={userId}>{children}</Student.Provider>;
}

/** What is waiting on this phone, and whether there is a connection. Updates as either changes. */
export function useWaiting() {
  const userId = useStudent();
  const [state, setState] = useState<{ ops: OutboxOp[]; online: boolean; savedWork: boolean; ready: boolean }>({ ops: [], online: true, savedWork: false, ready: false });
  useEffect(() => {
    const update = () => setState({ ops: waiting(userId), online: navigator.onLine, savedWork: savedSessions(userId).length + savedLessons(userId).length > 0, ready: true });
    update();
    for (const e of [CHANGED, 'online', 'offline', 'storage']) window.addEventListener(e, update);
    return () => { for (const e of [CHANGED, 'online', 'offline', 'storage']) window.removeEventListener(e, update); };
  }, [userId]);
  return state;
}

/** The notice above a page: offline, waiting to send, and "Back online" once it has gone. */
export function SyncStatus() {
  const path = usePathname();
  const { ops, online, savedWork } = useWaiting();
  const [toast, setToast] = useState<string | null>(null);
  const [refused, setRefused] = useState(0);
  useEffect(() => {
    let hide: ReturnType<typeof setTimeout>;
    const done = (e: Event) => {
      const d = (e as CustomEvent<SentDetail | undefined>).detail;
      if (!d) return;
      if (d.refused.length) setRefused((n) => n + d.refused.filter((o) => o.type === 'answer' || o.type === 'drill').length);
      if (!d.sent.some((o) => o.type !== 'progress')) return;
      setToast(sentText(d.sent)); clearTimeout(hide); hide = setTimeout(() => setToast(null), 6000);
    };
    window.addEventListener(CHANGED, done);
    return () => { window.removeEventListener(CHANGED, done); clearTimeout(hide); };
  }, []);

  // A practice question says for itself that its answer is saved.
  const quiet = path.startsWith('/practice/session/');
  const text = waitingText(ops);
  const showSaved = !online && savedWork && path !== '/offline';
  return (
    <>
      {!quiet && (!online || text) && (
        <Banner kind="off" className="mb-4" title={online ? 'Waiting to send' : 'You are offline'}
          action={showSaved ? <a href="/offline" className="inline-flex min-h-11 items-center font-semibold text-violet">Open saved practice and lessons</a> : undefined}>
          {text ? `${text} Keep going; we will send ${online ? 'it as soon as we can' : 'it when you are back online'}.` : 'You can still open what is saved on this phone.'}
        </Banner>
      )}
      {refused > 0 && <Banner kind="warn" className="mb-4" title="Some answers were not accepted">{refused === 1 ? '1 answer' : `${refused} answers`} could not be added, because the practice had already finished or is no longer open.</Banner>}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 md:bottom-6">
        {toast && <p className="m-0 flex w-full max-w-md items-center gap-2.5 rounded-[12px] bg-cosmos px-4 py-3 text-[15px] text-white shadow-lg"><Icon name="check" size={18} className="flex-none text-mint" />{toast}</p>}
      </div>
    </>
  );
}
