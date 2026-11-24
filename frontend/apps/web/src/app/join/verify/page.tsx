'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FlowShell } from '@/components/FlowShell';
import { CodeSignIn, type VerifyResult } from '@/components/CodeSignIn';
import { JoinCodeCheck } from '@/components/JoinCodeCheck';
import { Banner, Button } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { readJoin, writeJoin } from '@/lib/join-state';

type Step = 'loading' | 'mobile' | 'code';

/** J2 (with a join code) and J2A (on your own): check the mobile number, then the join code if there is one. */
function Verify() {
  const router = useRouter();
  const path = useSearchParams().get('path') === 'code' ? 'code' : 'own';
  const [step, setStep] = useState<Step>('loading');
  const [masked, setMasked] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Join NEBRIQO';
    writeJoin({ path });
    // Already signed in (for example after Google, or coming back): skip the mobile step.
    fetch('/v1/me').then(async (r) => {
      if (!r.ok) return setStep('mobile');
      const me = await r.json();
      if (me.onboarded) return router.replace(path === 'code' ? '/join-code' : '/home');
      if (!me.mobileMasked) return setStep('mobile');
      setMasked(me.mobileMasked);
      if (path === 'own') router.replace('/join/about');
      else setStep('code');
    }).catch(() => setStep('mobile'));
  }, [path, router]);

  const verified = async (r: VerifyResult) => {
    if (r.onboarded) return router.replace(path === 'code' ? '/join-code' : '/home');
    if (path === 'own') return router.replace('/join/about');
    const me = await fetch('/v1/me').then((x) => x.json()).catch(() => null);
    setMasked(me?.mobileMasked ?? null);
    setStep('code');
  };

  return (
    <FlowShell title="Join NEBRIQO" back="/join">
      {step === 'loading' && <div className="skeleton h-40" role="status" aria-label="Loading" />}
      {step === 'mobile' && (
        <CodeSignIn
          onVerified={verified}
          intro={
            <div className="flex flex-col gap-1">
              <h1 className="m-0 text-[22px] font-bold">Your mobile number</h1>
              <p className="m-0 text-[15px] text-slate">{path === 'code' ? 'We check your number first, then your join code.' : 'You start on the free plan. You can add a join code later from your account.'}</p>
            </div>
          }
        />
      )}
      {step === 'code' && (
        <>
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-[22px] font-bold">Check your code</h1>
            <p className="m-0 flex items-center gap-1.5 text-[15px] font-medium text-ok"><Icon name="check" size={16} strokeWidth={2.4} />Mobile number checked{masked ? `: ${masked}` : ''}</p>
          </div>
          <JoinCodeCheck
            initialCode={readJoin().code ?? ''}
            onConfirmed={(preview, code, registrationNumber) => { writeJoin({ path: 'code', code, registrationNumber, preview }); router.push('/join/about'); }}
            onStartFree={() => { writeJoin({ path: 'own', code: undefined, preview: undefined, registrationNumber: undefined }); router.push('/join/about'); }}
          />

        </>
      )}
    </FlowShell>
  );
}
export default function Page() { return <Suspense><Verify /></Suspense>; }
