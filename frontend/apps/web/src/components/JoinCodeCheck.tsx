'use client';
import { useState } from 'react';
import Link from 'next/link';
import { formatDateIST, type JoinCodePreview } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { Icon } from './Icon';
import { Banner, Button, Field } from './ui';

const TITLES: Record<string, string> = {
  join_code_not_found: 'We could not find that join code',
  join_code_ended: 'This join code has ended',
  seat_pool_full: 'All places in this batch are in use',
  already_joined: 'You are already in this batch',
  not_eligible: 'We could not match you to this programme’s list',
};

/** The API message often starts with the same words as the heading; say them once. */
function withoutTitle(message: string, title: string) {
  return message.toLowerCase().startsWith(title.toLowerCase()) ? message.slice(title.length).replace(/^[.:\s]+/, '') : message;
}

/**
 * J2: checks a join code and names the institution in full before the learner continues.
 * Every way a code can fail has its own message and a way forward.
 */
export function JoinCodeCheck({ initialCode = '', onConfirmed, onStartFree, confirmLabel = 'Continue', busy: outerBusy, outerError }: {
  initialCode?: string;
  onConfirmed: (p: JoinCodePreview, code: string, registrationNumber?: string) => void;
  onStartFree?: () => void;
  confirmLabel?: string;
  busy?: boolean;
  outerError?: ApiFailure | null;
}) {
  const [code, setCode] = useState(initialCode);
  const [reg, setReg] = useState('');
  const [preview, setPreview] = useState<JoinCodePreview | null>(null);
  const [needsReg, setNeedsReg] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [fieldError, setFieldError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const shown = outerError ?? error;

  async function check(e?: React.FormEvent) {
    e?.preventDefault();
    if (code.trim().length < 4) { setFieldError('Enter the code your institution gave you, like NEB-VJA-27B.'); return; }
    if (needsReg && !reg.trim()) { setFieldError(undefined); setError(null); setPreview(null); return; }
    setBusy(true); setError(null); setFieldError(undefined); setPreview(null);
    try {
      const p = await api<JoinCodePreview>('/v1/join/preview', { body: { code, registrationNumber: reg.trim() || undefined } });
      if (p.needsRegistrationNumber && !reg.trim()) setNeedsReg(true);
      else setPreview(p);
    } catch (err) {
      if (err instanceof ApiFailure) setError(err);
    } finally { setBusy(false); }
  }

  const action = (c: string) =>
    c === 'seat_pool_full' && onStartFree ? <Button variant="secondary" onClick={onStartFree}>Start on the free plan</Button>
    : c === 'already_joined' ? <Link href="/home" className="inline-flex min-h-11 items-center font-semibold text-violet">Go to my home</Link>
    : undefined;

  return (
    <form className="flex flex-col gap-4" onSubmit={check} noValidate>
      <Field id="join-code" label="Join code" hint="Codes look like NEB-VJA-27B." autoCapitalize="characters" autoComplete="off" spellCheck={false}
        value={code} onChange={(e) => { setCode(e.target.value); setPreview(null); setError(null); setNeedsReg(false); }} error={fieldError} />
      {needsReg && (
        <Field id="reg-no" label="Registration number" hint="As you gave it to the programme." autoComplete="off" value={reg}
          onChange={(e) => { setReg(e.target.value); setPreview(null); setError(null); }} autoFocus />
      )}
      {shown && shown.status !== 0 && TITLES[shown.code] ? (
        <Banner kind={shown.code === 'already_joined' ? 'info' : 'err'} title={TITLES[shown.code]!} action={action(shown.code)}>{withoutTitle(shown.message, TITLES[shown.code]!)}</Banner>
      ) : shown ? <Banner kind="err" title="Something went wrong">{shown.message}</Banner> : null}
      {preview ? (
        <>
          <div className="rounded-xl border-[1.5px] border-violet bg-lav p-4" role="status">
            <p className="m-0 flex items-center gap-2 text-[17px] font-bold text-ink"><Icon name="check" size={20} className="text-ok" />{preview.institutionName}, {preview.cohortName}</p>
            <p className="m-0 mt-1 text-[15px] text-ink">
              This code gives you a place{preview.programmeName ? ` for the ${preview.programmeName} programme` : ''}{preview.placeEndsAt ? `, until ${formatDateIST(preview.placeEndsAt)}` : ''}. {preview.institutionName} will see the learning you do while your place is active.
            </p>
          </div>
          <Button full loading={outerBusy} onClick={() => onConfirmed(preview, code, reg.trim() || undefined)}>{confirmLabel}</Button>
        </>
      ) : (
        <Button type="submit" full variant={needsReg && !reg ? 'secondary' : 'primary'} loading={busy}>Check code</Button>
      )}
      {!preview && !shown && onStartFree && (
        <Banner kind="info" title="No code yet?" action={<Button variant="secondary" onClick={onStartFree}>Start on the free plan</Button>}>
          You can start now and add the code later; your progress carries over.
        </Banner>
      )}
    </form>
  );
}
