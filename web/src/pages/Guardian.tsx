import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ApiError, get, post } from '../lib/api';
import { DevOtp, Field, Icon, Notice, TextInput } from '../components/ui';
import { FlowLayout } from '../components/layouts';

/* ================= J6  Guardian consent (+ S1 link expired, S2 already agreed, S3 agreed, S4 declined) ================= */
type Info = { status: 'pending' | 'granted' | 'declined' | 'expired'; learnerName: string; context: string; guardianMobileMasked: string };

export function GuardianConsent() {
  const { token = '' } = useParams();
  const [info, setInfo] = useState<Info | null>(null);
  const [loadErr, setLoadErr] = useState<ApiError | null>(null);
  const [adult, setAdult] = useState(false);
  const [code, setCode] = useState('');
  const [devOtp, setDevOtp] = useState<string>();
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<'granted' | 'declined' | null>(null);
  const [confirmNo, setConfirmNo] = useState(false);

  async function sendCode() {
    try { const r = await post(`/guardian/consent/${token}/otp`); setDevOtp(r.devOtp); setErr(null); }
    catch (e) { const x = e as ApiError; if (x.code !== 'OTP_RESEND_WAIT') setErr(x); }
  }

  useEffect(() => {
    get(`/guardian/consent/${token}`)
      .then((r: Info) => { setInfo(r); if (r.status === 'pending') void sendCode(); })
      .catch((e) => setLoadErr(e));
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  async function respond(agree: boolean) {
    setBusy(true); setErr(null);
    try {
      const r = await post(`/guardian/consent/${token}/respond`, { agree, confirmAdult: adult, code: code.replace(/\D/g, '') || undefined });
      setDone(r.status);
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  const first = info?.learnerName.split(' ')[0] ?? 'The learner';
  const Page = ({ icon, tone, title, text }: { icon: 'check' | 'alert' | 'x' | 'clock'; tone?: 'good' | 'bad'; title: string; text: string }) => (
    <FlowLayout brand><div className="big-state"><div className={`ic ${tone ?? ''}`}><Icon name={icon} size={36} /></div><h1>{title}</h1><p>{text}</p></div></FlowLayout>
  );

  if (loadErr) return <Page icon="alert" tone="bad" title="This link is not valid" text="Check the link in your message, or ask the learner to send a new request." />;
  if (!info) return <FlowLayout brand><p className="muted">Loading…</p></FlowLayout>;
  if (done === 'granted') return <Page icon="check" tone="good" title="Thank you, you agreed" text={`${first} can now start learning. You can withdraw your agreement at any time.`} />;
  if (done === 'declined') return <Page icon="x" tone="bad" title="You did not agree" text={`We will not keep ${first}’s learning. ${first} can ask again or use a different number.`} />;
  if (info.status === 'expired') return <Page icon="clock" title="This link has expired" text={`Requests stay open for 7 days. Ask ${first} to send a new request.`} />;
  if (info.status === 'granted') return <Page icon="check" tone="good" title="You have already agreed" text={`${first}’s account is active. Nothing more to do.`} />;
  if (info.status === 'declined') return <Page icon="x" tone="bad" title="You have already answered" text={`You chose not to agree for ${first}. Ask ${first} to send a new request if that has changed.`} />;

  return (
    <FlowLayout brand>
      <h1>{info.learnerName} has asked for your agreement</h1>
      <p className="sub" style={{ marginTop: 10 }}>{info.context}</p>
      <ul className="consent-list">
        <li><b>What we keep:</b> {first}’s answers, topic progress and test results.</li>
        <li><b>Why:</b> To build a learning plan and show progress.</li>
        <li><b>Who sees it:</b> {first}, you, and trainers at {info.context.includes('·') ? info.context.split(' · ')[0] : 'their institution'} while the place is active.</li>
        <li><b>How long:</b> While the account is active. You can ask us to delete it.</li>
        <li><b>Your choice:</b> You can withdraw at any time from the summary page.</li>
        <small>No advertising. Data stays in India.</small>
      </ul>
      <label className="checkrow"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /><span>I am {first}’s parent or guardian, and I am 18 or older.</span></label>
      <Field label={`Code sent to ${info.guardianMobileMasked}`} error={err?.field('code') ?? (err?.code === 'OTP_EXPIRED' ? err.message : undefined)}>
        <TextInput inputMode="numeric" autoComplete="one-time-code" placeholder="123 456" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} invalid={!!err?.field('code') || err?.code === 'OTP_EXPIRED'} />
      </Field>
      <DevOtp code={devOtp} />
      <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => void sendCode()}>Send the code again</button>
      {err && !['OTP_WRONG', 'OTP_EXPIRED', 'CODE_REQUIRED'].includes(err.code) && <Notice tone={err.code === 'OTP_LOCKED' ? 'err' : 'warn'}>{err.field('confirmAdult') ?? err.message}</Notice>}
      {err?.code === 'OTP_WRONG' && <Notice tone="err">That code is not right{err.attemptsLeft !== undefined ? `. ${err.attemptsLeft} tries left.` : '.'}</Notice>}
      <div className="grow" />
      <div className="flow-foot">
        <button className="btn block" disabled={busy || !adult || code.replace(/\D/g, '').length < 6} onClick={() => void respond(true)}>{busy ? 'Saving…' : 'Agree'}</button>
        {confirmNo ? (
          <Notice tone="warn" title={`Do not agree for ${first}?`}>We will not keep any of their learning.
            <div style={{ marginTop: 8 }}><button className="btn small outline" disabled={busy} onClick={() => void respond(false)}>Yes, I do not agree</button> <button className="link-btn" onClick={() => setConfirmNo(false)}>Go back</button></div></Notice>
        ) : <button className="link-btn" onClick={() => setConfirmNo(true)}>I do not agree</button>}
      </div>
    </FlowLayout>
  );
}
