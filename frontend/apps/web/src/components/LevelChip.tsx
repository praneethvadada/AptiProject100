import type { Level } from '@nebriqo/shared';
import { cls } from './ui';
import { Icon, type IconName } from './Icon';

/** How each learning level looks. Every one has a word and an icon as well as a colour, so nobody depends on colour alone. */
export type Look = { label: string; icon: IconName | null; chip: string; fill: string; stroke: string; text: string; dash?: string };
export const LOOK: Record<Level | 'locked', Look> = {
  locked: { label: 'Locked', icon: 'lock', chip: 'bg-[#F1F5F9] text-[#475569]', fill: '#F1F5F9', stroke: '#94A3B8', text: '#475569', dash: '4 3' },
  not_started: { label: 'Not started', icon: null, chip: 'bg-white text-ink border border-control', fill: '#FFFFFF', stroke: '#7C8BA1', text: '#172033' },
  learning: { label: 'Learning', icon: 'book', chip: 'bg-info-bg text-info', fill: '#EFF6FF', stroke: '#1D4ED8', text: '#1D4ED8' },
  practised: { label: 'Practised', icon: 'target', chip: 'bg-violet text-white', fill: '#5B36D1', stroke: '#4A28B8', text: '#FFFFFF' },
  mastered: { label: 'Mastered', icon: 'check', chip: 'bg-ok text-white', fill: '#0F766E', stroke: '#0B5E57', text: '#FFFFFF' },
  retained: { label: 'Retained', icon: 'star', chip: 'bg-amber text-ink', fill: '#F5B841', stroke: '#B45309', text: '#172033' },
};
export const lookOf = (t: { status: Level; locked?: boolean }) => LOOK[t.locked ? 'locked' : t.status];

export function LevelChip({ status, locked }: { status: Level; locked?: boolean }) {
  const l = lookOf({ status, locked });
  return (
    <span className={cls('inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold', l.chip)}>
      {l.icon && <Icon name={l.icon} size={13} strokeWidth={2.2} />}{l.label}
    </span>
  );
}
