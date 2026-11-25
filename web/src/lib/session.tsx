import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, authed, post, tokenStore } from './api';

export type Membership = { label: string; programme: string | null; validUntil: string | null };
export type User = {
  id: string; role: string; fullName: string; email: string | null; mobile: string | null;
  consentStatus: 'not_required' | 'pending' | 'granted' | 'declined';
  learner?: { dob: string; segment: string; goal: string; examDate: string | null; hoursPerWeek: number };
  memberships?: Membership[];
  phone?: string | null;
  mustChangePassword?: boolean;
  hasPassword?: boolean;
  student?: { rollNumber: string; collegeId: string; collegeName: string; branchId: string; branchName: string };
};

export type JoinCodeInfo = {
  code: string; label: string; programme: string | null; validUntil: string | null; requiresRegistration: boolean;
  goalPreset: { segment: string; goal: string } | null;
};

/** What the sign-up wizard knows so far. Kept in sessionStorage so a refresh does not lose it. */
export type JoinDraft = {
  way?: 'own' | 'code';
  signupToken?: string;
  mobile?: string;           // as typed, for display
  maskedTarget?: string;
  joinCode?: JoinCodeInfo;
  registrationNumber?: string;
  profile?: { fullName: string; dob: string; segment: string; goal: string; examDate: string; hoursPerWeek: number };
  guardianMobile?: string;
  devLink?: string;          // dev only: the SMS link to the guardian page
};
const DRAFT_KEY = 'nebriqo.join';
const loadDraft = (): JoinDraft => { try { return JSON.parse(sessionStorage.getItem(DRAFT_KEY) || '{}'); } catch { return {}; } };

type Ctx = {
  user: User | null;
  loading: boolean;
  draft: JoinDraft;
  setDraft: (patch: Partial<JoinDraft> | null) => void;
  signedIn: (r: { user: User; accessToken: string; refreshToken: string }) => void;
  signOut: () => Promise<void>;
  reload: () => Promise<void>;
};
const SessionCtx = createContext<Ctx>(null as unknown as Ctx);
export const useSession = () => useContext(SessionCtx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!tokenStore.get());
  const [draft, setDraftState] = useState<JoinDraft>(loadDraft);

  const setDraft = useCallback((patch: Partial<JoinDraft> | null) => {
    setDraftState((d) => {
      const next = patch === null ? {} : { ...d, ...patch };
      try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const reload = useCallback(async () => {
    if (!tokenStore.get()) { setUser(null); setLoading(false); return; }
    try {
      const r = await authed('GET', '/me');
      setUser(r.user);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) { tokenStore.set(null); setUser(null); }
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const signedIn = useCallback((r: { user: User; accessToken: string; refreshToken: string }) => {
    tokenStore.set({ accessToken: r.accessToken, refreshToken: r.refreshToken });
    setUser(r.user);
    setDraft(null);
  }, [setDraft]);

  const signOut = useCallback(async () => {
    const t = tokenStore.get();
    tokenStore.set(null);
    setUser(null);
    if (t) await post('/logout', { refreshToken: t.refreshToken }).catch(() => {});
  }, []);

  const value = useMemo(() => ({ user, loading, draft, setDraft, signedIn, signOut, reload }), [user, loading, draft, setDraft, signedIn, signOut, reload]);
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}
