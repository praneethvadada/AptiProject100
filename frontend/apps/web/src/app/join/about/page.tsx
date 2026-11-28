'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ageOn, CATEGORY_LABEL, GOALS, HOURS_OPTIONS, hoursHint, LEARNER_CATEGORIES,
  type JoinCodePreview, type LearnerCategory, type Me, type OnboardingResponse,
} from '@nebriqo/shared';
import { FlowShell } from '@/components/FlowShell';
import { Icon } from '@/components/Icon';
import { Banner, Button, Field, PillChoice } from '@/components/ui';
import { api, ApiFailure, newKey } from '@/lib/api';
import { readJoin, writeJoin, clearJoin } from '@/lib/join-state';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const selectCls = 'min-h-12 w-full rounded-[10px] border-[1.5px] bg-white px-3 text-base text-ink';

/** J3 "About you". Batch learners get their goal and pace from the batch (J3-S1); learners under 18 go to the guardian step (J3-S2). */
export default function AboutYou() {
  const router = useRouter();
  const key = useRef(newKey());
  const [ready, setReady] = useState(false);
  const [preview, setPreview] = useState<JoinCodePreview | null>(null);
  const [code, setCode] = useState<string | undefined>();
  const [reg, setReg] = useState<string | undefined>();
  const [path, setPath] = useState<'own' | 'code'>('own');
  const [name, setName] = useState('');
  const [dob, setDob] = useState({ d: '', m: '', y: '' });
  const [category, setCategory] = useState<LearnerCategory | ''>('');
  const [goalId, setGoalId] = useState('');
  const [institution, setInstitution] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [hours, setHours] = useState<string>('5');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [typedCode, setTypedCode] = useState('');
  const [typedReg, setTypedReg] = useState('');
  const [askCode, setAskCode] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const errorSummary = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = 'About you · NEBRIQO';
    const j = readJoin();
    setPreview(j.path === 'code' ? j.preview ?? null : null);
    setCode(j.path === 'code' ? j.code : undefined);
    setReg(j.registrationNumber);
    setPath(j.path === 'code' && j.preview ? 'code' : 'own');
    if (j.category) setCategory(j.category);
    fetch('/v1/me').then(async (r) => {
      if (!r.ok) return router.replace('/join');
      const me: Me = await r.json();
      if (me.onboarded) return router.replace('/home');
      if (me.displayName) setName(me.displayName);
      setReady(true);
    }).catch(() => setReady(true));
  }, [router]);

  const now = new Date();
  const years = useMemo(() => Array.from({ length: 71 }, (_, i) => now.getFullYear() - 10 - i), []); // eslint-disable-line react-hooks/exhaustive-deps
  const dobIso = dob.d && dob.m && dob.y ? `${dob.y}-${dob.m.padStart(2, '0')}-${dob.d.padStart(2, '0')}` : '';
  const age = dobIso ? ageOn(new Date(`${dobIso}T00:00:00Z`)) : null;
  const under18 = age !== null && age < 18;
  const goals = GOALS.filter((g) => g.category === category);
  const batch = path === 'code' && preview;

  useEffect(() => { if (goalId && !goals.some((g) => g.id === goalId)) setGoalId(''); }, [category]); // eslint-disable-line react-hooks/exhaustive-deps

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = 'Enter your name as you want it shown.';
    if (!dobIso) e.dateOfBirth = 'Enter your date of birth.';
    else if (Number.isNaN(new Date(`${dobIso}T00:00:00Z`).getTime()) || new Date(`${dobIso}T00:00:00Z`).getUTCDate() !== Number(dob.d)) e.dateOfBirth = 'That date does not exist. Check the day and month.';
    if (!category) e.category = 'Choose what describes you best.';
    if (!batch && !goalId) e.goalId = 'Choose a goal.';
    return e;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setFailure(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) { requestAnimationFrame(() => errorSummary.current?.focus()); return; }
    setBusy(true);
    try {
      const r = await api<OnboardingResponse>('/v1/onboarding', {
        headers: { 'Idempotency-Key': key.current },
        body: {
          name: name.trim(), dateOfBirth: dobIso, category,
          goalId: batch ? undefined : goalId,
          institutionText: !batch && institution.trim() ? institution.trim() : undefined,
          targetDate: !batch && targetDate ? targetDate : undefined,
          hoursPerWeek: batch ? undefined : Number(hours),
          joinCode: batch ? code : typedCode.trim() || undefined,
          registrationNumber: batch ? reg : typedReg.trim() || undefined,
        },
      });
      if (r.next === 'guardian') { router.replace('/join/guardian'); return; }
      clearJoin();
      router.replace(r.joined ? '/home?welcome=joined' : '/home?welcome=1');
      router.refresh();
    } catch (err) {
      key.current = newKey();
      if (err instanceof ApiFailure && err.code === 'validation_failed' && err.body.details?.fields) {
        const fields = err.body.details.fields as Record<string, string>;
        setErrors(fields);
        if (!batch && (fields.joinCode || fields.registrationNumber)) setAskCode(true);
        requestAnimationFrame(() => errorSummary.current?.focus());
      } else if (err instanceof ApiFailure) setFailure(err);
    } finally { setBusy(false); }
  }

  const startFree = () => { writeJoin({ path: 'own', code: undefined, preview: undefined }); setPath('own'); setPreview(null); setCode(undefined); setFailure(null); };
  const errorList = Object.entries(errors);

  return (
    <FlowShell title="Join NEBRIQO" back={`/join/verify?path=${path}`}>
      {!ready ? <div className="skeleton h-80" role="status" aria-label="Loading" /> : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <h1 className="m-0 text-[22px] font-bold">About you</h1>
          {path === 'own' && <Banner kind="ok" title="Mobile number checked">You are joining on your own. You start on the free plan and can add a join code later from your account.</Banner>}

          {errorList.length > 1 && (
            <div ref={errorSummary} tabIndex={-1} role="alert" className="rounded-xl border border-[#FBCFE8] bg-err-bg p-4">
              <p className="m-0 mb-1 font-semibold text-err">Please check {errorList.length} things</p>
              <ul className="m-0 list-disc pl-5 text-[15px]">{errorList.map(([k, v]) => <li key={k}><a href={`#${k === 'dateOfBirth' ? 'dob-d' : k}`} className="text-ink">{v}</a></li>)}</ul>
            </div>
          )}
          {errorList.length === 1 && <div ref={errorSummary} tabIndex={-1} className="sr-only" role="alert">{errorList[0]![1]}</div>}

          <Field id="name" label="Name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} hint="As you want it shown to you and your trainer." />

          <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
            <legend className="mb-1.5 p-0 text-sm font-semibold">Date of birth</legend>
            <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
              <label className="flex flex-col gap-1 text-[13px] text-slate">Day
                <select id="dob-d" className={`${selectCls} ${errors.dateOfBirth ? 'border-err' : 'border-control'}`} value={dob.d} onChange={(e) => setDob({ ...dob, d: e.target.value })} autoComplete="bday-day">
                  <option value="">Day</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={String(i + 1)}>{i + 1}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[13px] text-slate">Month
                <select className={`${selectCls} ${errors.dateOfBirth ? 'border-err' : 'border-control'}`} value={dob.m} onChange={(e) => setDob({ ...dob, m: e.target.value })} autoComplete="bday-month">
                  <option value="">Month</option>{MONTHS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[13px] text-slate">Year
                <select className={`${selectCls} ${errors.dateOfBirth ? 'border-err' : 'border-control'}`} value={dob.y} onChange={(e) => setDob({ ...dob, y: e.target.value })} autoComplete="bday-year">
                  <option value="">Year</option>{years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
                </select>
              </label>
            </div>
            {errors.dateOfBirth && <p className="m-0 flex items-center gap-1.5 text-[13px] font-medium text-err"><Icon name="alert" size={14} />{errors.dateOfBirth}</p>}
          </fieldset>

          <PillChoice name="category" legend="I am" value={category} onChange={setCategory} error={errors.category}
            options={LEARNER_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))} />

          {batch ? (
            <div className="rounded-xl border border-line bg-lav p-4">
              <p className="m-0 font-semibold">Goal: {preview.goal?.name ?? 'set by your batch'}</p>
              <p className="m-0 mt-1 text-[15px] text-ink">Set by {preview.cohortName}, {preview.institutionName}.{preview.goal ? ` ${preview.goal.weeks} weeks, ${preview.goal.hoursPerWeek} hours a week.` : ''}</p>
            </div>
          ) : (
            <>
              {category && <PillChoice name="goalId" legend="Goal" value={goalId} onChange={setGoalId} error={errors.goalId} options={goals.map((g) => ({ value: g.id, label: g.name }))} />}
              {(category === 'school' || category === 'college') && (
                <Field id="institution" label={category === 'school' ? 'School name (optional)' : 'College name (optional)'} hint="Write the full name." value={institution} onChange={(e) => setInstitution(e.target.value)} />
              )}
              {category && (
                <Field id="targetDate" type="date" label={category === 'competitive' || category === 'school' ? 'Exam date (optional)' : 'When do you want to be ready? (optional)'}
                  min={new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)} value={targetDate} onChange={(e) => setTargetDate(e.target.value)} error={errors.targetDate}
                  hint="Your plan is paced to reach every topic by then." />
              )}
              <div className="flex flex-col gap-1.5">
                <PillChoice name="hours" legend="Hours a week" value={hours} onChange={setHours} options={HOURS_OPTIONS.map((h) => ({ value: String(h), label: `${h} hours` }))} />
                <p className="m-0 text-[13px] text-slate">{hoursHint(Number(hours))}</p>
              </div>
            </>
          )}

          {!batch && askCode && (
            <>
              <Field id="joinCode" label="Join code" autoCapitalize="characters" autoComplete="off" value={typedCode} onChange={(e) => setTypedCode(e.target.value)} error={errors.joinCode} hint="From your college. It looks like NEB-VJA-27." />
              <Field id="registrationNumber" label="Roll or registration number" autoCapitalize="characters" autoComplete="off" value={typedReg} onChange={(e) => setTypedReg(e.target.value)} error={errors.registrationNumber} hint="As on your college’s list." />
            </>
          )}

          {under18 && (
            <Banner kind="info" title="You are under 18">A parent or guardian needs to agree before we keep your learning. It takes them about a minute.</Banner>
          )}
          {failure && (
            <Banner kind="err" title={failure.code === 'seat_pool_full' ? 'All places in this batch are in use' : 'We could not finish joining'}
              action={failure.code === 'seat_pool_full' ? <Button variant="secondary" onClick={startFree}>Start on the free plan</Button> : undefined}>
              {failure.message}
            </Banner>
          )}
          <Button type="submit" full loading={busy}>{under18 ? 'Continue to guardian step' : 'Continue'}</Button>
        </form>
      )}
    </FlowShell>
  );
}
