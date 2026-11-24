'use client';
import { useEffect, useRef, useState } from 'react';
import { api, ApiFailure } from '@/lib/api';
import type { VerifyResult } from './CodeSignIn';
import { Banner } from './ui';

declare global {
  interface Window { google?: { accounts: { id: { initialize: (o: object) => void; renderButton: (el: HTMLElement, o: object) => void } } } }
}

/** Google Identity Services button. Shown only when the API reports Google sign-in is set up. */
export function GoogleButton({ onSignedIn }: { onSignedIn: (r: VerifyResult) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) return;
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => {
      window.google?.accounts.id.initialize({
        client_id: clientId,
        callback: async (resp: { credential: string }) => {
          try { onSignedIn(await api<VerifyResult>('/v1/auth/google', { body: { idToken: resp.credential } })); }
          catch (e) { setError(e instanceof ApiFailure ? e.message : 'Google sign-in did not work. Try your mobile number.'); }
        },
      });
      if (ref.current) window.google?.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', width: 340, text: 'continue_with' });
    };
    document.head.appendChild(s);
  }, [onSignedIn]);
  return (
    <div className="flex flex-col items-center gap-3">
      <div id="google-btn" ref={ref} tabIndex={-1} />
      {error && <Banner kind="err" title="Google sign-in did not work">{error}</Banner>}
    </div>
  );
}
