import { JOURNEY_STEPS } from '@nebriqo/shared';
import { Icon } from './Icon';
import { cls } from './ui';

/** The six-step path. `at` is the step the learner is on (0-based); `note` labels that step (for example "Opens soon"). */
export function Journey({ at, dark = false, note = 'You are here', label }: { at: number; dark?: boolean; note?: string; label?: string }) {
  return (
    <nav aria-label={label ?? 'Your path on NEBRIQO'}>
      <ol className="m-0 grid list-none grid-cols-6 gap-1 p-0">
        {JOURNEY_STEPS.map((s, i) => {
          const done = i < at, here = i === at;
          return (
            <li key={s} className="flex flex-col items-center gap-1.5 text-center" aria-current={here ? 'step' : undefined}>
              <span
                className={cls(
                  'flex h-8 w-8 items-center justify-center rounded-full border-2 text-[13px] font-bold',
                  done && 'border-ok bg-ok text-white',
                  here && (dark ? 'border-violet-soft bg-violet text-white' : 'border-violet bg-violet text-white'),
                  !done && !here && (dark ? 'border-[#94A3B8] text-[#CBD5E1]' : 'border-[#64748B] bg-white text-[#475569]'),
                )}
              >
                {done ? <Icon name="check" size={15} strokeWidth={2.6} /> : i + 1}
                <span className="sr-only">{done ? ' (done)' : here ? ` (${note})` : ''}</span>
              </span>
              <span className={cls('text-[11px] leading-tight sm:text-[13px]', dark ? 'text-[#E2E8F0]' : here ? 'font-semibold text-ink' : 'text-slate')}>{s}</span>
              {here && <span aria-hidden="true" className={cls('text-[11px] font-bold', dark ? 'text-[#C4B5FD]' : 'text-violet')}>{note}</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
