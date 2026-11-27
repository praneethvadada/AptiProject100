// The trainer's tests (R-20; AS-01, AS-03): what the assessment service sends, and how it is said on screen.
import { svc } from '../../../lib/api';

export const tests = svc('assessment');

export type TestType = 'topic' | 'check' | 'full_mock' | 'company_mock' | 'final';
export const TYPES: { value: TestType; label: string; about: string }[] = [
  { value: 'topic', label: 'Topic test', about: 'A short test of one topic. Students can take it at any time once it is published.' },
  { value: 'check', label: 'Progress check', about: 'Covers the topics taught by week 4, 7 or 10.' },
  { value: 'company_mock', label: 'Company mock', about: 'Sections, question numbers and time as in the company pattern set by the administrator.' },
  { value: 'full_mock', label: 'Full mock', about: 'All five areas, each section with its own time, as in the baseline.' },
  { value: 'final', label: 'Final test', about: 'A parallel form of each student’s own baseline, to measure what they have gained.' },
];
export const typeLabel = (t: TestType) => TYPES.find((x) => x.value === t)?.label ?? t;
export const LEVELS: Record<number, string> = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
export const NEGATIVE = [{ value: 0, label: 'No marks off' }, { value: 0.25, label: '¼ mark off' }, { value: 0.333, label: '⅓ mark off' }, { value: 0.5, label: '½ mark off' }, { value: 1, label: '1 mark off' }];
export const negativeLabel = (n: number) => NEGATIVE.find((x) => Math.abs(x.value - n) < 0.002)?.label ?? `${n} mark off`;
const AREAS: Record<string, string> = { foundations: 'Foundations', quant: 'Quantitative', logical: 'Logical and non-verbal', verbal: 'Verbal', di: 'Data interpretation' };

export type Summary = { id: string; type: TestType; title: string; status: 'draft' | 'published' | 'archived'; timing: 'total' | 'sections'; minutes: number; negative: number; questions: number; mine: boolean; canChange: boolean; openings?: number };
export type Levels = { 1?: number; 2?: number; 3?: number } | null;
export type Section = { name: string; questions: number; minutes: number | null; levels: Levels; topics: { slug: string; name: string }[] };
export type Gap = { name?: string; level?: number | null; missing?: number | unknown[]; section?: string | number; topic?: string; baseline?: boolean };
export type Detail = Summary & { sections: Section[]; plan: { section: number; topic: string; name: string; level: number; questions: number }[]; ready: boolean; gaps: Gap[] };
export type Options = { checkWeeks: number[]; defaults: { topicQuestions: number; checkQuestions: number; checkMinutes: number; fullMockFactor: number };
  companies: { code: string; name: string; secondsPerQuestion: number; sections: { name: string; questions: number }[] }[];
  topics: { slug: string; code: string | null; name: string; trackCode: string; week: number; questions: { 1: number; 2: number; 3: number; samples: number } }[] };
export type Opening = { id: string; batchId: string | null; opensAt: string; closesAt: string | null; attempts: number; withdrawnAt: string | null };
export type Batch = { id: string; name: string; collegeName: string };

/** What stops a draft being published, one line each. */
export function gapText(g: Gap): string {
  if (g.baseline) return 'There are not enough questions for the baseline itself.';
  if (typeof g.missing === 'number') return `${g.name}: ${g.missing} more ${g.level ? `${LEVELS[g.level]!.toLowerCase()} ` : ''}question${g.missing === 1 ? '' : 's'} needed.`;
  return `${AREAS[String(g.section)] ?? g.section}, ${LEVELS[g.level ?? 2]!.toLowerCase()}: another question${g.topic ? ` for ${g.topic}` : ' set'} is needed.`;
}

/** India time, as students see it. */
export const dateTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function openingState(o: Opening, now = Date.now()): { label: string; tone: string } {
  if (o.withdrawnAt) return { label: 'Withdrawn', tone: '' };
  if (Date.parse(o.opensAt) > now) return { label: 'Upcoming', tone: 'role' };
  if (o.closesAt && Date.parse(o.closesAt) <= now) return { label: 'Closed', tone: '' };
  return { label: 'Open', tone: 'on' };
}

/**
 * A time for a date-and-time box: this computer's local time, `minutes` from now, on a five-minute step. `down` steps
 * back, so that "starts now" is already open; the default steps forward.
 */
export function boxTime(minutes: number, step: 'down' | 'up' = 'up'): string {
  const d = new Date(Math[step === 'down' ? 'floor' : 'ceil']((Date.now() + minutes * 60_000) / 300_000) * 300_000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}
