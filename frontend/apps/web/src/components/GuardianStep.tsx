'use client';
import { useCallback, useEffect, useState } from 'react';
import { formatDateIST, formatTimeIST, type GuardianRequest } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { clearPhone } from '@/lib/outbox';
import { FlowShell } from './FlowShell';
import { Icon } from './Icon';
import { Banner, Button, ButtonLink, Card, Field, WhatHappens } from './ui';

const ASK_MS = 10_000;
const sentWhen = (iso: string) => `${formatDateIST(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} at ${formatTimeIST(iso)}`;

/** The learner's side of asking a guardian: send the request, wait, and carry on once they have agreed. */
export function GuardianStep({ initial, firstName }: { initial: GuardianRequest; firstName: string | null }) {
  const [request, setRequest] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [number, setNumber] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [failure, setFailure] = useState<string | null>(null);
  const [sentAgain, setSentAgain] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try { setRequest(await api<GuardianRequest>('/v1/guardian/request')); } catch { /* offline: the next try will do */ }
  }, []);
  // While waiting, the answer shows by itself.
  useEffect(() => {
    if (request.state !== 'pending') return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, ASK_MS);
    const back = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, [request.state, refresh]);

  async function send(to?: string) {
    setBusy(true); setFailure(null); setFieldError(undefined); setSentAgain(false);
    try {
      setRequest(await api<GuardianRequest>('/v1/guardian/request', { body: to === undefined ? {} : { guardianMobile: to } }));
      setEditing(false); setSentAgain(to === undefined);
    } catch (e) {
      const field = e instanceof ApiFailure ? e.field('guardianMobile') : undefined;
      if (field) setFieldError(field); else setFailure(e instanceof ApiFailure ? e.message : 'The request was not sent. Please try again.');
    } finally { setBusy(false); }
  }
  async function signOut() {
    try { await api('/v1/auth/signout', { method: 'POST' }); } catch { setFailure('You are still signed in: NEBRIQO could not be reached.'); return; }
    await clearPhone().catch(() => undefined);
    window.location.assign('/');
  }

  const asking = editing || request.state === 'none' || request.state === 'withdrawn';
  const out = <Button variant="ghost" full onClick={() => void signOut()}>Sign out</Button>;

  if (asking) {
    return (
      <FlowShell title="Guardian">
        <form className="flex flex-1 flex-col gap-5" noValidate onSubmit={(e) => { e.preventDefault(); void send(number); }}>
          <div className="flex flex-col gap-2">
            <h1 className="m-0 text-[22px] font-bold">Ask a parent or guardian</h1>
            <p className="m-0 text-[15px] text-slate">{firstName ? `${firstName}, the` : 'The'} law asks us to get a parent’s or guardian’s agreement before we keep the learning of anyone under 18.</p>
          </div>
          {request.state === 'withdrawn' && <Banner kind="warn" title="Your guardian withdrew their agreement">You can ask them again.</Banner>}
          <Field id="guardianMobile" label="Parent or guardian’s mobile number" type="tel" inputMode="tel" autoComplete="off" placeholder="99490 22110" value={number} onChange={(e) => { setNumber(e.target.value); setFieldError(undefined); }} error={fieldError} autoFocus />
          <WhatHappens items={[
            'They get an SMS with a link and a short note on what we keep and why.',
            'They agree with a code sent to their own phone. It takes about a minute.',
            'Until then we keep only your sign-in details, name, date of birth and what you entered to join.',
            `The request stays open for ${request.days} days.`,
          ]} />
          {failure && <Banner kind="err" title="Not sent">{failure}</Banner>}
          <div className="mt-auto flex flex-col gap-2">
            <Button type="submit" full loading={busy} disabled={!number.trim()}>Send request</Button>
            {editing ? <Button variant="ghost" full onClick={() => { setEditing(false); setFailure(null); setFieldError(undefined); }}>Keep the number I sent it to</Button> : out}
          </div>
        </form>
      </FlowShell>
    );
  }

  const agreed = request.state === 'granted';
  return (
    <FlowShell title="NEBRIQO">
      <h1 className="m-0 text-[22px] font-bold">{agreed ? 'Your guardian has agreed' : 'Waiting for your guardian'}</h1>
      {agreed ? (
        <Banner kind="ok" title={request.onboarded ? 'You are all set' : 'One more step'}
          action={request.onboarded ? <ButtonLink href="/home?welcome=joined" fullPage>Go to my home</ButtonLink> : <ButtonLink href="/join/about" fullPage>Finish joining</ButtonLink>}>
          {request.onboarded ? 'Your baseline test is ready when you are.' : 'Your join code could not be used any more, or none was entered. Finish joining with a current code.'}
        </Banner>
      ) : request.state === 'expired' ? (
        <Banner kind="warn" title="The request has expired">There was no reply within {request.days} days. You can send it again or use a different number.</Banner>
      ) : request.state === 'declined' ? (
        <Banner kind="warn" title="Your parent or guardian did not agree">Nothing about your learning has been kept. Talk it over with them; you can send a new request.</Banner>
      ) : (
        <Card className="flex gap-3">
          <span className="mt-0.5 flex-none text-violet"><Icon name="clock" size={24} /></span>
          <div>
            <p className="m-0 text-[17px] font-bold">Request sent to {request.guardianMobileMasked}</p>
            {request.requestedAt && <p className="m-0 text-[15px] text-slate">{sentWhen(request.requestedAt)}, by SMS</p>}
          </div>
        </Card>
      )}
      {!agreed && (
        <>
          <WhatHappens title="What happens next" items={[
            'When they agree, your place is set up and you can start straight away.',
            'This screen updates by itself. You can also close it and sign in again later.',
          ]} />
          {sentAgain && <Banner kind="ok" title="Sent again">The earlier link no longer works.</Banner>}
          {failure && <Banner kind="err" title="Not sent">{failure}</Banner>}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={busy} onClick={() => void send()}>Send again</Button>
            <Button variant="ghost" onClick={() => { setEditing(true); setNumber(''); setFailure(null); setSentAgain(false); }}>Change number</Button>
          </div>
          <div className="mt-auto">{out}</div>
        </>
      )}
    </FlowShell>
  );
}
