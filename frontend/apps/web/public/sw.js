/* NEBRIQO service worker: keeps the app shell and saved lessons available on a weak or no connection (system design 24). */
const SHELL = 'nebriqo-shell-v2';
const LESSONS = 'nebriqo-lessons';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('nebriqo-shell-') && k !== SHELL) await caches.delete(k);
  await self.clients.claim();
})()));

const isStatic = (p) => p.startsWith('/_next/static/') || p.startsWith('/ccc-logo');
const isLesson = (p) => p.startsWith('/learn/') || /^\/v1\/content\/topics\/[^/]+\/lesson$/.test(p);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Built files never change once published: serve from cache first.
  if (isStatic(url.pathname)) {
    event.respondWith(caches.open(SHELL).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  // Saved lessons: always try the network first (fresh content), fall back to the saved copy.
  if (isLesson(url.pathname) && !url.searchParams.has('_rsc')) {
    event.respondWith(fetch(req).then(async (r) => {
      const c = await caches.open(LESSONS);
      const key = url.origin + url.pathname;
      if (r.ok && (await c.match(key, { ignoreVary: true }))) c.put(key, r.clone()); // keep saved copies up to date
      return r;
    }).catch(async () => {
      const hit = await (await caches.open(LESSONS)).match(url.origin + url.pathname, { ignoreVary: true, ignoreSearch: true });
      return hit || Response.error();
    }));
  }
});
