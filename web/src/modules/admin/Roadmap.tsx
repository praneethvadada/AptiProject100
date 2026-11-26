import { useMemo, useState, type FormEvent } from 'react';
import { ApiError, svc } from '../../lib/api';
import { Field, Notice, TextInput, useLoad } from '../../components/ui';
import { Confirm, Loading, Modal, PageHead, Problem, useToast } from '../../shell/kit';

const content = svc('content');

type Topic = {
  slug: string; code: string | null; name: string; trackCode: string; week: number; position: number;
  targetSeconds: number | null; drill: boolean; fluencyTarget: string | null; prerequisites: string[]; status: string; chunkCount: number;
};
type Track = { code: string; name: string; position: number; topicCount: number };
type Issue = { code: string; message: string };
type Roadmap = { tracks: Track[]; topics: Topic[]; total: number; valid: boolean; errors: Issue[]; warnings: Issue[] };

const TRACK_COLOUR: Record<string, string> = { F: '#5b6477', Q: '#5a35d0', L: '#0f7b6c', N: '#b45309', V: '#0e7490', D: '#b4233c' };
const colour = (t: string) => TRACK_COLOUR[t] ?? '#5b6477';
const label = (t: Topic) => (t.code ? `${t.code} · ${t.name}` : t.name);
const codeNum = (t: Topic) => Number((t.code ?? '').slice(1)) || 999;

/* ---------- add / edit one topic ---------- */
function TopicModal({ topic, roadmap, onClose, onDone }: { topic?: Topic; roadmap: Roadmap; onClose: () => void; onDone: (m: string) => void }) {
  const [f, setF] = useState({
    name: topic?.name ?? '', code: topic?.code ?? '', trackCode: topic?.trackCode ?? 'Q', week: String(topic?.week ?? 1),
    drill: topic ? topic.drill : false, seconds: String(topic?.targetSeconds ?? 45), fluency: topic?.fluencyTarget ?? '',
  });
  const [needs, setNeeds] = useState<string[]>(topic?.prerequisites ?? []);
  const [find, setFind] = useState('');
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const others = roadmap.topics.filter((t) => t.slug !== topic?.slug);
  const shown = others.filter((t) => `${t.code ?? ''} ${t.name}`.toLowerCase().includes(find.trim().toLowerCase()));
  const bySlug = new Map(roadmap.topics.map((t) => [t.slug, t]));

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const body = {
      name: f.name.trim(), code: f.code.trim().toUpperCase() || null, trackCode: f.trackCode, week: Number(f.week),
      targetSeconds: f.drill ? null : Number(f.seconds), fluencyTarget: f.drill ? f.fluency.trim() || null : null, prerequisites: needs,
    };
    try {
      if (topic) await content.patch(`/admin/roadmap/topics/${topic.slug}`, body);
      else await content.post('/admin/roadmap/topics', body);
      onDone(topic ? 'Topic updated' : 'Topic added');
    } catch (x) { setErr(x as ApiError); setBusy(false); }
  }
  return (
    <Modal title={topic ? `Edit ${topic.code ?? 'topic'}` : 'Add topic'} onClose={onClose} wide>
      <form onSubmit={submit} noValidate>
        <Field label="Topic name" error={err?.field('name')}><TextInput value={f.name} onChange={set('name')} autoFocus invalid={!!err?.field('name')} /></Field>
        <div className="row2">
          <Field label="Track"><select className="input" value={f.trackCode} onChange={set('trackCode')}>{roadmap.tracks.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></Field>
          <Field label="Code (optional)" hint="A letter and a number, for example Q12" error={err?.field('code')}><TextInput value={f.code} onChange={set('code')} maxLength={4} invalid={!!err?.field('code')} /></Field>
        </div>
        <div className="row2">
          <Field label="Week in the default plan" hint="1 to 16" error={err?.field('week')}><TextInput type="number" min={1} max={16} value={f.week} onChange={set('week')} /></Field>
          <Field label="Seconds per question" hint={f.drill ? 'Not used for a drill' : 'The target at test pace'} error={err?.field('targetSeconds')}>
            <TextInput type="number" min={5} max={900} value={f.seconds} onChange={set('seconds')} disabled={f.drill} /></Field>
        </div>
        <label className="check"><input type="checkbox" checked={f.drill} onChange={(e) => setF({ ...f, drill: e.target.checked })} /><span>This is a drill (a fluency target instead of seconds per question)</span></label>
        {f.drill && <Field label="Fluency target" error={err?.field('fluencyTarget')}><TextInput value={f.fluency} onChange={set('fluency')} /></Field>}

        <Field label={`Needs first (${needs.length})`} hint="The student must reach Practised in each of these before this topic opens.">
          <div>
            {needs.length > 0 && <div className="chips-wrap" style={{ marginBottom: 10 }}>{needs.map((s) => <button type="button" key={s} className="chip" aria-pressed="true" title="Remove" onClick={() => setNeeds(needs.filter((x) => x !== s))}>{bySlug.get(s)?.code ?? s} ✕</button>)}</div>}
            <input className="input" placeholder="Search topics to add" value={find} onChange={(e) => setFind(e.target.value)} />
            <div className="picklist">
              {shown.slice(0, 60).map((t) => (
                <label key={t.slug} className="pick"><input type="checkbox" checked={needs.includes(t.slug)} onChange={(e) => setNeeds(e.target.checked ? [...needs, t.slug] : needs.filter((x) => x !== t.slug))} />
                  <span><b>{t.code ?? '—'}</b> {t.name} <span className="sub">week {t.week}</span></span></label>
              ))}
              {shown.length === 0 && <p className="subnote" style={{ padding: 10 }}>No topic matches.</p>}
            </div>
          </div>
        </Field>

        {err && (
          <Notice tone="err" title={err.code === 'ROADMAP_INVALID' ? 'This change would break the roadmap, so it was not saved' : 'Could not save'}>
            {err.errors.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{err.errors.filter((e) => !['name', 'code', 'week', 'targetSeconds', 'fluencyTarget'].includes(e.field)).map((e, i) => <li key={i}>{e.message}</li>)}</ul> : err.message}
          </Notice>
        )}
        <div className="foot"><button type="button" className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !f.name.trim()}>{busy ? 'Saving…' : topic ? 'Save changes' : 'Add topic'}</button></div>
      </form>
    </Modal>
  );
}

/* ---------- the dependency map, drawn from the data ---------- */
const W = 176, H = 48, GAP_X = 70, GAP_Y = 14, TOP = 40, LEFT = 24;

function DependencyMap({ roadmap, track, focus, onFocus, onEdit }: { roadmap: Roadmap; track: string; focus: string | null; onFocus: (s: string | null) => void; onEdit: (t: Topic) => void }) {
  const order = new Map(roadmap.tracks.map((t) => [t.code, t.position]));
  const bySlug = useMemo(() => new Map(roadmap.topics.map((t) => [t.slug, t])), [roadmap]);

  const g = useMemo(() => {
    const inTrack = new Set(roadmap.topics.filter((t) => track === 'all' || t.trackCode === track).map((t) => t.slug));
    const shown = new Set(inTrack);
    if (track !== 'all') for (const t of roadmap.topics) for (const p of t.prerequisites) {
      if (inTrack.has(t.slug)) shown.add(p);
      if (inTrack.has(p)) shown.add(t.slug);   // topics from other tracks that connect to this one, drawn dashed
    }
    const nodes = roadmap.topics.filter((t) => shown.has(t.slug));
    const weeks = [...new Set(nodes.map((n) => n.week))].sort((a, b) => a - b);
    const col = new Map(weeks.map((w, i) => [w, i]));
    const rows = new Map<number, number>();
    const pos = new Map<string, { x: number; y: number }>();
    for (const n of [...nodes].sort((a, b) => (order.get(a.trackCode)! - order.get(b.trackCode)!) || a.position - b.position || codeNum(a) - codeNum(b))) {
      const r = rows.get(n.week) ?? 0; rows.set(n.week, r + 1);
      pos.set(n.slug, { x: LEFT + col.get(n.week)! * (W + GAP_X), y: TOP + r * (H + GAP_Y) });
    }
    const edges = nodes.flatMap((n) => n.prerequisites.filter((p) => shown.has(p)).map((p) => ({ from: p, to: n.slug })));
    const height = TOP + Math.max(1, ...rows.values()) * (H + GAP_Y);
    return { nodes, weeks, col, pos, edges, inTrack, width: LEFT * 2 + weeks.length * (W + GAP_X) - GAP_X, height };
  }, [roadmap, track, order]);

  const f = focus ? bySlug.get(focus) : null;
  const near = new Set<string>(f ? [f.slug, ...f.prerequisites, ...roadmap.topics.filter((t) => t.prerequisites.includes(f.slug)).map((t) => t.slug)] : []);
  const opens = f ? roadmap.topics.filter((t) => t.prerequisites.includes(f.slug)) : [];

  return (
    <div className="stack">
      <div className="card mapnote">
        {f ? (
          <>
            <b>{label(f)}</b> <span className="sub">· week {f.week} · {f.drill ? 'drill' : `${f.targetSeconds} s a question`}</span>
            <div className="sub">Needs first: {f.prerequisites.length ? f.prerequisites.map((s) => bySlug.get(s)?.code ?? s).join(', ') : 'nothing'} · Opens: {opens.length ? opens.map((t) => t.code ?? t.name).join(', ') : 'nothing'}</div>
            <div style={{ marginTop: 8 }}><button className="btn small" onClick={() => onEdit(f)}>Edit this topic</button> <button className="link-btn" onClick={() => onFocus(null)}>Clear</button></div>
          </>
        ) : <span className="subnote">Click a topic to see what it needs and what it opens. Arrows point from a topic to the topics it opens. A dashed outline is a topic from another track.</span>}
      </div>
      <div className="tablewrap mapwrap">
        <svg width={g.width} height={g.height} role="img" aria-label="Dependency map of the roadmap, topics in columns by week" style={{ display: 'block' }}>
          <defs><marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8 z" fill="#8a93ab" /></marker>
            <marker id="arr-hot" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8 z" fill="#5a35d0" /></marker></defs>
          {g.weeks.map((w) => <text key={w} x={LEFT + g.col.get(w)! * (W + GAP_X) + W / 2} y={22} textAnchor="middle" className="maphead">Week {w}</text>)}
          {g.edges.map((e) => {
            const a = g.pos.get(e.from)!, b = g.pos.get(e.to)!;
            const hot = !!f && (e.from === f.slug || e.to === f.slug);
            const same = a.x === b.x;
            const y1 = a.y + H / 2, y2 = b.y + H / 2;
            const d = same ? `M ${a.x} ${y1} C ${a.x - 40} ${y1}, ${b.x - 40} ${y2}, ${b.x} ${y2}`
              : `M ${a.x + W} ${y1} C ${a.x + W + GAP_X * 0.6} ${y1}, ${b.x - GAP_X * 0.6} ${y2}, ${b.x} ${y2}`;
            return <path key={`${e.from}>${e.to}`} d={d} fill="none" stroke={hot ? '#5a35d0' : '#c3c9da'} strokeWidth={hot ? 2.2 : 1.2} opacity={f && !hot ? 0.35 : 1} markerEnd={`url(#${hot ? 'arr-hot' : 'arr'})`} />;
          })}
          {g.nodes.map((n) => {
            const p = g.pos.get(n.slug)!;
            const outside = !g.inTrack.has(n.slug);
            const dim = !!f && !near.has(n.slug);
            const nm = n.name.length > 27 ? `${n.name.slice(0, 26)}…` : n.name;
            return (
              <g key={n.slug} transform={`translate(${p.x},${p.y})`} role="button" tabIndex={0} aria-label={`${label(n)}, week ${n.week}`} opacity={dim ? 0.35 : 1} style={{ cursor: 'pointer' }}
                onClick={() => onFocus(focus === n.slug ? null : n.slug)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onFocus(focus === n.slug ? null : n.slug))}>
                <title>{label(n)} · week {n.week}</title>
                <rect width={W} height={H} rx={12} fill={n.slug === focus ? colour(n.trackCode) : '#fff'} stroke={colour(n.trackCode)} strokeWidth={n.slug === focus ? 2.5 : 1.6} strokeDasharray={outside ? '5 4' : undefined} />
                <text x={12} y={19} className="mapcode" fill={n.slug === focus ? '#fff' : colour(n.trackCode)}>{n.code ?? '—'}{n.drill ? ' · drill' : ''}</text>
                <text x={12} y={37} className="mapname" fill={n.slug === focus ? '#fff' : '#151b34'}>{nm}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/* ---------- the page ---------- */
export function RoadmapPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(() => content.get('/roadmap') as Promise<Roadmap>, []);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [track, setTrack] = useState('all');
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState<string | null>(null);
  const [dlg, setDlg] = useState<{ kind: 'edit'; topic?: Topic } | { kind: 'delete'; topic: Topic } | null>(null);

  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const bySlug = new Map(data.topics.map((t) => [t.slug, t]));
  const opens = (t: Topic) => data.topics.filter((x) => x.prerequisites.includes(t.slug)).length;
  const rows = data.topics
    .filter((t) => (track === 'all' || t.trackCode === track) && `${t.code ?? ''} ${t.name}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (data.tracks.find((x) => x.code === a.trackCode)!.position - data.tracks.find((x) => x.code === b.trackCode)!.position) || codeNum(a) - codeNum(b));

  return (
    <div className="stack">
      <PageHead title="Roadmap"><button className="btn" onClick={() => setDlg({ kind: 'edit' })}>Add topic</button></PageHead>
      <p className="subnote">The topics students work through, what each one needs first, its week in the default 12-week plan and its target time. Every change is checked, and a change that would create a loop or put a topic before its prerequisite is refused.</p>

      {data.valid
        ? <Notice tone="ok" title={`${data.total} topics in ${data.tracks.length} tracks. The map is valid.`}>{data.warnings.length ? `${data.warnings.length} note${data.warnings.length > 1 ? 's' : ''}: ${data.warnings.map((w) => w.message).join(' ')}` : 'No loops, and every topic comes after what it needs.'}</Notice>
        : <Notice tone="err" title="The roadmap has problems"><ul style={{ margin: 0, paddingLeft: 18 }}>{data.errors.map((e, i) => <li key={i}>{e.message}</li>)}</ul></Notice>}

      <div className="toolbar">
        <div className="chips-wrap">
          <button className="chip" aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
          <button className="chip" aria-pressed={view === 'map'} onClick={() => setView('map')}>Dependency map</button>
        </div>
        <span className="grow" />
        {view === 'list' && <input className="input" placeholder="Search by code or name" aria-label="Search topics" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 260 }} />}
      </div>
      <div className="chips-wrap" role="group" aria-label="Track">
        <button className="chip" aria-pressed={track === 'all'} onClick={() => setTrack('all')}>All ({data.total})</button>
        {data.tracks.map((t) => <button key={t.code} className="chip" aria-pressed={track === t.code} onClick={() => setTrack(t.code)}>{t.name} ({t.topicCount})</button>)}
      </div>

      {view === 'map'
        ? <DependencyMap roadmap={data} track={track} focus={focus} onFocus={setFocus} onEdit={(t) => setDlg({ kind: 'edit', topic: t })} />
        : rows.length === 0 ? <Notice tone="info" title="No topics found">Try another search or track.</Notice> : (
          <div className="tablewrap"><table className="tbl" style={{ minWidth: 860 }}>
            <thead><tr><th>Code</th><th>Topic</th><th>Week</th><th>Target</th><th>Needs first</th><th>Opens</th><th>Lesson</th><th /></tr></thead>
            <tbody>{rows.map((t) => (
              <tr key={t.slug}>
                <td><b style={{ color: colour(t.trackCode) }}>{t.code ?? '—'}</b></td>
                <td>{t.name}{t.drill && t.fluencyTarget && <div className="sub">{t.fluencyTarget}</div>}</td>
                <td>{t.week}</td>
                <td>{t.drill ? <span className="badge">Drill</span> : `${t.targetSeconds} s`}</td>
                <td className="sub">{t.prerequisites.length ? t.prerequisites.map((s) => bySlug.get(s)?.code ?? s).join(', ') : 'None'}</td>
                <td className="sub">{opens(t) || '—'}</td>
                <td>{t.status === 'ready' ? <span className="badge on">Ready</span> : <span className="badge">In preparation</span>}</td>
                <td className="actions"><button className="link-btn" onClick={() => setDlg({ kind: 'edit', topic: t })}>Edit</button><button className="link-btn danger" onClick={() => setDlg({ kind: 'delete', topic: t })}>Delete</button></td>
              </tr>))}</tbody>
          </table></div>
        )}

      {dlg?.kind === 'edit' && <TopicModal topic={dlg.topic} roadmap={data} onClose={() => setDlg(null)} onDone={(m) => { setDlg(null); toast(m); reload(); }} />}
      {dlg?.kind === 'delete' && (
        <Confirm title="Delete topic" danger label="Delete topic" text={<>Delete <b>{label(dlg.topic)}</b>? A topic that other topics need, or that already has a lesson, cannot be deleted.</>}
          onClose={() => setDlg(null)} onConfirm={async () => { await content.del(`/admin/roadmap/topics/${dlg.topic.slug}`); setDlg(null); setFocus(null); toast('Topic deleted'); reload(); }} />
      )}
    </div>
  );
}
