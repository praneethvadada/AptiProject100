import { svc } from '../../lib/api';
import { useLoad } from '../../components/ui';

export const studio = svc('author-editing');
const content = svc('content');

export type ItemType = 'question' | 'misconception' | 'concept_note' | 'formula_card' | 'solved_example';
export const TYPE_LABEL: Record<ItemType, string> = { question: 'Question', misconception: 'Mistake', concept_note: 'Concept note', formula_card: 'Formula', solved_example: 'Solved example' };
export const isItemType = (t: string | null): t is ItemType => !!t && t in TYPE_LABEL;
export type Status = 'draft' | 'in_review' | 'sent_back' | 'approved' | 'rejected';
export type Flag = { code: string; message: string };
export type Mistake = { code: string; title: string; description: string; topicSlug: string };
export type Topic = { slug: string; code: string | null; name: string; trackCode: string };

export const KEYS = ['A', 'B', 'C', 'D', 'E'] as const;
/** Q1, Q2, ... Q10: topic codes in their natural order (the roadmap lists them week by week). */
export const byCode = <T extends { code: string | null }>(list: T[]) => [...list].sort((a, b) => (a.code ?? '~').localeCompare(b.code ?? '~', 'en', { numeric: true }));
export const LEVELS: Record<number, string> = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
export const STATUS_LABEL: Record<Status, string> = { draft: 'Draft', in_review: 'In review', sent_back: 'Sent back', approved: 'Approved', rejected: 'Rejected' };

export function StatusBadge({ status, version, publishedVersion }: { status: Status; version?: number; publishedVersion?: number | null }) {
  const cls = status === 'approved' ? 'on' : status === 'rejected' || status === 'sent_back' ? 'off' : status === 'in_review' ? 'role' : '';
  return (
    <span style={{ whiteSpace: 'nowrap' }}>
      <span className={`badge ${cls}`}>{STATUS_LABEL[status]}</span>
      {publishedVersion && status !== 'approved' ? <span className="sub"> · students see v{publishedVersion}</span> : version && version > 1 ? <span className="sub"> · v{version}</span> : null}
    </span>
  );
}

/** The roadmap's topics, for choosing and naming them. */
export function useTopics() {
  const { data, error, loading } = useLoad(async () => (await content.get('/roadmap')) as { tracks: { code: string; name: string }[]; topics: Topic[] }, []);
  const by = new Map((data?.topics ?? []).map((t) => [t.slug, t]));
  return { tracks: data?.tracks ?? [], topics: data?.topics ?? [], error, loading,
    label: (slug: string) => { const t = by.get(slug); return t ? `${t.code ?? ''} ${t.name}`.trim() : slug; } };
}

export function TopicSelect({ value, onChange, tracks, topics, all, id }: { value: string; onChange: (v: string) => void; tracks: { code: string; name: string }[]; topics: Topic[]; all?: string; id?: string }) {
  return (
    <select id={id} className="input" aria-label="Topic" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{all ?? 'Choose a topic'}</option>
      {tracks.map((t) => <optgroup key={t.code} label={t.name}>{byCode(topics.filter((x) => x.trackCode === t.code)).map((x) => <option key={x.slug} value={x.slug}>{x.code ? `${x.code} · ` : ''}{x.name}</option>)}</optgroup>)}
    </select>
  );
}
