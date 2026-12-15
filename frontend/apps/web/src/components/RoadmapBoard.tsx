'use client';
import { useMemo, useState } from 'react';
import { layoutRoadmap, edgePath, type RoadmapTopic, type RoadmapView, type StudyPlan } from '@nebriqo/shared';
import { ButtonLink, Chip, cls } from './ui';
import { Icon } from './Icon';
import { LevelChip, LOOK, lookOf } from './LevelChip';
import { PlanWeeks } from './PlanWeeks';

const LANE: Record<string, string> = { F: '#526078', Q: '#5B36D1', L: '#0F766E', N: '#B45309', V: '#0E7490', D: '#BE185D' };
const SHORT: Record<string, string> = { F: 'Foundations', Q: 'Quant', L: 'Logical', N: 'Non-verbal', V: 'Verbal', D: 'Data' };
const label = (t: RoadmapTopic) => `${t.code ? `${t.code} · ` : ''}${t.name}`;

/** One topic, in full: where it sits, what it needs, what it opens, and why it may be locked. */
function Detail({ t, byId, onPick, onClose, requiredLevel }: { t: RoadmapTopic; byId: Map<string, RoadmapTopic>; onPick: (id: string) => void; onClose: () => void; requiredLevel: 'practised' | 'mastered' }) {
  const needs = t.prerequisites.map((id) => byId.get(id)).filter((x): x is RoadmapTopic => !!x);
  const opens = t.opens.map((id) => byId.get(id)).filter((x): x is RoadmapTopic => !!x);
  const level = requiredLevel === 'mastered' ? 'Mastered' : 'Practised';
  const pick = (x: RoadmapTopic) => (
    <li key={x.id}><button type="button" onClick={() => onPick(x.id)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-[10px] border border-line bg-white px-3 py-2 text-left hover:border-violet">
      <span className="min-w-0 truncate text-[15px]"><b>{x.code ?? ''}</b> {x.name}</span><LevelChip status={x.status} locked={x.locked} /></button></li>
  );
  return (
    <section aria-label={`${label(t)}, details`} className="card flex flex-col gap-3 p-4 shadow-[0_8px_30px_rgba(16,22,47,0.18)] md:shadow-none">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 text-[13px] text-slate">{t.track} · Week {t.week}</p>
          <h2 className="m-0 text-lg font-bold">{label(t)}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close details" className="-mr-2 -mt-1 flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate hover:bg-bg"><Icon name="x" size={20} /></button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <LevelChip status={t.status} locked={t.locked} />
        {t.lessonStatus === 'in_preparation' && <Chip kind="prep">Lesson in preparation</Chip>}
        <span className="text-[14px] text-slate">{t.targetSeconds ? `${t.targetSeconds} seconds a question` : 'A drill: practise until it is automatic'}</span>
      </div>
      {t.fluencyTarget && <p className="m-0 text-[14px] text-slate">Goal: {t.fluencyTarget}.</p>}

      {t.locked && t.lock && (
        <div role="status" className="rounded-xl border border-[#FDE68A] bg-warn-bg p-3 text-[15px]">
          <p className="m-0 flex items-center gap-2 font-semibold text-warn"><Icon name="lock" size={16} />Locked</p>
          <p className="m-0 mt-1">It opens when {t.lock.needs.map((n) => n.code ? `${n.code} ${n.name}` : n.name).join(' and ')} {t.lock.needs.length === 1 ? 'reaches' : 'reach'} {level}.</p>
        </div>
      )}
      {!t.locked && t.lock?.openedEarly && (
        <div role="status" className="rounded-xl border border-[#BFDBFE] bg-info-bg p-3 text-[15px]">
          <p className="m-0 font-semibold text-info">Opened early by your trainer</p>
          <p className="m-0 mt-1">{t.lock.openedEarly.reason}</p>
        </div>
      )}

      {needs.length > 0 && <div><h3 className="m-0 mb-1.5 text-sm font-semibold text-slate">Needs first</h3><ul className="m-0 flex list-none flex-col gap-1.5 p-0">{needs.map(pick)}</ul></div>}
      {opens.length > 0 && <div><h3 className="m-0 mb-1.5 text-sm font-semibold text-slate">Opens next</h3><ul className="m-0 flex list-none flex-col gap-1.5 p-0">{opens.map(pick)}</ul></div>}
      {needs.length === 0 && <p className="m-0 text-[14px] text-slate">Nothing is needed first: you can start here.</p>}

      {!t.locked && t.questionCount > 0 && <ButtonLink href={`/practice/${t.id}`} full icon="bolt">Practise ({t.questionCount} questions)</ButtonLink>}
      {!t.locked && t.lessonStatus === 'published' && <ButtonLink href={`/learn/${t.id}`} full icon="book" variant={t.questionCount > 0 ? 'secondary' : 'primary'}>{t.status === 'not_started' ? 'Start the lesson' : 'Open the lesson'}</ButtonLink>}
      {!t.locked && t.questionCount === 0 && <p className="m-0 text-[14px] text-slate">Practice questions for this topic are on their way.</p>}
    </section>
  );
}

/** The map: one column per track, one row per week, time running down the page. Lines run from a topic to those it opens. */
function Map({ roadmap, track, selected, onSelect }: { roadmap: RoadmapView; track: string; selected: string | null; onSelect: (id: string | null) => void }) {
  const order = roadmap.tracks.map((t) => t.code);
  // One track on its own is laid out on its own: small enough to see whole, with no empty weeks. "All" shows every track side by side.
  const shown = useMemo(() => (track === 'all' ? roadmap.topics : roadmap.topics.filter((t) => t.trackCode === track)), [roadmap.topics, track]);
  const L = useMemo(() => layoutRoadmap(shown, order, { top: 58 }), [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  const one = track !== 'all';
  const byId = useMemo(() => new globalThis.Map(roadmap.topics.map((t) => [t.id, t])), [roadmap.topics]);
  const sel = selected ? byId.get(selected) : null;
  const near = new Set<string>(sel ? [sel.id, ...sel.prerequisites, ...sel.opens] : []);
  const { nodeW, nodeH } = L.opts;
  const phaseOf = (w: number) => roadmap.phases.find((p) => p.fromWeek <= w && w <= p.toWeek)?.name;

  return (
    <div className="card overflow-x-auto overscroll-x-contain p-2" tabIndex={0} aria-label="Roadmap map. Scroll sideways to see every track.">
      {!one && <p className="m-0 mb-1 px-1 text-[13px] text-slate">Scroll sideways to see every track, or pick one track above. Tap a topic to see its links.</p>}
      {one && <p className="m-0 mb-1 px-1 text-[13px] text-slate">Tap a topic to see what it needs and what it opens.</p>}
      <svg width={one ? '100%' : L.width} viewBox={`0 0 ${L.width} ${L.height}`} role="group" aria-label="Roadmap map" className="mx-auto block" style={one ? { maxWidth: Math.max(L.width, 320) * 1.15 } : undefined}>
        <defs>
          <marker id="rm-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" fill="#94A3B8" /></marker>
          <marker id="rm-arrow-hot" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#5B36D1" /></marker>
        </defs>
        {L.lanes.map((ln) => (
          <g key={ln.code}>
            <text x={ln.x + ln.width / 2} y={16} textAnchor="middle" className="fill-ink" style={{ font: '700 12px Inter Variable, system-ui, sans-serif' }}>{SHORT[ln.code] ?? ln.code}</text>
            <rect x={ln.x} y={24} width={ln.width} height={3} rx={1.5} fill={LANE[ln.code] ?? '#526078'} />
          </g>
        ))}
        {L.rows.map((r, i) => (
          <g key={r.week}>
            <line x1={0} x2={L.width} y1={r.y - L.opts.gapY / 2} y2={r.y - L.opts.gapY / 2} stroke="#E2E8F0" strokeWidth={1} />
            <text x={4} y={r.y + nodeH / 2 - 2} className="fill-slate" style={{ font: '600 11px Inter Variable, system-ui, sans-serif' }}>Wk {r.week}</text>
            {phaseOf(r.week) && phaseOf(r.week) !== (i > 0 ? phaseOf(L.rows[i - 1]!.week) : undefined) && <text x={4} y={r.y - L.opts.gapY / 2 - 4} className="fill-violet" style={{ font: '700 9.5px Inter Variable, system-ui, sans-serif', letterSpacing: '.04em' }}>{phaseOf(r.week)!.toUpperCase()}</text>}
          </g>
        ))}
        {sel && shown.flatMap((t) => t.prerequisites.map((p) => ({ from: p, to: t.id }))).filter((e) => e.from === sel.id || e.to === sel.id).map((e) => {
          const a = L.pos[e.from], b = L.pos[e.to];
          if (!a || !b) return null;
          return <path key={`${e.from}>${e.to}`} d={edgePath(a, b, L.opts)} fill="none" stroke="#5B36D1" strokeWidth={2.4} markerEnd="url(#rm-arrow-hot)" />;
        })}
        {shown.map((t) => {
          const p = L.pos[t.id];
          if (!p) return null;
          const l = lookOf(t);
          const dim = !!sel && !near.has(t.id);
          const on = t.id === selected;
          return (
            <g key={t.id} transform={`translate(${p.x},${p.y})`} role="button" tabIndex={0} aria-pressed={on} opacity={dim ? 0.35 : 1} className="cursor-pointer"
              aria-label={`${label(t)}, week ${t.week}, ${l.label.toLowerCase()}${t.lessonStatus === 'in_preparation' ? ', lesson in preparation' : ''}`}
              onClick={() => onSelect(on ? null : t.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(on ? null : t.id); } }}>
              <rect width={nodeW} height={nodeH} rx={10} fill={l.fill} stroke={on ? '#172033' : l.stroke} strokeWidth={on ? 3 : 1.6} strokeDasharray={l.dash} />
              <text x={nodeW / 2} y={19} textAnchor="middle" fill={l.text} style={{ font: '700 12px Inter Variable, system-ui, sans-serif' }}>{t.code ?? '—'}</text>
              {t.locked
                ? <g transform={`translate(${nodeW / 2 - 7},${nodeH - 19}) scale(.6)`} fill="none" stroke={l.text} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></g>
                : <text x={nodeW / 2} y={nodeH - 9} textAnchor="middle" fill={l.text} style={{ font: '600 9px Inter Variable, system-ui, sans-serif' }}>{t.status === 'not_started' ? (t.lessonStatus === 'in_preparation' && t.questionCount === 0 ? 'soon' : 'open') : l.label.toLowerCase()}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** The same roadmap as a plain list by week, for screen readers and for anyone who prefers reading to a map. */
function WeekList({ roadmap, track, selected, onSelect }: { roadmap: RoadmapView; track: string; selected: string | null; onSelect: (id: string) => void }) {
  const topics = roadmap.topics.filter((t) => track === 'all' || t.trackCode === track);
  const weeks = [...new Set(topics.map((t) => t.week))].sort((a, b) => a - b);
  return (
    <div className="flex flex-col gap-4">
      {weeks.map((w) => (
        <section key={w} aria-labelledby={`rw${w}`} className="flex flex-col gap-2">
          <h2 id={`rw${w}`} className="m-0 text-sm font-semibold text-slate">Week {w}{roadmap.phases.find((p) => p.fromWeek <= w && w <= p.toWeek) ? ` · ${roadmap.phases.find((p) => p.fromWeek <= w && w <= p.toWeek)!.name}` : ''}</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {topics.filter((t) => t.week === w).map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => onSelect(t.id)} aria-pressed={t.id === selected}
                  className={cls('card flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left hover:border-violet', t.id === selected && 'border-violet')}>
                  <span className="flex min-w-0 flex-col">
                    <span className="font-semibold">{label(t)}</span>
                    <span className="text-[13px] text-slate">{t.locked && t.lock ? `Needs ${t.lock.needs.map((n) => n.code ?? n.name).join(', ')} first` : t.track}</span>
                  </span>
                  <LevelChip status={t.status} locked={t.locked} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function RoadmapBoard({ roadmap, plan }: { roadmap: RoadmapView; plan?: Extract<StudyPlan, { built: true }> | null }) {
  // With a plan of their own, students see it first; the map stays one tap away.
  const [view, setView] = useState<'plan' | 'map' | 'list'>(plan ? 'plan' : 'map');
  const [track, setTrack] = useState('all');
  const [selected, setSelected] = useState<string | null>(null);
  const byId = useMemo(() => new globalThis.Map(roadmap.topics.map((t) => [t.id, t])), [roadmap.topics]);
  const sel = selected ? byId.get(selected) ?? null : null;
  const s = roadmap.summary;
  const done = s.practised + s.mastered + s.retained;
  const tab = (on: boolean) => cls('inline-flex min-h-11 items-center rounded-[10px] border-[1.5px] px-3.5 text-[15px] font-semibold', on ? 'border-violet bg-lav text-violet' : 'border-control bg-white text-ink hover:border-violet');

  return (
    <div data-wide className={cls('flex flex-col gap-4', sel && 'pb-[26rem] md:pb-0')}>
      <div>
        <h1 className="m-0 text-[24px] font-bold">Your roadmap</h1>
        <p className="m-0 mt-1 text-[15px] text-slate">{plan
          ? <>Week <b>{plan.currentWeek}</b> of {plan.totalWeeks}. <b>{plan.summary.mastered}</b> of {plan.summary.topics} topics mastered.</>
          : <>All {s.total} topics in the order that works. <b>{done}</b> practised or better, <b>{s.locked}</b> waiting for earlier topics.</>}</p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="View">
        {plan && <button type="button" className={tab(view === 'plan')} aria-pressed={view === 'plan'} onClick={() => setView('plan')}><Icon name="flag" size={16} className="mr-1.5" />My plan</button>}
        <button type="button" className={tab(view === 'map')} aria-pressed={view === 'map'} onClick={() => setView('map')}><Icon name="map" size={16} className="mr-1.5" />Map</button>
        {!plan && <button type="button" className={tab(view === 'list')} aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="book" size={16} className="mr-1.5" />By week</button>}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Track">
        <button type="button" className={tab(track === 'all')} aria-pressed={track === 'all'} onClick={() => setTrack('all')}>All</button>
        {roadmap.tracks.map((t) => <button key={t.code} type="button" className={tab(track === t.code)} aria-pressed={track === t.code} onClick={() => setTrack(t.code)}>{SHORT[t.code] ?? t.name} <span className="ml-1 text-[13px] font-normal text-slate">{t.practised}/{t.total}</span></button>)}
      </div>

      <ul className={cls('m-0 list-none flex-wrap gap-x-3 gap-y-1.5 p-0', view === 'plan' ? 'hidden' : 'flex')} aria-label="Key">
        {(['not_started', 'learning', 'practised', 'mastered', 'retained', 'locked'] as const).map((k) => (
          <li key={k} className="flex items-center gap-1.5 text-[13px] text-slate">
            <span className="inline-block h-3.5 w-3.5 rounded-[4px]" style={{ background: LOOK[k].fill, border: `1.5px ${LOOK[k].dash ? 'dashed' : 'solid'} ${LOOK[k].stroke}` }} aria-hidden="true" />{LOOK[k].label}
          </li>
        ))}
      </ul>

      <div className="md:grid md:grid-cols-[minmax(0,1fr)_22rem] md:items-start md:gap-5">
        <div className="min-w-0">
          {view === 'plan' && plan
            ? <PlanWeeks plan={plan} selected={selected} onSelect={setSelected} shows={(id) => track === 'all' || byId.get(id)?.trackCode === track} />
            : view === 'map'
              ? <Map roadmap={roadmap} track={track} selected={selected} onSelect={setSelected} />
              : <WeekList roadmap={roadmap} track={track} selected={selected} onSelect={setSelected} />}
        </div>
        {/* On a computer the details sit beside the map. */}
        <aside aria-label="Topic details" className="hidden md:sticky md:top-20 md:block">
          {sel
            ? <Detail t={sel} byId={byId} onPick={setSelected} onClose={() => setSelected(null)} requiredLevel={roadmap.requiredLevel} />
            : <div className="card flex flex-col gap-2 p-4 text-[15px] text-slate"><p className="m-0 font-semibold text-ink">Pick a topic</p><p className="m-0">Select any topic to see what it needs first, what it opens next, and why it is locked.</p></div>}
        </aside>
      </div>

      {/* On a phone they slide up above the tabs. */}
      {sel && (
        <div className="fixed inset-x-3 bottom-[4.75rem] z-20 max-h-[60dvh] overflow-y-auto rounded-[14px] md:hidden">
          <Detail t={sel} byId={byId} onPick={setSelected} onClose={() => setSelected(null)} requiredLevel={roadmap.requiredLevel} />
        </div>
      )}
    </div>
  );
}
