import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clock, DevOtp, Field, Notice, OtpInput, TextInput } from '../components/ui';
import { FlowLayout } from '../components/layouts';
import { homeFor, useOtp } from '../lib/useOtp';
import { useSession } from '../lib/session';

/* ================= W5  Sign in (+ S1 code entry, S2 wrong code, S3 too many tries,
                      S4 code not arrived, S5 account deactivated, S6 email code) ================= */
export function SignIn() {
  const nav = useNavigate();
  const { signedIn, setDraft } = useSession();
  const [channel, setChannel] = useState<'mobile' | 'email'>('mobile');
  const o = useOtp(channel);
  const [google, setGoogle] = useState(false);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    await o.send();
  }

  async function finish(code: string) {
    const r = await o.verify(code);
    if (!r) return;
    if (r.status === 'SIGNED_IN') { signedIn(r); nav(homeFor(r.user), { replace: true }); return; }
    // First time here: carry the verified number into the join steps.
    setDraft({ signupToken: r.signupToken, maskedTarget: r.maskedTarget, mobile: channel === 'mobile' ? o.target : undefined });
    nav('/join', { replace: true });
  }

  const err = o.error;
  const locked = err?.code === 'OTP_LOCKED' || err?.code === 'OTP_TOO_MANY_SENDS';
  const deactivated = err?.code === 'ACCOUNT_DISABLED';
  const usePassword = err?.code === 'USE_PASSWORD';
  const codeInvalid = err?.code === 'OTP_WRONG' || err?.code === 'OTP_EXPIRED' || locked;

  /* ---- Step 2: enter the code ---- */
  if (o.sent) {
    return (
      <FlowLayout title="Sign in" back="/signin">
        <h1>Enter the code</h1>
        <p className="sub">Sent to {o.sent.masked}. It is valid for 5 minutes.</p>
        <OtpInput autoFocus value={o.code} onChange={o.setCode} onComplete={finish} invalid={codeInvalid} disabled={o.busy || locked || deactivated} />

        {err?.code === 'OTP_WRONG' && <Notice tone="err" title="That code is not right">{err.attemptsLeft !== undefined ? `${err.attemptsLeft} ${err.attemptsLeft === 1 ? 'try' : 'tries'} left.` : 'Check the code and try again.'}</Notice>}
        {err?.code === 'OTP_EXPIRED' && <Notice tone="warn" title="This code has expired">Ask for a new one below.</Notice>}
        {locked && <Notice tone="err" title="Too many tries">{err!.message} For your safety we have paused this code.</Notice>}
        {deactivated && <Notice tone="err" title="This account has been deactivated">{err!.message}</Notice>}
        {usePassword && <Notice tone="info" title="Use your password">This is a staff account. <Link to="/staff-login">Sign in with email and password</Link>.</Notice>}
        {err && !['OTP_WRONG', 'OTP_EXPIRED', 'OTP_LOCKED', 'OTP_TOO_MANY_SENDS', 'ACCOUNT_DISABLED', 'USE_PASSWORD'].includes(err.code) && <Notice tone="err">{err.message}</Notice>}

        {o.secondsLeft > 0
          ? <p className="muted">Resend in {clock(o.secondsLeft)}</p>
          : (
            <>
              <p className="muted">Code not arrived? Check the number is right{channel === 'mobile' ? ' and that you have signal' : ' and look in spam'}.</p>
              <div><button className="link-btn" onClick={() => void o.send()} disabled={o.busy || err?.code === 'OTP_TOO_MANY_SENDS'}>Send a new code</button>
                <button className="link-btn" onClick={() => { o.reset(); }}>{channel === 'mobile' ? 'Change number' : 'Change email'}</button></div>
            </>
          )}
        <DevOtp code={o.sent.devOtp} />
        <div className="grow" />
        <div className="flow-foot">
          <button className="btn block" disabled={o.code.length < 6 || o.busy || locked || deactivated} onClick={() => void finish(o.code)}>{o.busy ? 'Checking…' : 'Sign in'}</button>
        </div>
      </FlowLayout>
    );
  }

  /* ---- Step 1: mobile or email ---- */
  return (
    <FlowLayout title="Sign in" back="/">
      <h1>Sign in or create your account</h1>
      <p className="sub">One account for everything you do on NEBRIQO.</p>
      <form onSubmit={sendCode} noValidate>
        {channel === 'mobile' ? (
          <Field label="Mobile number" error={err?.field('target') || (err && !['OTP_RESEND_WAIT', 'OTP_TOO_MANY_SENDS'].includes(err.code) ? err.message : undefined)}>
            <TextInput type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98480 12345" value={o.target} onChange={(e) => o.setTarget(e.target.value)} invalid={!!err} autoFocus />
          </Field>
        ) : (
          <Field label="Email address" error={err && !['OTP_RESEND_WAIT', 'OTP_TOO_MANY_SENDS'].includes(err.code) ? err.message : undefined}>
            <TextInput type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={o.target} onChange={(e) => o.setTarget(e.target.value)} invalid={!!err} autoFocus />
          </Field>
        )}
        {(err?.code === 'OTP_RESEND_WAIT' || err?.code === 'OTP_TOO_MANY_SENDS') && <Notice tone="warn">{err.message}</Notice>}
        <button className="btn block" disabled={!o.target.trim() || o.busy}>{o.busy ? 'Sending…' : 'Send code'}</button>
      </form>
      <p className="or">or</p>
      <button className="btn outline block" type="button" onClick={() => setGoogle(true)}>Continue with Google</button>
      {google && <Notice tone="info">Google sign-in is not set up yet. Please use a mobile or email code.</Notice>}
      <button className="link-btn" style={{ marginTop: 14, alignSelf: 'center' }} onClick={() => { o.setTarget(''); o.setError(null); setChannel(channel === 'mobile' ? 'email' : 'mobile'); }}>
        {channel === 'mobile' ? 'Use an email code instead' : 'Use a mobile number instead'}
      </button>
      <div className="grow" />
      <p className="muted" style={{ textAlign: 'center' }}>College student with a password? <Link to="/signin/college">Use your roll number</Link></p>
      <p className="muted" style={{ textAlign: 'center' }}>Staff or admin? <Link to="/staff-login">Sign in here</Link></p>
    </FlowLayout>
  );
}
