import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ApiError, authed, get, post } from '../lib/api';
import { Chips, clock, DevOtp, Field, Icon, Notice, OtpInput, prettyMobile, TextInput, useCountdown } from '../components/ui';
import { FlowLayout } from '../components/layouts';
import { homeFor, useOtp } from '../lib/useOtp';
import { useSession, type JoinCodeInfo } from '../lib/session';

const MINI = ['Choose goal', 'Baseline', 'Roadmap', 'Learn and practise', 'Mock tests', 'Ready'];
const MiniSteps = () => (
  <ol className="mini-steps" style={{ listStyle: 'none', padding: '10px 0 4px', margin: 0 }} aria-label="Your path">
    {MINI.map((s, i) => <li key={s} className={i === 0 ? 'here' : ''}><div className="dot">{i === 0 ? 1 : ''}</div>{s}{i === 0 && <><br />You are here</>}</li>)}
  </ol>
);

/* ================= J1  How are you joining ================= */
export function JoinWay() {
  const nav = useNavigate();
  const { draft, setDraft } = useSession();
  const pick = (way: 'own' | 'code') => { setDraft({ way }); nav('/join/verify'); };
  return (
    <FlowLayout title="Join NEBRIQO" back="/">
      <h1>How are you joining NEBRIQO?</h1>
      <p className="sub">One account works for all of these. You can add more later.</p>
      <button className="opt" aria-pressed={draft.way === 'code'} onClick={() => pick('code')}><Icon name="flag" size={32} /><div><b>With a join code</b><span>Your college, school or programme gave you a code. Recommended for students of an institution.</span></div></button>
      <button className="opt" aria-pressed={draft.way === 'own'} onClick={() => pick('own')}><Icon name="user" size={32} /><div><b>On my own</b><span>Start free with the baseline test. Upgrade only if you want the full roadmap.</span></div></button>
      <button className="opt" aria-pressed={false} onClick={() => nav('/institutions')}><Icon name="users" size={32} /><div><b>For my institution</b><span>You want NEBRIQO for the learners at your school, college or centre.</span></div></button>
      <div className="grow" /><MiniSteps />
    </FlowLayout>
  );
}

/* ================= J2 / J2A  Verify mobile and check the join code
   (+ J2-S1 not found, S2 places full, S3 ended, S4 already in batch, S5 not on the programme list) ================= */
const longDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : null);

export function JoinVerify() {
  const nav = useNavigate();
  const { draft, setDraft, signedIn, user, reload } = useSession();
  const o = useOtp('mobile');
  const verified = !!draft.signupToken;
  const wantsCode = draft.way === 'code';

  const [code, setCode] = useState(draft.joinCode?.code ?? '');
  const [reg, setReg] = useState(draft.registrationNumber ?? '');
  const [info, setInfo] = useState<JoinCodeInfo | null>(draft.joinCode ?? null);
  const [codeErr, setCodeErr] = useState<ApiError | null>(null);
  const [regMatched, setRegMatched] = useState(!!draft.registrationNumber);
  const [checking, setChecking] = useState(false);
  const stamp = useRef(0);

  // Check the join code (and registration number) while the learner types.
  useEffect(() => {
    if (!wantsCode) return;
    const c = code.trim();
    setCodeErr(null);
    if (c.length < 3) { setInfo(null); setRegMatched(false); return; }
    const mine = ++stamp.current;
    setChecking(true);
    const t = setTimeout(async () => {
      try {
        const r = await post('/join-codes/check', { code: c, registrationNumber: reg.trim() || undefined });
        if (mine !== stamp.current) return;
        setInfo(r.joinCode); setRegMatched(!!r.registrationMatched);
      } catch (e) {
        if (mine !== stamp.current) return;
        const err = e as ApiError;
        // A code that is fine but a registration number that is not: keep the code card, flag the number.
        if (err.code === 'JOIN_NOT_ON_LIST') { setCodeErr(err); setRegMatched(false); }
        else { setInfo(null); setCodeErr(err); setRegMatched(false); }
      } finally { if (mine === stamp.current) setChecking(false); }
    }, 450);
    return () => clearTimeout(t);
  }, [code, reg, wantsCode]);

  // When the info card first loads (without registration) we still need requiresRegistration, which /check returns.
  const needsReg = !!info?.requiresRegistration;
  const canContinue = verified && (!wantsCode || (!!info && !codeErr && !checking && (!needsReg || regMatched)));

  async function afterVerify(code6: string) {
    const r = await o.verify(code6);
    if (!r) return;
    if (r.status === 'NEW_ACCOUNT') { setDraft({ signupToken: r.signupToken, maskedTarget: r.maskedTarget, mobile: o.target }); return; }
    // This number already has an account: sign in, and attach the join code if one was entered.
    signedIn(r);
    if (wantsCode && info) {
      try { await authed('POST', '/me/join-code', { joinCode: info.code, registrationNumber: reg.trim() || undefined }); await reload(); }
      catch (e) { if (!(e instanceof ApiError && e.code === 'ALREADY_IN_BATCH')) { nav('/app', { replace: true, state: { notice: (e as ApiError).message } }); return; } }
    }
    nav(homeFor(r.user), { replace: true });
  }

  function next() {
    setDraft({ joinCode: wantsCode && info ? info : undefined, registrationNumber: reg.trim().toUpperCase() || undefined });
    nav('/join/about');
  }

  const sendFirst = (e: FormEvent) => { e.preventDefault(); void o.send(); };
  const otpErr = o.error;
  const locked = otpErr?.code === 'OTP_LOCKED';

  return (
    <FlowLayout title="Join NEBRIQO" back="/join">
      <h1>Check your code</h1>

      {!verified && !o.sent && (
        <form onSubmit={sendFirst} noValidate>
          <p className="sub">We will send a 6-digit code to check your mobile number.</p>
          <Field label="Mobile number" error={otpErr?.message}>
            <TextInput type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98480 12345" value={o.target} onChange={(e) => o.setTarget(e.target.value)} invalid={!!otpErr} autoFocus />
          </Field>
          <button className="btn block" disabled={!o.target.trim() || o.busy}>{o.busy ? 'Sending…' : 'Send code'}</button>
        </form>
      )}

      {!verified && o.sent && (
        <>
          <p className="sub" style={{ marginBottom: 8 }}>We sent a 6-digit code to {o.sent.masked}. <button className="link-btn" style={{ padding: 0, textDecoration: 'underline' }} onClick={o.reset}>Change number</button></p>
          <OtpInput autoFocus value={o.code} onChange={o.setCode} onComplete={afterVerify} invalid={!!otpErr} disabled={o.busy || locked} />
          {otpErr && <p className="err" role="alert" style={{ color: 'var(--danger)', fontWeight: 500 }}>{otpErr.message}{otpErr.attemptsLeft !== undefined ? ` ${otpErr.attemptsLeft} left.` : ''}</p>}
          {o.secondsLeft > 0 ? <p className="muted">Resend in {clock(o.secondsLeft)}</p> : <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => void o.send()}>Send a new code</button>}
          <DevOtp code={o.sent.devOtp} />
        </>
      )}

      {verified && (
        <>
          <p className="sub" style={{ marginBottom: 8 }}>We sent a 6-digit code to {draft.maskedTarget ?? 'your number'}. <Link to="/signin" onClick={() => setDraft(null)}>Change number</Link></p>
          <p className="ok-line"><Icon name="check" size={20} /> Mobile number checked</p>
        </>
      )}

      {verified && wantsCode && (
        <>
          <div style={{ height: 14 }} />
          <Field label="Join code" error={codeErr && codeErr.code !== 'JOIN_NOT_ON_LIST' ? codeErr.message : undefined}>
            <TextInput value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="NEB-ABC-12" autoCapitalize="characters" autoComplete="off" spellCheck={false} invalid={!!codeErr && codeErr.code !== 'JOIN_NOT_ON_LIST'} />
          </Field>
          {needsReg && (
            <Field label="Registration number">
              <TextInput value={reg} onChange={(e) => setReg(e.target.value.toUpperCase())} autoComplete="off" spellCheck={false} />
            </Field>
          )}
          {codeErr?.code === 'JOIN_NOT_ON_LIST' && <Notice tone="warn" title="We could not match you to this programme’s list">Check that your registration number matches what you gave the programme.</Notice>}
          {codeErr?.code === 'JOIN_REGISTRATION_REQUIRED' && <Notice tone="warn">{codeErr.message}</Notice>}
          {info && !codeErr?.code?.startsWith('JOIN_CODE') && codeErr?.code !== 'JOIN_PLACES_FULL' && (
            <Notice tone="ok" title={info.label}>
              This code gives you a place{info.programme ? ` for the ${info.programme} programme` : ''}{info.validUntil ? `, until ${longDate(info.validUntil)}` : ''}. {info.label.split(',')[0]} will see the learning you do while your place is active.
            </Notice>
          )}
        </>
      )}

      {verified && !wantsCode && (
        <Notice icon="user" tone="info">You are joining on your own. You start on the free plan and can add a join code later from your account.</Notice>
      )}

      <div className="grow" />
      <div className="flow-foot"><button className="btn block" disabled={!canContinue} onClick={next}>Continue</button></div>
    </FlowLayout>
  );
}

/* ================= J3 About you (+ S1 goal set by batch, S2 learner under 18) ================= */
const GOALS: Record<string, string[]> = {
  school: ['Class 6 to 8', 'Class 9 and 10', 'Class 11 and 12'],
  college: ['Campus placements', 'Higher studies', 'Skill programme'],
  graduate: ['Job aptitude tests', 'Bank and finance jobs', 'IT company tests'],
  competitive: ['Bank PO and Clerk', 'SSC CGL and CHSL', 'Railways', 'CAT'],
};
const SEG_LABEL = [
  { value: 'school', label: 'School' }, { value: 'college', label: 'College' },
  { value: 'graduate', label: 'Graduate or job seeker' }, { value: 'competitive', label: 'Competitive exams' },
];
export const ageFrom = (dob: string) => {
  if (!dob) return null;
  const d = new Date(dob), n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
  return Number.isFinite(a) ? a : null;
};

export function JoinAbout() {
  const nav = useNavigate();
  const { draft, setDraft, signedIn } = useSession();
  const preset = draft.joinCode?.goalPreset ?? null;
  const p = draft.profile;
  const [f, setF] = useState({
    fullName: p?.fullName ?? '', dob: p?.dob ?? '', segment: preset?.segment ?? p?.segment ?? '',
    goal: preset?.goal ?? p?.goal ?? '', examDate: p?.examDate ?? '', hoursPerWeek: String(p?.hoursPerWeek ?? 5),
  });
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  if (!draft.signupToken) return <Navigate to="/join" replace />;

  const age = ageFrom(f.dob);
  const minor = age !== null && age < 18;
  const hours = Number(f.hoursPerWeek);
  const valid = f.fullName.trim() && f.dob && age !== null && age >= 5 && f.segment && f.goal && hours >= 1 && hours <= 60;
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const body = (guardianMobile?: string) => ({
    signupToken: draft.signupToken, fullName: f.fullName.trim(), dob: f.dob, segment: f.segment, goal: f.goal,
    examDate: f.examDate || undefined, hoursPerWeek: hours, joinCode: draft.joinCode?.code, registrationNumber: draft.registrationNumber, guardianMobile,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const profile = { fullName: f.fullName.trim(), dob: f.dob, segment: f.segment, goal: f.goal, examDate: f.examDate, hoursPerWeek: hours };
    setDraft({ profile });
    if (minor) { nav('/join/guardian'); return; }
    setBusy(true); setErr(null);
    try {
      const r = await post('/learners/register', body());
      signedIn(r);
      nav('/app', { replace: true });
    } catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }

  return (
    <FlowLayout title="Join NEBRIQO" back>
      <h1>About you</h1>
      <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div className="row2" style={{ marginTop: 14 }}>
          <Field label="Name"><TextInput value={f.fullName} onChange={(e) => set('fullName')(e.target.value)} autoComplete="name" /></Field>
          <Field label="Date of birth"><TextInput type="date" value={f.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set('dob')(e.target.value)} autoComplete="bday" /></Field>
        </div>
        <span className="label" style={{ fontWeight: 600, display: 'block', marginBottom: 8 }}>I am</span>
        <Chips options={SEG_LABEL} value={f.segment} disabled={!!preset} onChange={(v) => setF((x) => ({ ...x, segment: v, goal: '' }))} />
        {f.segment && (
          <>
            <span className="label" style={{ fontWeight: 600, display: 'block', marginBottom: 8 }}>Goal</span>
            <Chips options={(GOALS[f.segment] ?? []).concat(preset && !GOALS[f.segment]?.includes(preset.goal) ? [preset.goal] : []).map((g) => ({ value: g, label: g }))} value={f.goal} disabled={!!preset} onChange={set('goal')} />
          </>
        )}
        {preset && <Notice tone="info">Your goal was set by {draft.joinCode?.label.split(',')[0]}.</Notice>}
        <div className="row2">
          <Field label="Exam date (optional)"><TextInput type="date" value={f.examDate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => set('examDate')(e.target.value)} /></Field>
          <Field label="Hours a week"><TextInput type="number" inputMode="numeric" min={1} max={60} value={f.hoursPerWeek} onChange={(e) => set('hoursPerWeek')(e.target.value)} /></Field>
        </div>
        {hours >= 1 && <p className="muted" style={{ marginTop: -8 }}>About {Math.round(hours * 12)} minutes a day on 5 days. You can change this any time.</p>}
        {minor && <Notice tone="info" icon="shield" title="You are under 18">A parent or guardian needs to agree before we keep your learning. That is the next step.</Notice>}
        {age !== null && age < 5 && <Notice tone="err">Please check the date of birth.</Notice>}
        {err && <Notice tone="err" title={err.code === 'JOIN_NOT_ON_LIST' ? 'We could not match you to the programme list' : undefined}>{err.errors[0]?.message ?? err.message} {['JOIN_NOT_ON_LIST', 'JOIN_CODE_ENDED', 'JOIN_PLACES_FULL', 'REGISTRATION_IN_USE'].includes(err.code) && <Link to="/join/verify">Go back and check the code</Link>}{err.code === 'SIGNUP_TOKEN_INVALID' && <Link to="/signin">Verify your number again</Link>}</Notice>}
        <div className="grow" />
        <div className="flow-foot"><button className="btn block" disabled={!valid || busy}>{busy ? 'Creating your account…' : 'Continue'}</button></div>
      </form>
    </FlowLayout>
  );
}

/* ================= J4  Guardian step (+ S1 same number as learner) ================= */
export function JoinGuardian() {
  const nav = useNavigate();
  const { draft, setDraft, signedIn } = useSession();
  const [num, setNum] = useState(draft.guardianMobile ?? '');
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  if (!draft.signupToken || !draft.profile) return <Navigate to="/join" replace />;

  const digits = (s: string) => s.replace(/\D/g, '').slice(-10);
  const same = !!draft.mobile && digits(num).length === 10 && digits(num) === digits(draft.mobile);
  const sameMsg = 'This is your own number. Enter your parent or guardian’s number.';

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const pr = draft.profile!;
    try {
      const r = await post('/learners/register', {
        signupToken: draft.signupToken, fullName: pr.fullName, dob: pr.dob, segment: pr.segment, goal: pr.goal, examDate: pr.examDate || undefined,
        hoursPerWeek: pr.hoursPerWeek, joinCode: draft.joinCode?.code, registrationNumber: draft.registrationNumber, guardianMobile: num,
      });
      signedIn(r);                                  // clears the draft…
      if (r.consent?.devLink) setDraft({ devLink: r.consent.devLink }); // …so keep only the dev link for the waiting screen
      nav('/join/waiting', { replace: true });
    } catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }

  return (
    <FlowLayout title="Guardian" back>
      <h1>Ask a parent or guardian</h1>
      <p className="sub">The law asks us to get a parent’s or guardian’s agreement before we keep the learning of anyone under 18.</p>
      <form onSubmit={send} noValidate style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        <Field label="Parent or guardian’s mobile number" error={same ? sameMsg : err?.field('guardianMobile') ?? (err && !err.errors.length ? err.message : undefined)}>
          <TextInput type="tel" inputMode="tel" placeholder="99490 22110" value={num} onChange={(e) => setNum(e.target.value)} invalid={same || !!err} autoFocus />
        </Field>
        <div className="panel"><h3>What happens</h3>
          <ul><li>They get an SMS or WhatsApp with a short note on what we keep and why.</li><li>They agree with their own code. It takes about a minute.</li><li>Until then we keep only your sign-in details.</li><li>The request stays open for 7 days.</li></ul></div>
        {err?.code === 'SIGNUP_TOKEN_INVALID' && <Notice tone="err">{err.message} <Link to="/signin">Verify again</Link></Notice>}
        <div className="grow" />
        <div className="flow-foot"><button className="btn block" disabled={busy || same || digits(num).length < 10}>{busy ? 'Sending…' : 'Send request'}</button></div>
      </form>
    </FlowLayout>
  );
}

/* ================= J5  Waiting for your guardian (+ S1 expired, S2 consent given) ================= */
type Consent = { status: 'not_required' | 'pending' | 'granted' | 'declined' | 'expired'; guardianMobileMasked?: string; requestedAt?: string; expiresAt?: string };
export function JoinWaiting() {
  const nav = useNavigate();
  const { user, loading, reload, draft, setDraft } = useSession();
  const [c, setC] = useState<Consent | null>(null);
  const [change, setChange] = useState(false);
  const [num, setNum] = useState('');
  const [err, setErr] = useState<ApiError | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [coolKey, setCoolKey] = useState(0);
  const cool = useCountdown(30, coolKey);

  useEffect(() => {
    if (!user) return;
    let live = true;
    const load = async () => { try { const r = await authed('GET', '/me/consent'); if (live) setC(r); } catch { /* keep last */ } };
    void load();
    const id = setInterval(load, 5000);
    return () => { live = false; clearInterval(id); };
  }, [user]);

  if (loading) return <FlowLayout brand><p className="muted">Loading…</p></FlowLayout>;
  if (!user) return <Navigate to="/signin" replace />;
  if (user.consentStatus === 'not_required') return <Navigate to="/app" replace />;

  async function resend(guardianMobile?: string) {
    setBusy(true); setErr(null); setNote(null);
    try {
      const r = await authed('POST', '/me/consent/resend', guardianMobile ? { guardianMobile } : {});
      if (r.devLink) setDraft({ devLink: r.devLink });
      setNote('We sent the request again.'); setChange(false); setCoolKey((k) => k + 1);
      setC((x) => ({ ...(x ?? { status: 'pending' }), status: 'pending', requestedAt: new Date().toISOString() }));
      await reload();
    } catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }

  const status = c?.status ?? (user.consentStatus === 'granted' ? 'granted' : 'pending');
  const when = c?.requestedAt ? new Date(c.requestedAt).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  const devTag: ReactNode = draft.devLink ? <p className="dev-tag">DEV ONLY · the guardian’s SMS link: <a href={draft.devLink.replace(/^https?:\/\/[^/]+/, '')}>{draft.devLink}</a></p> : null;

  if (status === 'granted') {
    return (
      <FlowLayout brand>
        <div className="big-state"><div className="ic good"><Icon name="check" size={36} /></div><h1>Your guardian agreed</h1><p>Thank you for waiting. Your baseline test is ready.</p></div>
        <div className="grow" /><div className="flow-foot"><button className="btn block" onClick={() => nav('/app', { replace: true })}>Start my baseline</button></div>
      </FlowLayout>
    );
  }

  return (
    <FlowLayout title="NEBRIQO">
      <h1>{status === 'expired' ? 'The request expired' : status === 'declined' ? 'Your guardian did not agree' : 'Waiting for your guardian'}</h1>
      <div className="summary-box"><Icon name="clock" size={34} className="big-clock" />
        <div><h2>{status === 'expired' ? 'No answer within 7 days' : `Request sent to ${c?.guardianMobileMasked ?? '…'}`}</h2><p>{status === 'pending' ? `${when ? `${when}, by ` : 'By '}SMS and WhatsApp` : status === 'declined' ? 'You can ask again, or use a different number.' : 'Send a new request to continue.'}</p></div></div>
      {status === 'pending' && <div className="panel"><h3>What happens next</h3><ul><li>When they agree, your baseline test opens straight away.</li><li>You do not need to keep this screen open. We will message you.</li></ul></div>}
      {note && <Notice tone="ok">{note}</Notice>}
      {err && <Notice tone="err">{err.field('guardianMobile') ?? err.message}</Notice>}
      {change ? (
        <form onSubmit={(e) => { e.preventDefault(); void resend(num); }}>
          <Field label="New parent or guardian’s mobile number"><TextInput type="tel" inputMode="tel" value={num} onChange={(e) => setNum(e.target.value)} autoFocus /></Field>
          <button className="btn small" disabled={busy || num.replace(/\D/g, '').length < 10}>Send request</button> <button type="button" className="link-btn" onClick={() => setChange(false)}>Cancel</button>
        </form>
      ) : (
        <div>
          <button className="btn outline small" disabled={busy || (status === 'pending' && cool > 0)} onClick={() => void resend()}>{status === 'pending' ? (cool > 0 ? `Send again in ${clock(cool)}` : 'Send again') : 'Send a new request'}</button>
          <button className="link-btn" style={{ marginLeft: 12 }} onClick={() => setChange(true)}>Change number</button>
        </div>
      )}
      {devTag}
      <div className="grow" />
      <div className="panel" style={{ marginBottom: 0 }}><p>While you wait, look at a sample lesson. Nothing you do here is saved.</p>
        <button className="btn outline block" style={{ marginTop: 12 }} onClick={() => setNote('Sample lessons arrive with the learning app, in the next phase.')}>Open a sample lesson</button></div>
    </FlowLayout>
  );
}
