'use client';
/** Lesson progress made offline waits here and is sent when the connection returns (system design 24). */
const QUEUE = 'nbq.progress-queue';
type Item = { topicId: string; chunkOrder: number; completed?: boolean };

export function queueProgress(item: Item) {
  try {
    const q: Item[] = JSON.parse(localStorage.getItem(QUEUE) ?? '[]');
    const rest = q.filter((x) => x.topicId !== item.topicId);
    const prev = q.find((x) => x.topicId === item.topicId);
    rest.push({ topicId: item.topicId, chunkOrder: Math.max(prev?.chunkOrder ?? 0, item.chunkOrder), completed: prev?.completed || item.completed });
    localStorage.setItem(QUEUE, JSON.stringify(rest));
  } catch { /* storage full or blocked: progress will be sent next time the page loads online */ }
}

export async function flushProgress(send: (i: Item) => Promise<unknown>) {
  let q: Item[] = [];
  try { q = JSON.parse(localStorage.getItem(QUEUE) ?? '[]'); } catch { return; }
  const left: Item[] = [];
  for (const i of q) { try { await send(i); } catch { left.push(i); } }
  try { localStorage.setItem(QUEUE, JSON.stringify(left)); } catch { /* ignore */ }
}

/**
 * Saves the lesson page, its content and every built file the page is using, so it opens again with no connection.
 */
export async function saveLessonOffline(topicId: string): Promise<boolean> {
  if (!('caches' in window)) return false;
  const lessons = await caches.open('nebriqo-lessons');
  await lessons.addAll([`/learn/${topicId}`, `/v1/content/topics/${topicId}/lesson`]);
  const shell = await caches.open('nebriqo-shell-v2');
  const files = new Set<string>();
  for (const e of performance.getEntriesByType('resource')) {
    const u = new URL(e.name);
    if (u.origin === location.origin && (u.pathname.startsWith('/_next/static/') || u.pathname.startsWith('/ccc-logo'))) files.add(u.pathname + u.search);
  }
  document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((el) => { const u = new URL(el.src); if (u.origin === location.origin) files.add(u.pathname); });
  document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet][href], link[rel=preload][href]').forEach((el) => { const u = new URL(el.href); if (u.origin === location.origin && u.pathname.startsWith('/_next/')) files.add(u.pathname); });
  await Promise.all([...files].map(async (f) => { if (!(await shell.match(f))) await shell.add(f).catch(() => undefined); }));
  return true;
}
export async function isSavedOffline(topicId: string): Promise<boolean> {
  if (!('caches' in window)) return false;
  return !!(await (await caches.open('nebriqo-lessons')).match(`/v1/content/topics/${topicId}/lesson`, { ignoreVary: true }));
}
