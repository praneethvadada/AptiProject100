/* NEBRIQO service worker: keeps the app shell, saved lessons and saved practice usable on a weak or no connection (R-16). */
const SHELL = 'nebriqo-shell-v3';
const LESSONS = 'nebriqo-lessons';
const PAGES = 'nebriqo-pages'; // Home and the saved-practice page; cleared on sign-out

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('nebriqo-shell-') && k !== SHELL) await caches.delete(k);
  await self.clients.claim();
})()));

const isStatic = (p) => p.startsWith('/_next/static/') || p.startsWith('/ccc-logo');
const isLesson = (p) => p.startsWith('/learn/') || /^\/v1\/content\/topics\/[^/]+\/lesson$/.test(p);
// Home, the saved-practice page, and a test that is running (so a refresh with no connection still opens it).
const isKeptPage = (p) => p === '/home' || p === '/offline' || p === '/baseline/test' || /^\/tests\/[^/]+\/take$/.test(p);
const saved = async (cache, url) => (await caches.open(cache)).match(url.origin + url.pathname, { ignoreVary: true, ignoreSearch: true });

// A page that cannot be fetched: its saved copy, else the saved-practice page.
async function offlinePage(url) {
  const hit = isLesson(url.pathname) ? await saved(LESSONS, url) : isKeptPage(url.pathname) ? await saved(PAGES, url) : null;
  if (hit) return hit;
  if (url.pathname !== '/offline' && (await saved(PAGES, new URL('/offline', url.origin)))) {
    return Response.redirect(`/offline?from=${encodeURIComponent(url.pathname)}`, 302);
  }
  return Response.error();
}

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
  if (url.searchParams.has('_rsc')) return; // Next.js falls back to a full page load, which is handled below
  const page = req.mode === 'navigate';
  if (!page && !isLesson(url.pathname)) return;

  // Always try the network first (fresh content), fall back to the saved copy.
  event.respondWith(fetch(req).then(async (r) => {
    const cache = isLesson(url.pathname) ? LESSONS : isKeptPage(url.pathname) ? PAGES : null;
    // Saved copies are kept up to date. The light version of a lesson has no pictures, so it never replaces a saved one.
    if (cache && r.ok && !r.redirected && !url.searchParams.has('light')) {
      const c = await caches.open(cache);
      const key = url.origin + url.pathname;
      if (cache === PAGES || (await c.match(key, { ignoreVary: true }))) c.put(key, r.clone());
    }
    return r;
  }).catch(async () => (page ? offlinePage(url) : (await saved(LESSONS, url)) || Response.error())));
});
