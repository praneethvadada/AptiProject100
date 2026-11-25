import { useState } from 'react';
import { ApiError, post } from './api';
import { useCountdown } from '../components/ui';
import type { User } from './session';

export type VerifyResult =
  | { status: 'SIGNED_IN'; user: User; accessToken: string; refreshToken: string }
  | { status: 'NEW_ACCOUNT'; signupToken: string; maskedTarget: string };

/** Shared by sign in and join: send a one-time code, count down to "resend", verify it. */
export function useOtp(channel: 'mobile' | 'email') {
  const [target, setTarget] = useState('');
  const [sent, setSent] = useState<{ masked: string; devOtp?: string } | null>(null);
  const [cool, setCool] = useState({ seconds: 30, key: 0 });
  const [code, setCode] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const secondsLeft = useCountdown(cool.seconds, cool.key);

  async function send(): Promise<boolean> {
    setBusy(true); setError(null);
    try {
      const r = await post('/otp/send', { channel, target });
      setSent({ masked: r.maskedTarget, devOtp: r.devOtp });
      setCool((c) => ({ seconds: r.resendAfterSec ?? 30, key: c.key + 1 }));
      setCode('');
      return true;
    } catch (e) {
      const err = e as ApiError;
      if (err.code === 'OTP_RESEND_WAIT' && sent) setCool((c) => ({ seconds: err.retryAfterSec ?? 30, key: c.key + 1 }));
      setError(err);
      return false;
    } finally { setBusy(false); }
  }

  async function verify(c = code): Promise<VerifyResult | null> {
    setBusy(true); setError(null);
    try { return (await post('/otp/verify', { channel, target, code: c })) as VerifyResult; }
    catch (e) { setError(e as ApiError); setCode(''); return null; }
    finally { setBusy(false); }
  }

  const reset = () => { setSent(null); setCode(''); setError(null); };
  return { target, setTarget, sent, code, setCode, error, setError, busy, secondsLeft, send, verify, reset };
}

/** Where to send someone right after they are signed in. */
export const homeFor = (u: User) =>
  u.role === 'student' && (u.consentStatus === 'pending' || u.consentStatus === 'declined') ? '/join/waiting' : '/app';
