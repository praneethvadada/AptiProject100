import Link from 'next/link';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'on-dark';
const base = 'inline-flex items-center justify-center gap-2 min-h-11 rounded-[10px] px-5 py-3 text-base font-semibold no-underline transition-colors disabled:cursor-not-allowed';
const variants: Record<Variant, string> = {
  primary: 'bg-violet text-white border border-violet hover:bg-violet-dark disabled:bg-line disabled:border-line disabled:text-[#475569]',
  secondary: 'bg-white text-violet border-[1.5px] border-violet hover:bg-lav disabled:text-[#475569] disabled:border-line',
  ghost: 'bg-transparent text-violet border border-transparent hover:bg-lav px-3',
  danger: 'bg-white text-err border-[1.5px] border-err hover:bg-err-bg',
  'on-dark': 'bg-white text-violet border border-white hover:bg-lav',
};
export function cls(...xs: (string | false | null | undefined)[]) { return xs.filter(Boolean).join(' '); }

/** `fullPage` loads the address as a new page instead of switching inside the app. */
export function ButtonLink({ href, variant = 'primary', full, icon, children, className, fullPage, ...rest }: { href: string; variant?: Variant; full?: boolean; icon?: IconName; children: ReactNode; className?: string; prefetch?: boolean; fullPage?: boolean }) {
  const look = cls(base, variants[variant], full && 'w-full', className);
  if (fullPage) return <a href={href} className={look}>{icon && <Icon name={icon} size={18} />}{children}</a>;
  return (
    <Link href={href} className={look} {...rest}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </Link>
  );
}

export function Button({ variant = 'primary', full, loading, icon, children, className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; full?: boolean; loading?: boolean; icon?: IconName }) {
  return (
    <button type={type} className={cls(base, variants[variant], full && 'w-full', className)} aria-busy={loading || undefined} disabled={rest.disabled || loading} {...rest}>
      {loading ? <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" /> : icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

type BannerKind = 'info' | 'ok' | 'warn' | 'err' | 'off';
const bannerStyle: Record<BannerKind, { box: string; icon: IconName; fg: string }> = {
  info: { box: 'bg-info-bg border-[#BFDBFE]', icon: 'info', fg: 'text-info' },
  ok: { box: 'bg-ok-bg border-[#A7F3D0]', icon: 'check', fg: 'text-ok' },
  warn: { box: 'bg-warn-bg border-[#FDE68A]', icon: 'clock', fg: 'text-warn' },
  err: { box: 'bg-err-bg border-[#FBCFE8]', icon: 'alert', fg: 'text-err' },
  off: { box: 'bg-[#F1F5F9] border-line', icon: 'wifioff', fg: 'text-slate' },
};
/** A message box. Errors are announced to screen readers straight away; other kinds politely. */
export function Banner({ kind, title, children, action, className }: { kind: BannerKind; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  const s = bannerStyle[kind];
  return (
    <div role={kind === 'err' ? 'alert' : 'status'} className={cls('flex gap-3 rounded-xl border p-4', s.box, className)}>
      <span className={cls('mt-0.5', s.fg)}><Icon name={s.icon} size={20} /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className={cls('m-0 font-semibold', s.fg)}>{title}</p>
        {children && <div className="text-[15px] text-ink">{children}</div>}
        {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}

export function Field({ id, label, hint, error, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; hint?: string; error?: string }) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cls('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
      <input
        id={id}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className={cls('min-h-12 w-full rounded-[10px] border-[1.5px] bg-white px-3.5 text-base text-ink placeholder:text-[#64748B]', error ? 'border-err' : 'border-control')}
        {...rest}
      />
      {hint && <p id={`${id}-hint`} className="m-0 text-[13px] text-slate">{hint}</p>}
      {error && <p id={`${id}-error`} className="m-0 flex items-center gap-1.5 text-[13px] font-medium text-err"><Icon name="alert" size={14} />{error}</p>}
    </div>
  );
}

/** A group of choices drawn as pills; real radio buttons underneath, so keyboards and screen readers work as expected. */
export function PillChoice<T extends string>({ name, legend, options, value, onChange, error }: { name: string; legend: string; options: { value: T; label: string }[]; value: T | ''; onChange: (v: T) => void; error?: string }) {
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="mb-1.5 p-0 text-sm font-semibold text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value} className={cls('inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border-[1.5px] px-3.5 text-[15px] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-violet has-[:focus-visible]:outline-offset-2', value === o.value ? 'border-violet bg-lav font-semibold text-violet' : 'border-control bg-white text-ink')}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
      {error && <p id={`${name}-error`} className="m-0 flex items-center gap-1.5 text-[13px] font-medium text-err"><Icon name="alert" size={14} />{error}</p>}
    </fieldset>
  );
}

export function Card({ children, className, as: As = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'section' | 'article' }) {
  return <As className={cls('card p-4 sm:p-5', className)}>{children}</As>;
}

export function Muted({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cls('m-0 text-[15px] text-slate', className)}>{children}</p>;
}

/** Learning states always show a word and an icon as well as colour. */
const chipStyles = {
  new: 'bg-[#F1F5F9] text-[#475569]',
  reading: 'bg-info-bg text-info',
  done: 'bg-ok-bg text-ok',
  prep: 'bg-warn-bg text-warn',
  wait: 'bg-[#F1F5F9] text-[#475569]',
} as const;
export function Chip({ kind, children }: { kind: keyof typeof chipStyles; children: ReactNode }) {
  const icon: IconName | null = kind === 'done' ? 'check' : kind === 'prep' ? 'clock' : kind === 'wait' ? 'lock' : kind === 'reading' ? 'book' : null;
  return (
    <span className={cls('inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold', chipStyles[kind])}>
      {icon && <Icon name={icon} size={13} strokeWidth={2.2} />}
      {children}
    </span>
  );
}

/** "What happens" box used before anything that cannot be undone or that changes access. */
export function WhatHappens({ title = 'What happens', items }: { title?: string; items: string[] }) {
  return (
    <div className="rounded-xl border border-line bg-[#F8FAFC] p-4">
      <p className="m-0 mb-2 font-semibold">{title}</p>
      <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-[15px] text-ink">{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </div>
  );
}
