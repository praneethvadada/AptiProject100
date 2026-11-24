import { useEffect, useRef, type ReactNode, type InputHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';

/* ---------- Icons (stroke icons, inherit colour) ---------- */
const P: Record<string, ReactNode> = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><path d="M15.5 4.7a3.5 3.5 0 0 1 0 6.6M18 14.3c2 .7 3.5 2.5 3.5 5.7" /></>,
  flag: <path d="M5 21V4h13l-2.5 4.5L18 13H5" />,
  shield: <path d="M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6L12 3Z" />,
  square: <path d="M5 4h14v13l-4 3H5V4Z" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  back: <path d="M19 12H5m6-6-6 6 6 6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
  alert: <><path d="M12 3.5 2.5 20h19L12 3.5Z" /><path d="M12 10v4.5M12 17.5v.1" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.1" /></>,
  x: <><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6m0-6-6 6" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  bell: <><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15L6 17Z" /><path d="M10 21a2 2 0 0 0 4 0" /></>,
  home: <><path d="M3.5 11 12 4l8.5 7" /><path d="M6 10v10h12V10" /><path d="M10 20v-5h4v5" /></>,
  star: <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8L12 3.5Z" />,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" /></>,
  tests: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 3v3h6V3M9 11h6M9 15h6" /></>,
  chart: <path d="M4 20h16M7 20v-7M12 20V6M17 20v-10" />,
  bolt: <path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" />,
};
export function Icon({ name, size = 24, className }: { name: keyof typeof P; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name]}
    </svg>
  );
}

/* ---------- Brand ---------- */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M7 25 16 7l9 18" fill="none" stroke="#5a35d0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="7" cy="25" r="3.2" fill="#5a35d0" /><circle cx="16" cy="7" r="3.2" fill="#2dd4bf" /><circle cx="25" cy="25" r="3.2" fill="#f5b83d" />
    </svg>
  );
}
export const Logo = ({ to = '/' }: { to?: string }) => (
  <Link to={to} className="logo" aria-label="NEBRIQO home"><LogoMark /> NEBRIQO</Link>
);
/** Placeholder roundel: swap for the real CCC badge artwork when you have the file. */
export function CccBadge({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="CCC">
      <circle cx="20" cy="20" r="18.5" fill="#f4f4f6" stroke="#c9cbd6" /><circle cx="20" cy="20" r="14" fill="none" stroke="#9a9db0" strokeDasharray="2 2" />
      <text x="20" y="24" textAnchor="middle" fontFamily="Sora Variable, sans-serif" fontWeight="800" fontSize="10" fill="#1b1d2a">CCC</text>
    </svg>
  );
}

/* ---------- Form pieces ---------- */
type FieldProps = { label: string; hint?: string; error?: string; children: ReactNode };
export const Field = ({ label, hint, error, children }: FieldProps) => (
  <label className="field">
    <span className="label">{label}</span>
    {children}
    {error ? <span className="err" role="alert">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
  </label>
);

export const TextInput = ({ invalid, ...p }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) => (
  <input {...p} className={`input${invalid ? ' invalid' : ''}`} aria-invalid={invalid || undefined} />
);

export function Chips<T extends string>({ options, value, onChange, disabled, dark }: { options: { value: T; label: string }[]; value?: T; onChange: (v: T) => void; disabled?: boolean; dark?: boolean }) {
  return (
    <div className={`chips${dark ? ' dark' : ''}`} role="group">
      {options.map((o) => (
        <button key={o.value} type="button" className="chip" aria-pressed={value === o.value} disabled={disabled} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Six single-digit boxes. Handles typing (even very fast), backspace, arrows, paste and SMS autofill. */
export function OtpInput({ value, onChange, onComplete, invalid, disabled, autoFocus }: { value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; invalid?: boolean; disabled?: boolean; autoFocus?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const latest = useRef(value);          // newest value, updated synchronously so rapid keystrokes never see a stale one
  latest.current = value;
  useEffect(() => { if (autoFocus) refs.current[0]?.focus(); }, [autoFocus]);

  const set = (next: string) => {
    latest.current = next;
    onChange(next);
    if (next.length === 6) onComplete?.(next);
  };
  const fill = (from: number, digits: string) => {
    const cur = latest.current;
    const next = (cur.slice(0, from) + digits).slice(0, 6) + (cur.length > from + digits.length ? cur.slice(from + digits.length) : '');
    set(next.slice(0, 6));
    refs.current[Math.min(from + digits.length, 5)]?.focus();
  };
  return (
    <div className={`otp${invalid ? ' invalid' : ''}`} role="group" aria-label="6-digit code">
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={i} ref={(el) => { refs.current[i] = el; }} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1}`} disabled={disabled} value={value[i] ?? ''}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '');
            if (!digits) return;
            // one new digit (maybe typed over an old one) vs. several at once (autofill / fast typing)
            fill(i, digits.length > 2 ? digits : digits.slice(-1));
          }}
          onKeyDown={(e) => {
            const cur = latest.current;
            if (e.key === 'Backspace') {
              e.preventDefault();
              const at = cur[i] ? i : Math.max(i - 1, 0);
              set(cur.slice(0, at) + cur.slice(at + 1));
              refs.current[at]?.focus();
            } else if (e.key === 'ArrowLeft') refs.current[i - 1]?.focus();
            else if (e.key === 'ArrowRight') refs.current[i + 1]?.focus();
          }}
          onPaste={(e) => {
            const t = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
            if (!t) return;
            e.preventDefault();
            fill(0, t);
          }}
        />
      ))}
    </div>
  );
}

export function Notice({ tone = 'info', title, children, icon }: { tone?: 'ok' | 'warn' | 'err' | 'info'; title?: string; children?: ReactNode; icon?: keyof typeof P }) {
  const ic = icon ?? (tone === 'ok' ? 'check' : tone === 'info' ? 'info' : 'alert');
  return (
    <div className={`notice ${tone}`} role={tone === 'err' || tone === 'warn' ? 'alert' : 'status'}>
      <Icon name={ic} className="ic" />
      <div>{title && <strong>{title}</strong>}{children}</div>
    </div>
  );
}

export const DevOtp = ({ code }: { code?: string }) =>
  code ? <p className="dev-tag">DEV ONLY · no SMS provider is connected yet. Your code is <b>{code}</b></p> : null;

/** "Resend in 0:24" countdown. */
export function useCountdown(seconds: number, restartKey: unknown) {
  const ref = useRef<number>(0);
  const [, force] = useStateTick();
  useEffect(() => {
    ref.current = Date.now() + seconds * 1000;
    force();
    const id = setInterval(force, 1000);
    return () => clearInterval(id);
  }, [seconds, restartKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return Math.max(0, Math.ceil((ref.current - Date.now()) / 1000));
}
import { useState } from 'react';
function useStateTick(): [number, () => void] {
  const [n, setN] = useState(0);
  return [n, () => setN((x) => x + 1)];
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Friendly 98480 12345 from +919848012345 */
export const prettyMobile = (raw: string) => {
  const d = raw.replace(/\D/g, '').slice(-10);
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : raw;
};

/* ---------- Learner helpers ---------- */
export type Status = 'not_started' | 'learning' | 'practised' | 'mastered' | 'retained';
export const STATUS: Record<Status | 'locked', { label: string; cls: string }> = {
  not_started: { label: 'Not started', cls: 'grey' },
  learning: { label: 'Learning', cls: 'blue' },
  practised: { label: 'Practised', cls: 'purple' },
  mastered: { label: 'Mastered', cls: 'green' },
  retained: { label: 'Retained', cls: 'amber' },
  locked: { label: 'Locked', cls: 'locked' },
};
/** Status chip: a dot (or tick / lock) and a label, so colour is never the only signal. */
export function StatusPill({ status, locked, name, big }: { status: Status; locked?: boolean; name?: string; big?: boolean }) {
  const k = locked ? 'locked' : status;
  const m = STATUS[k];
  return (
    <span className={`pill ${m.cls}${big ? ' big' : ''}`}>
      {k === 'locked' ? <Icon name="lock" size={15} /> : k === 'mastered' || k === 'retained' ? <Icon name="check" size={15} /> : <i className="dot" />}
      {name ?? m.label}
    </span>
  );
}

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, set] = useState<{ data?: T; error?: unknown; loading: boolean }>({ loading: true });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    set((s) => ({ ...s, loading: true }));
    fn().then((data) => live && set({ data, loading: false })).catch((error) => live && set({ error, loading: false }));
    return () => { live = false; };
  }, [...deps, n]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload: () => setN((x) => x + 1) };
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.round(s) % 60)).padStart(2, '0')}`;

/** Decorative star-map drawing used on the home hero and the sign-in side panel. */
export function Constellation() {
  const pts: [number, number, string][] = [[40, 215, '#9aa3b8'], [140, 130, '#5aa0ff'], [230, 170, '#a98bff'], [300, 85, '#2dd4bf'], [370, 25, '#5aa0ff'], [455, 130, '#a98bff'], [490, 40, '#f5b83d'], [525, 188, '#9aa3b8']];
  const lines = [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [5, 6], [5, 7]];
  return (
    <svg className="constellation" focusable="false" viewBox="0 0 560 250" aria-hidden="true">
      {lines.map(([a, b], i) => <line key={i} x1={pts[a][0]} y1={pts[a][1]} x2={pts[b][0]} y2={pts[b][1]} stroke="#3a3f8f" strokeWidth="2" />)}
      {pts.map(([x, y, c], i) => <circle key={i} cx={x} cy={y} r={i === 6 ? 11 : 8} fill={c} />)}
    </svg>
  );
}

