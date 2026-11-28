import type { NextRequest } from 'next/server';
import { visitorHeaders } from '@/lib/visitor';

/**
 * The browser calls /v1/... on this site and we pass it to the API, so sign-in cookies stay first-party.
 * Read at run time, so one build works in every environment (API_URL is set per environment).
 */
const FORWARD_REQ = ['cookie', 'content-type', 'idempotency-key', 'user-agent', 'accept', 'authorization'];
const FORWARD_RES = ['content-type', 'x-request-id', 'cache-control', 'retry-after'];

async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const target = `${process.env.API_URL ?? 'http://localhost:4000'}/v1/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`;
  const headers = new Headers();
  for (const h of FORWARD_REQ) { const v = req.headers.get(h); if (v) headers.set(h, v); }
  // Only the headers listed above are passed on, so a browser cannot claim to be someone else: the visitor's address is added here.
  for (const [k, v] of Object.entries(visitorHeaders(req.headers))) headers.set(k, v);
  // The live classroom's channel stays open: it is passed on as it comes, and closed upstream when the phone closes it.
  const listening = !!req.headers.get('accept')?.includes('text/event-stream');
  let res: Response;
  try {
    res = await fetch(target, {
      method: req.method,
      headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : await req.arrayBuffer(),
      redirect: 'manual',
      cache: 'no-store',
      signal: listening ? req.signal : undefined,
    });
  } catch {
    return Response.json({ error: 'internal_error', message: 'NEBRIQO could not be reached. Check your connection and try again.' }, { status: 503 });
  }
  const out = new Headers();
  for (const h of FORWARD_RES) { const v = res.headers.get(h); if (v) out.set(h, v); }
  for (const c of res.headers.getSetCookie()) out.append('set-cookie', c);
  if (res.headers.get('content-type')?.startsWith('text/event-stream')) {
    out.set('x-accel-buffering', 'no');                      // "no-transform" in cache-control keeps it from being compressed and held back
    return new Response(res.body, { status: res.status, headers: out });
  }
  return new Response(res.status === 204 ? null : await res.arrayBuffer(), { status: res.status, headers: out });
}

export const GET = proxy, POST = proxy, PUT = proxy, PATCH = proxy, DELETE = proxy;
export const dynamic = 'force-dynamic';
