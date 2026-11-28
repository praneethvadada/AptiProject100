'use client';
/** Keeping pages and lessons on the phone so they open with no connection (R-16; system design 24). */
import { rememberLesson } from './outbox';

const SHELL = 'nebriqo-shell-v3', LESSONS = 'nebriqo-lessons', PAGES = 'nebriqo-pages';
const BUILT = /static\/(?:chunks|css|media)\/[^"'\\\s<>]+?\.(?:js|css|woff2)/g;

const supported = () => typeof window !== 'undefined' && 'caches' in window;

async function keepFiles(paths: Iterable<string>) {
  const shell = await caches.open(SHELL);
  await Promise.all([...new Set(paths)].map(async (f) => { if (!(await shell.match(f))) await shell.add(f).catch(() => undefined); }));
}

/** Saves one page and every built file it names. Throws if the page cannot be fetched (or leads somewhere else). */
export async function savePage(path: string, cacheName: string = PAGES): Promise<void> {
  if (!supported()) throw new Error('not supported');
  const res = await fetch(path, { credentials: 'same-origin', headers: { accept: 'text/html' } });
  if (!res.ok || res.redirected) throw new Error(`could not save ${path}`);
  const html = await res.clone().text();
  await (await caches.open(cacheName)).put(path, res);
  await keepFiles((html.match(BUILT) ?? []).map((f) => `/_next/${f}`));
}

/** Saves the lesson page, its content (pictures included) and the files the page uses, so it opens again with no connection. */
export async function saveLessonOffline(userId: string, topicId: string, name: string): Promise<boolean> {
  if (!supported()) return false;
  await savePage(`/learn/${topicId}`, LESSONS);
  await (await caches.open(LESSONS)).add(`/v1/content/topics/${topicId}/lesson`);
  const files = new Set<string>();
  for (const e of performance.getEntriesByType('resource')) {
    const u = new URL(e.name);
    if (u.origin === location.origin && u.pathname.startsWith('/_next/static/')) files.add(u.pathname + u.search);
  }
  files.add('/ccc-logo.png');
  await keepFiles(files);
  rememberLesson(userId, topicId, name);
  return true;
}
export async function isSavedOffline(topicId: string): Promise<boolean> {
  if (!supported()) return false;
  return !!(await (await caches.open(LESSONS)).match(`/v1/content/topics/${topicId}/lesson`, { ignoreVary: true }));
}
