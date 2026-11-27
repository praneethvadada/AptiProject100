'use client';
import { useEffect, useRef } from 'react';
import { cls } from './ui';

/**
 * Pasting a code with spaces or dashes works: only the digits are kept.
 * One real input (so phones can fill the code from the SMS), drawn as six boxes.
 * Calls onComplete when six digits are in.
 */
export function OtpInput({ value, onChange, onComplete, error, disabled, label = '6-digit code', describedBy, autoComplete = 'one-time-code' }: { value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; error?: boolean; disabled?: boolean; label?: string; describedBy?: string; autoComplete?: 'one-time-code' | 'off' }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="relative w-full max-w-[360px]">
      <label htmlFor="otp" className="sr-only">{label}</label>
      <input
        ref={ref}
        id="otp"
        inputMode="numeric"
        autoComplete={autoComplete}
        pattern="[0-9]*"
        value={value}
        disabled={disabled}
        aria-invalid={error || undefined}
        aria-describedby={describedBy}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6);
          onChange(v);
          if (v.length === 6) onComplete?.(v);
        }}
        className="peer absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
      />
      <div aria-hidden="true" className="grid grid-cols-6 gap-2 rounded-xl peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-violet">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={cls('flex h-14 items-center justify-center rounded-[10px] border-[1.5px] bg-white text-2xl font-semibold', error ? 'border-err' : i === value.length ? 'border-violet' : 'border-control')}>
            {value[i] ?? ''}
          </span>
        ))}
      </div>
    </div>
  );
}
