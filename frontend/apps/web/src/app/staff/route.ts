import type { NextRequest } from 'next/server';

/**
 * Staff and administrators sign in with email and password in the staff console, a separate app. This sends them there.
 * STAFF_SIGNIN_URL names the page; without it the console is expected on this same computer, on its own port (so the
 * link also works from another device on the network). Read at run time, so one build works everywhere.
 */
export function GET(req: NextRequest) {
  let url = process.env.STAFF_SIGNIN_URL;
  if (!url) {
    let host = 'localhost';
    try { host = new URL(`http://${req.headers.get('host')}`).hostname; } catch { /* keep localhost */ }
    url = `http://${host}:${process.env.STAFF_PORT || 13001}/staff-login`;
  }
  return new Response(null, { status: 307, headers: { location: url, 'cache-control': 'no-store' } });
}

export const dynamic = 'force-dynamic';
