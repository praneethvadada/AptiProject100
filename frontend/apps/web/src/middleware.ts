import { NextResponse, type NextRequest } from 'next/server';
import { visitorHeaders } from './lib/visitor';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';
// Pages for people who are not signed in. Someone who is signed in goes straight to their home (never sees these).
const PUBLIC_ONLY = ['/', '/signin', '/join', '/for-everyone', '/institutions', '/help', '/privacy', '/terms'];
const PROTECTED = ['/home', '/learn', '/roadmap', '/practice', '/review', '/baseline', '/drills', '/progress', '/offline', '/tests', '/live', '/access', '/account', '/join-code', '/join/about', '/join/guardian'];

function expiresSoon(jwt: string | undefined): boolean {
  if (!jwt) return true;
  try {
    const payload = JSON.parse(atob(jwt.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp !== 'number' || payload.exp * 1000 < Date.now() + 30_000;
  } catch {
    return true;
  }
}

/**
 * Keeps learners signed in: if the 15-minute access token is missing or about to run out, swap the refresh token
 * for new ones before the page renders. If that fails, send them to sign in and bring them back afterwards.
 */
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const reqHeaders = new Headers(req.headers);
  reqHeaders.set('x-pathname', pathname + search);
  // Signed in (a live access token, or a refresh token that can get one): public pages send them home.
  // If the refresh fails, /home clears the cookies and sends them to sign in, so this cannot loop.
  if (PUBLIC_ONLY.includes(pathname)) {
    const at = req.cookies.get('nbq_at')?.value;
    const rt = req.cookies.get('nbq_rt')?.value;
    if (!expiresSoon(at) || rt) {
      const url = req.nextUrl.clone();
      url.pathname = '/home';
      url.search = '';
      const r = NextResponse.redirect(url);
      r.headers.set('cache-control', 'no-store');
      return r;
    }
  }
  const isProtected = PROTECTED.some((p) => pathname === p || pathname.startsWith(p + '/'));
  if (!isProtected) return NextResponse.next({ request: { headers: reqHeaders } });

  const at = req.cookies.get('nbq_at')?.value;
  const rt = req.cookies.get('nbq_rt')?.value;
  if (!expiresSoon(at)) return NextResponse.next({ request: { headers: reqHeaders } });

  const toSignIn = (expired: boolean) => {
    const url = req.nextUrl.clone();
    url.pathname = pathname.startsWith('/join/') ? '/join' : '/signin';
    url.search = pathname.startsWith('/join/') ? '' : `?${expired ? 'reason=expired&' : ''}next=${encodeURIComponent(pathname + search)}`;
    const r = NextResponse.redirect(url);
    if (expired) { r.cookies.delete('nbq_at'); r.cookies.delete('nbq_rt'); }
    return r;
  };
  if (!rt) return toSignIn(false);

  try {
    const res = await fetch(`${API_URL}/v1/auth/refresh`, { method: 'POST', headers: { cookie: `nbq_rt=${rt}`, ...visitorHeaders(req.headers) } });
    if (!res.ok) return toSignIn(true);
    const setCookies = res.headers.getSetCookie();
    const fresh = Object.fromEntries(setCookies.map((c) => c.split(';')[0]!.split('=')).map(([k, ...v]) => [k, v.join('=')]));
    // Let this request's server components see the new tokens straight away.
    const jar = new Map(req.cookies.getAll().map((c) => [c.name, c.value]));
    for (const [k, v] of Object.entries(fresh)) jar.set(k, v as string);
    reqHeaders.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    const out = NextResponse.next({ request: { headers: reqHeaders } });
    for (const c of setCookies) out.headers.append('set-cookie', c);
    return out;
  } catch {
    // The API could not be reached. Let the page render; it will show a friendly error instead of signing the learner out.
    return NextResponse.next({ request: { headers: reqHeaders } });
  }
}

export const config = { matcher: ['/((?!_next/|v1/|favicon|ccc-logo|icons/|sw.js|manifest.webmanifest|robots.txt|sitemap.xml|.*\\.(?:png|svg|ico|webmanifest)$).*)'] };
