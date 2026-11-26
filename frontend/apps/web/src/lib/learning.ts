import type { TopicCard } from '@nebriqo/shared';

/** The lesson to suggest next: one already started comes first, then the first unread lesson in plan order. */
export function nextLesson(topics: TopicCard[], canStartNew = true): { topic: TopicCard; resume: boolean; first: boolean } | null {
  const ready = topics.filter((t) => t.lessonStatus === 'published');
  const first = !ready.some((t) => t.chunksRead > 0);
  const started = ready.find((t) => t.chunksRead > 0 && t.chunksRead < t.chunksTotal);
  if (started) return { topic: started, resume: true, first: false };
  const fresh = ready.find((t) => t.chunksRead === 0 && (canStartNew || t.startedByMe));
  return fresh ? { topic: fresh, resume: false, first } : null;
}

export function greeting(now = new Date()): string {
  const h = Number(new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }).format(now));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** About 4 minutes a part, from the wireframe estimates. */
export const minutesFor = (parts: number) => Math.max(5, Math.round(parts * 4 / 5) * 5);

/** Today's date in India, as YYYY-MM-DD, for comparing with due dates. */
export const todayIST = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
