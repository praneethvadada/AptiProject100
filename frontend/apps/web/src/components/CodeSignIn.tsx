'use client';
import { useState } from 'react';
import type { OtpResponse } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { OtpInput } from './OtpInput';
import { mmss, useCountdown } from './useCountdown';
import { Banner, Button, Field } from './ui';

export type Channel = 'sms' | 'whatsapp' | 'email';
export interface VerifyResult { isNew: boolean; onboarded: boolean; next: 'home' | 'about' }

/**
 * The whole one-time password conversation: number (or email), code, and every way it can go wrong.
 * Used by sign-in (W5) and by joining (J2, J2A), so both behave exactly the same.
 */
export function CodeSignIn({ onVerified, initialChannel = 'sms', intro, sendLabel = 'Send code', onAlternative }: {
  onVerified: (r: VerifyResult) => void;
  initialChannel?: Channel;
  intro?: React.ReactNode;
  sendLabel?: string;
  onAlternative?: (alt: 'google') => void;
}) {
  const [channel, setChannel] = useState<Channel>(initialChannel);
  const [destination, setDestination] = useState('');
  const [sent, setSent] = useState<OtpResponse | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<ApiFailure | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  const left = useCountdown(sent?.resendAfterSeconds ?? 0, sent?.challengeId);

  const isEmail = channel === 'email';
  const locked = error?.code === 'otp_locked' || error?.code === 'otp_limit_reached';
  const deactivated = error?.code === 'account_deactivated';

  async function send(ch: Channel = channel) {
    setBusy(true); setError(null); setFieldError(undefined); setHelp(false);
    try {
      const r = await api<OtpResponse>('/v1/auth/otp', { body: { channel: ch, destination } });
      setChannel(ch); setSent(r); setCode('');
    } catch (e) {
      if (e instanceof ApiFailure && e.code === 'validation_failed') setFieldError(e.field('destination') ?? e.message);
      else if (e instanceof ApiFailure) setError(e);
    } finally { setBusy(false); }
  }

  async function verify(c = code) {
    if (!sent || c.length !== 6 || busy) return;
    setBusy(true); setError(null);
    try {
      onVerified(await api<VerifyResult>('/v1/auth/verify', { body: { challengeId: sent.challengeId, code: c } }));
    } catch (e) {
      if (e instanceof ApiFailure) { setError(e); if (e.code === 'otp_wrong_code') setCode(''); }
    } finally { setBusy(false); }
  }

  const switchTo = (ch: Channel) => { setChannel(ch); setSent(null); setError(null); setDestination(''); setFieldError(undefined); setHelp(false); };

  if (deactivated) {
    return (
      <Banner kind="err" title="This account is not active" action={<a className="inline-flex min-h-11 items-center font-semibold text-violet" href="mailto:support@nebriqo.com?subject=My%20NEBRIQO%20account%20is%20not%20active">Write to support</a>}>
        Your account has been switched off. This can happen after a request to delete it or a support decision. Write to support and we will explain and help.
      </Banner>
    );
  }

  if (locked) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="m-0 text-[22px] font-bold">{error!.code === 'otp_locked' ? 'Too many tries' : 'Several codes sent'}</h1>
        <Banner kind="warn" title={error!.code === 'otp_locked' ? 'For your safety, sign-in by code is paused for 30 minutes' : 'Please wait a little before the next code'}>{error!.message}</Banner>
        <div className="flex flex-col gap-2">
          {onAlternative && <Button variant="secondary" full onClick={() => onAlternative('google')}>Continue with Google</Button>}
          {!isEmail ? <Button variant="secondary" full onClick={() => switchTo('email')}>Use an email code</Button> : <Button variant="secondary" full onClick={() => switchTo('sms')}>Use my mobile number</Button>}
        </div>
      </div>
    );
  }

  if (!sent) {
    return (
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void send(); }} noValidate>
        {intro}
        {isEmail ? (
          <Field id="destination" label="Email" type="email" inputMode="email" autoComplete="email" value={destination} onChange={(e) => setDestination(e.target.value)} error={fieldError} hint="Use the email you gave when you joined." autoFocus />
        ) : (
          <Field id="destination" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98480 12345" value={destination} onChange={(e) => setDestination(e.target.value)} error={fieldError} hint="We will send a 6-digit code by SMS." autoFocus />
        )}
        {error && <Banner kind={error.code === 'otp_resend_too_soon' ? 'warn' : 'err'} title={error.code === 'otp_resend_too_soon' ? 'Please wait a moment' : 'We could not send the code'}>{error.message}</Banner>}
        <Button type="submit" full loading={busy}>{isEmail ? 'Send email code' : sendLabel}</Button>
        {isEmail ? <Button variant="ghost" full onClick={() => switchTo('sms')}>Back to mobile code</Button> : <Button variant="ghost" full onClick={() => switchTo('email')}>Use an email code instead</Button>}
      </form>
    );
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void verify(); }} noValidate>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[22px] font-bold">Enter the code</h1>
        <p id="sent-to" className="m-0 text-[15px] text-slate">
          Sent to {sent.masked}{channel === 'whatsapp' ? ' on WhatsApp' : ''}. It is valid for 5 minutes.{' '}
          <button type="button" onClick={() => switchTo(channel === 'email' ? 'email' : 'sms')} className="inline-flex min-h-11 items-center font-semibold text-violet underline">{isEmail ? 'Change email' : 'Change number'}</button>
        </p>
      </div>
      <OtpInput value={code} onChange={setCode} onComplete={(c) => void verify(c)} error={error?.code === 'otp_wrong_code'} disabled={busy} describedBy="sent-to" />
      {sent.devCode && (
        <Banner kind="info" title="Test mode: no SMS is sent" action={<Button variant="secondary" disabled={busy} onClick={() => { setCode(sent.devCode!); void verify(sent.devCode!); }}>Use this code</Button>}>
          Your code is <b className="tabular-nums tracking-widest">{sent.devCode}</b>.
        </Banner>
      )}
      {error && (
        <Banner kind="err" title={error.code === 'otp_wrong_code' ? 'That code does not match' : error.code === 'otp_expired' ? 'That code has expired' : 'Something went wrong'}
          action={error.code === 'otp_expired' ? <Button variant="secondary" onClick={() => void send()}>Send a new code</Button> : undefined}>
          {error.code === 'otp_wrong_code' ? error.message.replace(/^That code does not match\. /, '') : error.message}
        </Banner>
      )}
      <Button type="submit" full loading={busy} disabled={code.length !== 6}>{busy ? 'Checking' : 'Continue'}</Button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[15px]">
        {left > 0 ? <span className="text-slate" aria-live="off">Resend in {mmss(left)}</span> : <button type="button" className="inline-flex min-h-11 items-center font-semibold text-violet" onClick={() => void send()}>Send a new code</button>}
        {!isEmail && <button type="button" className="inline-flex min-h-11 items-center font-semibold text-violet" aria-expanded={help} onClick={() => setHelp(!help)}>Code not arrived?</button>}
      </div>
      {help && (
        <div className="card flex flex-col gap-3 p-4">
          <p className="m-0 font-semibold">Things to try</p>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-[15px]">
            <li>Check the number: {sent.masked}.</li>
            <li>SMS can take up to a minute on a weak network.</li>
            <li>We can send it on WhatsApp instead.</li>
            <li>Or sign in with an email code.</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={left > 0} onClick={() => void send('whatsapp')}>{left > 0 ? `Send on WhatsApp in ${mmss(left)}` : 'Send on WhatsApp'}</Button>
            <Button variant="ghost" onClick={() => switchTo('email')}>Use an email code</Button>
          </div>
        </div>
      )}
    </form>
  );
}
