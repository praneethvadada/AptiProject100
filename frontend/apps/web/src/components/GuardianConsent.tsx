'use client';
import { useCallback, useEffect, useState } from 'react';
import { consentPoints, firstNameOf, type GuardianConsentView } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { FlowShell } from './FlowShell';
import { mmss, useCountdown } from './useCountdown';
import { Banner, Button, Card, Field } from './ui';

type Sent = { maskedTarget: string; resendAfterSeconds: number; no: number };

/**
 * A parent or guardian reads what is kept, and agrees with a code sent to their own phone, or does not. Opening the same
 * link later lets them withdraw, again with a code.
 */
export function GuardianConsent({ token }: { token: string }) {
  const base = `/v1/guardian/consent/${encodeURIComponent(token)}`;
  const [view, setView] = useState<GuardianConsentView | null>(null);
  const [lost, setLost] = useState<string | null>(null);        // the link cannot be shown at all
  const [adult, setAdult] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [code, setCode] = useState('');
  const [answered, setAnswered] = useState<'granted' | 'declined' | 'withdrawn' | null>(null);     // answered on this visit
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const left = useCountdown(sent?.resendAfterSeconds ?? 0, sent?.no);

  const load = useCallback(async () => {
    setLost(null);
    try { setView(await api<GuardianConsentView>(base)); }
    catch (e) { setLost(e instanceof ApiFailure && e.code === 'consent_link_not_found' ? 'invalid' : e instanceof ApiFailure ? e.message : 'Please try again.'); }
  }, [base]);
  useEffect(() => { void load(); }, [load]);

  async function run(work: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await work(); }
    catch (e) {
      setError(e instanceof ApiFailure ? e.message : 'That did not work. Please try again.');
      // The request may have been answered or replaced since the page was opened.
      if (e instanceof ApiFailure && ['consent_expired', 'consent_already_answered', 'consent_not_pending', 'consent_not_given'].includes(e.code)) await load();
    } finally { setBusy(false); }
  }
  const sendCode = () => run(async () => { const r = await api<Omit<Sent, 'no'>>(`${base}/code`, { method: 'POST', body: {} }); setSent({ ...r, no: (sent?.no ?? 0) + 1 }); setCode(''); });
  const answer = (agree: boolean) => run(async () => { await api(`${base}/respond`, { body: agree ? { agree, confirmAdult: adult, code } : { agree } }); setAnswered(agree ? 'granted' : 'declined'); window.scrollTo({ top: 0 }); });
  const withdraw = () => run(async () => { await api(`${base}/withdraw`, { body: { code } }); setAnswered('withdrawn'); window.scrollTo({ top: 0 }); });

  const page = (children: React.ReactNode) => <FlowShell title="Your agreement">{children}</FlowShell>;
  const title = (text: string) => <h1 className="m-0 text-[22px] font-bold">{text}</h1>;
  const words = (text: string) => <p className="m-0 text-[15px] text-slate">{text}</p>;

  if (lost) {
    return page(lost === 'invalid' ? <>{title('This link is not valid')}{words('Check that you opened the whole link from the message.')}</>
      : <><Banner kind="err" title="The page could not be loaded">{lost}</Banner><Button variant="secondary" onClick={() => void load()}>Try again</Button></>);
  }
  if (!view) return page(<div className="skeleton h-80" role="status" aria-label="Loading" />);
  const n = firstNameOf(view.learnerName);
  const status = answered ?? view.status;

  const codeStep = (
    <div className="flex flex-col gap-2">
      {!sent ? (
        <>
          {words(`We send a code to your phone, ${view.guardianMobileMasked}.`)}
          <Button variant="secondary" full loading={busy} onClick={() => void sendCode()}>Send me a code</Button>
        </>
      ) : (
        <>
          <Field id="code" label={`Code sent to ${sent.maskedTarget}`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus />
          {left > 0 ? <p className="m-0 text-[14px] text-slate">You can ask again in {mmss(left)}</p>
            : <button type="button" className="inline-flex min-h-11 items-center self-start font-semibold text-violet" onClick={() => void sendCode()}>Send a new code</button>}
        </>
      )}
    </div>
  );

  if (status === 'expired') return page(<>{title('This link has expired')}{words(`Requests stay open for ${view.days} days, and a newer one replaces an older one. ${n} can send you a new one from their phone. You can close this page.`)}</>);
  if (status === 'declined') {
    return page(<>{title('You chose not to agree')}<Banner kind="info" title="Nothing about their learning is being kept">{`If you change your mind, ${n} can send a new request.`}</Banner>{words('You can close this page.')}</>);
  }
  if (status === 'withdrawn') {
    return page(<>{title('You withdrew your agreement')}<Banner kind="info" title={`${n}’s access has paused`}>{`To agree again, ask ${n} to send a new request.`}</Banner>{words('You can close this page.')}</>);
  }
  if (status === 'granted') {
    return page(
      <>
        {title(answered ? 'Thank you' : 'You have already agreed')}
        {words(answered ? `Your agreement is recorded. ${n} can now use NEBRIQO.` : `${n}’s account is active. You can change your choice at any time.`)}
        {!withdrawing ? (
          <>
            <Card><p className="m-0 text-[15px]">To withdraw your agreement, now or later, open this link again.</p></Card>
            {!answered && <Button variant="secondary" full onClick={() => { setWithdrawing(true); setSent(null); setCode(''); setError(null); }}>Withdraw my agreement</Button>}
            {answered && words('You can close this page.')}
          </>
        ) : (
          <>
            <Banner kind="warn" title="What happens if you withdraw">{`NEBRIQO stops keeping ${n}’s learning, and their access pauses until you agree to a new request.`}</Banner>
            {codeStep}
            {error && <Banner kind="err" title="Not withdrawn">{error}</Banner>}
            <div className="flex flex-col gap-2">
              <Button variant="danger" full loading={busy && !!sent} disabled={code.length !== 6} onClick={() => void withdraw()}>Withdraw my agreement</Button>
              <Button variant="ghost" full onClick={() => { setWithdrawing(false); setError(null); }}>Keep my agreement</Button>
            </div>
          </>
        )}
      </>,
    );
  }

  return page(
    <>
      <div className="flex flex-col gap-1">{title(`${view.learnerName} has asked for your agreement`)}{words(view.context)}</div>
      <Card>
        <ul className="m-0 flex list-disc flex-col gap-2 pl-5 text-[15px]">{consentPoints(view).map((p) => <li key={p.title}><b>{p.title}:</b> {p.text}</li>)}</ul>
        <p className="m-0 mt-3 text-[13px] text-slate">No advertising.</p>
      </Card>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-[15px]">
        <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-0.5 h-6 w-6 flex-none accent-violet" />
        <span>I am {n}’s parent or guardian, and I am 18 or older.</span>
      </label>
      {codeStep}
      {error && <Banner kind="err" title="Not recorded">{error}</Banner>}
      <div className="flex flex-col gap-2">
        <Button full loading={busy && !!sent} disabled={!adult || code.length !== 6} onClick={() => void answer(true)}>Agree</Button>
        <Button variant="ghost" full disabled={busy} onClick={() => void answer(false)}>I do not agree</Button>
      </div>
    </>,
  );
}
