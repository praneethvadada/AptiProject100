// Every call goes to the API gateway (same origin: Vite proxy in dev, nginx in Docker).
const BASE = '/api/auth';

export type FieldError = { field: string; code: string; message: string };

export class ApiError extends Error {
  status: number;
  code: string;
  errors: FieldError[];
  attemptsLeft?: number;
  retryAfterSec?: number;
  constructor(status: number, body: any) {
    super(body?.error || 'Something went wrong');
    this.status = status;
    this.code = body?.code || 'ERROR';
    this.errors = body?.errors || [];
    this.attemptsLeft = body?.attemptsLeft;
    this.retryAfterSec = body?.retryAfterSec;
  }
  /** Message for one form field, if the server reported one. */
  field(name: string) {
    return this.errors.find((e) => e.field === name)?.message;
  }
}

export type Tokens = { accessToken: string; refreshToken: string };
const KEY = 'nebriqo.tokens';
export const tokenStore = {
  get(): Tokens | null {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
  },
  set(t: Tokens | null) {
    try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  },
};

async function raw(method: string, path: string, body?: unknown, token?: string, base = BASE) {
  let res: Response;
  try {
    res = await fetch(base + path, {
      method,
      // FormData (file uploads) sets its own multipart header
      headers: { ...(body !== undefined && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, { code: 'OFFLINE', error: 'No connection. Check your internet and try again.' });
  }
  if (res.status === 204) return undefined;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json);
  return json;
}

let refreshing: Promise<Tokens | null> | null = null;
async function refresh(): Promise<Tokens | null> {
  const t = tokenStore.get();
  if (!t) return null;
  refreshing ??= raw('POST', '/refresh', { refreshToken: t.refreshToken })
    .then((r) => { const n = { accessToken: r.accessToken, refreshToken: r.refreshToken }; tokenStore.set(n); return n; })
    .catch(() => { tokenStore.set(null); return null; })
    .finally(() => { refreshing = null; });
  return refreshing;
}

/** Public call (no token). */
export const post = (path: string, body?: unknown) => raw('POST', path, body ?? {});
export const get = (path: string) => raw('GET', path);

/** Authenticated call; retries once with a refreshed token on 401. */
export async function authed(method: string, path: string, body?: unknown, base = BASE) {
  const t = tokenStore.get();
  try {
    return await raw(method, path, body, t?.accessToken, base);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && t) {
      const n = await refresh();
      if (n) return raw(method, path, body, n.accessToken, base);
    }
    throw e;
  }
}

/** Downloads a file that needs a sign-in (for example an Excel template). */
export async function authedBlob(url: string): Promise<Blob> {
  const get = () => fetch(url, { headers: { Authorization: `Bearer ${tokenStore.get()?.accessToken ?? ''}` } }).catch(() => { throw new ApiError(0, { code: 'OFFLINE', error: 'No connection. Check your internet and try again.' }); });
  let res = await get();
  if (res.status === 401 && (await refresh())) res = await get();
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  return res.blob();
}

/** Authenticated client for another service behind the gateway, e.g. svc('content').get('/topics'). */
export const svc = (name: 'content' | 'quizpractice' | 'analyticsprogress' | 'author-editing' | 'assessment' | 'live-classroom') => {
  const base = `/api/${name}`;
  return {
    get: (path: string) => authed('GET', path, undefined, base),
    post: (path: string, body?: unknown) => authed('POST', path, body ?? {}, base),
    patch: (path: string, body: unknown) => authed('PATCH', path, body, base),
    put: (path: string, body: unknown) => authed('PUT', path, body, base),
    del: (path: string, body?: unknown) => authed('DELETE', path, body, base),
  };
};
