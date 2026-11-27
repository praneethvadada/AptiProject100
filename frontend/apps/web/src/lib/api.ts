'use client';
import { newId, type ApiError } from '@nebriqo/shared';

/** An API error with the learner-facing message and the code that picks the screen state. */
export class ApiFailure extends Error {
  constructor(public readonly status: number, public readonly body: ApiError) {
    super(body.message);
  }
  get code() { return this.body.error; }
  field(name: string): string | undefined { return (this.body.details?.fields as Record<string, string> | undefined)?.[name]; }
}

const OFFLINE: ApiError = { error: 'internal_error', message: 'You seem to be offline. Check your connection and try again.' };

let refreshing: Promise<boolean> | null = null;
async function refreshOnce(): Promise<boolean> {
  refreshing ??= fetch('/v1/auth/refresh', { method: 'POST', credentials: 'same-origin' }).then((r) => r.ok).catch(() => false).finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

/**
 * Calls the API through this site (/v1 is proxied). If the 15-minute access token has run out, it refreshes once and retries,
 * so a learner reading a long lesson is never thrown out mid-way.
 */
export async function api<T>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string>; /** Give up after this long and treat it as no connection. */ timeoutMs?: number } = {}): Promise<T> {
  const doFetch = () =>
    fetch(path, {
      method: init.method ?? (init.body ? 'POST' : 'GET'),
      credentials: 'same-origin',
      headers: { ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}), ...init.headers },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.timeoutMs ? AbortSignal.timeout(init.timeoutMs) : undefined,
    });
  let res: Response;
  try { res = await doFetch(); } catch { throw new ApiFailure(0, OFFLINE); }
  if (res.status === 401 && !path.startsWith('/v1/auth/')) {
    if (await refreshOnce()) {
      try { res = await doFetch(); } catch { throw new ApiFailure(0, OFFLINE); }
    }
    if (res.status === 401) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.assign(`/signin?reason=expired&next=${next}`);
      throw new ApiFailure(401, { error: 'session_expired', message: 'Please sign in again.' });
    }
  }
  let data: any = null;
  let text = '';
  // A connection can also drop while the reply is being read.
  try { text = await res.text(); } catch { if (res.ok) throw new ApiFailure(0, OFFLINE); }
  try { data = text ? JSON.parse(text) : null; } catch { if (res.ok) throw new ApiFailure(502, { error: 'internal_error', message: 'Something went wrong. Please try again.' }); }
  if (!res.ok) throw new ApiFailure(res.status, data ?? { error: 'internal_error', message: 'Something went wrong. Please try again.' });
  return data as T;
}

/** Who is signed in, if anyone. Refreshes an expired access token once; never redirects (safe on public pages). */
export async function whoAmI(): Promise<import('@nebriqo/shared').Me | null> {
  const get = () => fetch('/v1/me', { credentials: 'same-origin' }).catch(() => null);
  let r = await get();
  if (r?.status === 401 && (await refreshOnce())) r = await get();
  return r?.ok ? r.json() : null;
}

/** Where a signed-in person belongs: home, or the step of joining they have not finished. */
export function homeFor(me: import('@nebriqo/shared').Me): string {
  return me.consentState === 'pending' ? '/join/guardian' : !me.onboarded && me.consentState !== 'withdrawn' ? '/join/about' : '/home';
}

export const newKey = (): string => newId();
