'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FlowShell } from '@/components/FlowShell';
import { CodeSignIn, type VerifyResult } from '@/components/CodeSignIn';
import { GoogleButton } from '@/components/GoogleButton';
import { Banner } from '@/components/ui';
import { homeFor, whoAmI } from '@/lib/api';

function safeNext(n: string | null): string {
  return n && n.startsWith('/') && !n.startsWith('//') ? n : '/home';
}

function SignIn() {
  const router = useRouter();
  const sp = useSearchParams();
  const expired = sp.get('reason') === 'expired';
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    document.title = 'Sign in · NEBRIQO';
    fetch('/v1/auth/config').then((r) => r.json()).then((c) => setGoogle(!!c.google)).catch(() => undefined);
    // Already signed in: no need to sign in again.
    void whoAmI().then((me) => { if (me) router.replace(me.onboarded ? safeNext(sp.get('next')) : homeFor(me)); });
  }, [router, sp]);
  const done = (r: VerifyResult) => router.replace(r.next === 'about' ? '/join/about' : safeNext(sp.get('next')));

  return (
    <FlowShell title="Sign in">
      {expired && (
        <Banner kind="info" title="Please sign in again">You were signed out after a long break. Everything you did is saved, and you will return to where you were.</Banner>
      )}
      <CodeSignIn
        onVerified={done}
        onAlternative={google ? () => document.getElementById('google-btn')?.focus() : undefined}
        intro={
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-[22px] font-bold">Sign in or create your account</h1>
            <p className="m-0 text-[15px] text-slate">One account for everything you do on NEBRIQO.</p>
          </div>
        }
      />
      {google && (
        <>
          <div className="flex items-center gap-3 text-sm text-slate"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
          <GoogleButton onSignedIn={done} />
        </>
      )}
      <p className="m-0 text-center text-sm text-slate">New to NEBRIQO? <a href="/join" className="font-semibold text-violet">Start free</a></p>
      <p className="m-0 text-center text-sm text-slate">Staff or admin? <a href="/staff" className="inline-flex min-h-11 items-center font-semibold text-violet">Sign in here</a></p>
    </FlowShell>
  );
}

export default function Page() {
  return <Suspense><SignIn /></Suspense>;
}
