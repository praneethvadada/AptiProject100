import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiError, svc } from '../lib/api';
import { useSession } from '../lib/session';
import { Icon, Logo, Notice, StatusPill, mmss, useLoad, type Status } from '../components/ui';
import { ProfileView } from './Profile';

const content = svc('content'), quiz = svc('quizpractice'), progress = svc('analyticsprogress');

/* ---------------- Shell: top bar, side nav (desktop), tab bar (phone) ---------------- */
const TABS = [
  { to: '/app', label: 'Home', icon: 'home', end: true },
  { to: '/app/constellation', label: 'Constellation', icon: 'star' },
  { to: '/app/practice', label: 'Practice', icon: 'target' },
  { to: '/app/tests', label: 'Tests', icon: 'tests' },
  { to: '/app/progress', label: 'Progress', icon: 'chart' },
] as const;

function Shell({ children }: { children: ReactNode }) {
  const { user, signOut } = useSession();
  const [menu, setMenu] = useState(false);
  const org = user?.memberships?.[0]?.label.split(',')[0] ?? (user as any)?.student?.collegeName;
  const initials = (user?.fullName ?? '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const cls = ({ isActive }: { isActive: boolean }) => (isActive ? 'active' : '');
  return (
    <div className="app-root">
      <header className="app-top">
        <Logo to="/app" />
        {org && <span className="with">with {org}</span>}
        {!org && <span className="with" />}
        <Link to="/app/notifications" className="icon-btn" aria-label="Notifications"><Icon name="bell" /></Link>
        <button className="who" aria-label="Account menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          <span className="name">{user?.fullName}</span><span className="avatar">{initials}</span>
        </button>
        {menu && (
          <div className="menu-pop" role="menu">
            <p>{user?.fullName}<br />{user?.mobile ?? user?.email}</p>
            <Link role="menuitem" to="/app/profile" onClick={() => setMenu(false)}>Profile</Link>
            <button role="menuitem" onClick={() => void signOut()}>Sign out</button>
          </div>
        )}
      </header>
      <div className="app-body">
        <nav className="side" aria-label="Main">
          {TABS.map((t) => <NavLink key={t.to} to={t.to} end={'end' in t} className={cls}><Icon name={t.icon} size={24} />{t.label}</NavLink>)}
        </nav>
        <main className="app-main">{children}</main>
      </div>
      <nav className="tabs-bar" aria-label="Main">
        {TABS.map((t) => <NavLink key={t.to} to={t.to} end={'end' in t} className={cls}><Icon name={t.icon} size={26} />{t.label}</NavLink>)}
      </nav>
    </div>
  );
}

function PageBar({ title, back }: { title: string; back?: string }) {
  const nav = useNavigate();
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '0 0 14px' }}>
      <button className="link-btn" style={{ padding: 6, color: 'var(--ink)' }} aria-label="Back" onClick={() => (back ? nav(back) : nav(-1))}><Icon name="back" /></button>
      <b style={{ fontSize: '1.3rem', fontFamily: 'var(--font-body)' }}>{title}</b>
    </div>
  );
}

function Problem({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const e = error as ApiError;
  return (
    <Notice tone="err" title={e?.code === 'OFFLINE' ? 'You are offline' : 'Something went wrong'}>
      {e?.message ?? 'Please try again.'} {onRetry && <button className="link-btn" onClick={onRetry}>Try again</button>}
    </Notice>
  );
}
const Loading = () => <div aria-busy="true" aria-label="Loading"><div className="skeleton" /><div className="skeleton" /></div>;

type TopicLite = { slug: string; code?: string; trackCode: string; name: string; subject: string; week: number; position: number; status: 'ready' | 'in_preparation'; targetSeconds: number; prerequisites: string[]; unlocks: string[]; chunkCount: number };
const PACE_PHRASE: Record<string, string> = { learning: 'Learning pace', steady: 'Steady pace', test: 'Test pace', exam_ready: 'Exam-ready pace' };
const pacePhrase = (stage?: string) => PACE_PHRASE[stage ?? 'steady'] ?? 'Steady pace';
type Prog = { slug: string; status: Status; locked: boolean; answered: number; lessonChunksViewed: number; lessonCompleted: boolean };

/* ---------------- L1 / L1D  Home ---------------- */
const JOURNEY = ['Choose goal', 'Baseline', 'Roadmap', 'Learn and practise', 'Mock tests', 'Ready'];
function Journey({ here }: { here: number }) {
  return (
    <ol className="journey" style={{ listStyle: 'none', padding: 0, margin: 0 }} aria-label="Your path">
      {JOURNEY.map((s, i) => (
        <li key={s} className={i + 1 < here ? 'done' : i + 1 === here ? 'here' : ''}>
          <div className="dot">{i + 1 < here ? <Icon name="check" size={20} /> : i + 1 === here ? here : ''}</div>
          {s}{i + 1 === here && <><br />You are here</>}
        </li>
      ))}
    </ol>
  );
}
const partOfDay = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

function Home() {
  const { user } = useSession();
  const { data: h, error, loading, reload } = useLoad(() => progress.get('/home'), []);
  const first = user?.fullName.split(' ')[0];
  const m = user?.memberships?.[0];
  const college = (user as any)?.student?.collegeName as string | undefined;
  if (loading && !h) return <Loading />;
  if (error) return <Problem error={error} onRetry={reload} />;
  const allDone = h.plan.length > 0 && h.planDone === h.planTotal;
  return (
    <div className="home-grid">
      <div className="stack">
        <div>
          <h1 className="page-h">{partOfDay()}, {first}</h1>
          <p className="subnote" style={{ fontSize: '1.1rem' }}>
            {h.currentTopic
              ? `Week ${h.week} of ${h.totalWeeks}. ${h.recentlyMastered ? `You mastered ${h.recentlyMastered} recently. ` : ''}Today is about ${h.currentTopic.name.toLowerCase()}.`
              : 'You have worked through every topic that is open right now.'}
          </p>
        </div>
        <div className="cardx"><Journey here={4} /></div>

        {h.mission && !allDone && (
          <section className="mission" aria-label="Today's mission">
            <div className="tag"><Icon name="star" size={20} /> Today’s Mission</div>
            <h2>{h.mission.title}</h2>
            <p>{h.mission.text}</p>
            <Link className="btn light" to={h.mission.link}><Icon name="arrow" size={20} /> Start today’s plan</Link>
          </section>
        )}
        {allDone && (
          <Notice tone="ok" title="You finished today’s plan">Well done. Come back tomorrow, or <Link to="/app/practice">practise a little more</Link>.</Notice>
        )}

        {h.plan.length > 0 && (
          <section className="cardx" aria-label="Today's plan">
            <div className="row-between"><h2>Today’s plan</h2><span className="subnote">{h.planDone} of {h.planTotal} done</span></div>
            {h.plan.map((i: any) => (
              <Link key={i.id} to={i.link} className={`plan-row${i.done ? ' done' : ''}`}>
                <span className="box">{i.done && <Icon name="check" size={18} />}</span>
                <span className="lbl">{i.label}</span><span className="min">{i.minutes} min</span>
              </Link>
            ))}
          </section>
        )}

        <div className="cardx line-card">
          <Icon name="bolt" size={30} className="bolt" />
          <div><h3>{h.streak.current > 0 ? `${h.streak.current}-day streak` : 'Start your streak today'}</h3><p>Learn or practise a little each day to keep it going.</p></div>
        </div>

        {h.mistake && (
          <div className="cardx">
            <div className="line-card"><Icon name="flag" size={28} className="flag" /><div><h3>One mistake to fix</h3><p>{h.mistake.text}. It came up in {h.mistake.topicName}.</p></div></div>
            <Link className="btn outline block" style={{ marginTop: 14 }} to={`/app/practice/start/${h.mistake.topicSlug}?count=5`}>Fix it in 2 minutes</Link>
          </div>
        )}

        <div className="cardx line-card">
          <Icon name="shield" size={26} />
          <p style={{ color: 'var(--ink)' }}>{m ? `Your access comes from ${m.label.split(',')[0]}${m.validUntil ? ` until ${new Date(`${m.validUntil}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}.` : college ? `Your access comes from ${college}.` : 'You are on the free plan.'}</p>
        </div>
      </div>

      <aside className="home-side" aria-label="This week">
        <div className="cardx">
          <h2>This week</h2>
          <div className="row-between" style={{ alignItems: 'center', gap: 16 }}>
            <div className="progress" style={{ flex: 1 }}><i style={{ width: `${h.thisWeek.percent}%` }} /></div><span className="subnote">{h.thisWeek.percent}%</span>
          </div>
          <p className="subnote" style={{ marginTop: 12 }}>Topics practised this week: {h.thisWeek.practised} of {h.thisWeek.topics}. Mastered topics: {h.thisWeek.mastered} of {h.thisWeek.totalTopics}.</p>
        </div>
        <div className="cardx">
          <h2>Next in your Constellation</h2>
          <div className="chips-wrap">{h.next.map((t: any) => <StatusPill key={t.slug} status={t.status} locked={t.locked} name={t.name} />)}</div>
          <Link className="btn outline block" style={{ marginTop: 16 }} to="/app/constellation">Open Constellation</Link>
        </div>
      </aside>
    </div>
  );
}

/* ---------------- L2 / L2D / L3  Constellation ---------------- */
const NODE_COLOR: Record<string, string> = { not_started: '#8b94b2', learning: '#5aa0ff', practised: '#a98bff', mastered: '#2dd4bf', retained: '#f5b83d', locked: '#4a5578' };
const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
const shortName = (n: string) => (n.length > 24 ? `${n.split(/[,:]/)[0]}` : n);

function Legend() {
  return (
    <div className="legend" aria-label="Legend">
      {(['not_started', 'learning', 'practised', 'mastered', 'retained'] as Status[]).map((s) => <StatusPill key={s} status={s} />)}
      <StatusPill status="not_started" locked />
    </div>
  );
}

function Constellation() {
  const [tab, setTab] = useState<'weeks' | 'map'>('weeks');
  const { data, error, loading, reload } = useLoad(async () => {
    const [t, p] = await Promise.all([content.get('/topics'), progress.get('/progress')]);
    return { topics: t.topics as TopicLite[], prog: p };
  }, []);
  const [sel, setSel] = useState<string | null>(null);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const { topics, prog } = data;
  const byslug = new Map<string, Prog>(prog.topics.map((p: Prog) => [p.slug, p]));
  const weeks = [...new Set(topics.map((t) => t.week))].sort((a, b) => a - b);
  const selected = topics.find((t) => t.slug === (sel ?? prog.currentTopic)) ?? topics[0];
  const selP = byslug.get(selected.slug)!;

  return (
    <div className="narrow-ok">
      <div className="row-between"><h1 className="page-h">Your Constellation</h1><span className="subnote">{prog.mastered} of {prog.total} mastered</span></div>
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={tab === 'weeks'} onClick={() => setTab('weeks')}>Weeks</button>
        <button role="tab" aria-selected={tab === 'map'} onClick={() => setTab('map')}>Star map</button>
      </div>

      {tab === 'weeks' ? (
        <>
          <Legend />
          <div className="week-grid">{weeks.map((w) => (
            <section key={w} className={`week${w === prog.currentWeek ? ' here' : ''}`}>
              <div className="head"><h2>Week {w}</h2>{w === prog.currentWeek && <span className="here-tag">You are here</span>}</div>
              <div className="chips-row">
                {topics.filter((t) => t.week === w).map((t) => {
                  const p = byslug.get(t.slug)!;
                  return <Link key={t.slug} to={`/app/topic/${t.slug}`} className="pill-link" style={{ textDecoration: 'none' }}><StatusPill status={p.status} locked={p.locked} name={t.name} /></Link>;
                })}
              </div>
            </section>
          ))}</div>
        </>
      ) : (
        <>
          <div className="map-grid"><div><StarMap topics={topics} byslug={byslug} selected={selected.slug} onSelect={setSel} /></div><div className="side-col">
          <Legend />
          <div className="cardx sel-card">
            <div><h2>{selected.name}</h2><StatusPill status={selP.status} locked={selP.locked} big /></div>
            <Link className="btn" to={`/app/topic/${selected.slug}`}>Open topic</Link>
          </div></div></div>
        </>
      )}
    </div>
  );
}

/** The star map: one row for each track, one column for each week, so every topic has its own place and nothing overlaps.
 *  Stars carry their code (F1, Q8); the full name shows for the picked topic and as a tooltip. Faint lines join each topic to those it
 *  needs, bright ones for the picked topic. */
const TRACK_ORDER = ['F', 'Q', 'L', 'N', 'V', 'D'];
function StarMap({ topics, byslug, selected, onSelect }: { topics: TopicLite[]; byslug: Map<string, Prog>; selected: string; onSelect: (s: string) => void }) {
  const GUTTER = 104, COL = 76, TOP = 34, STEP = 26, PAD = 22;
  const maxWeek = Math.max(...topics.map((t) => t.week));
  const W = GUTTER + maxWeek * COL + 12;
  const { lanes, pos, H } = useMemo(() => {
    const codes = [...new Set(topics.map((t) => t.trackCode))].sort((a, b) => (TRACK_ORDER.indexOf(a) + 99) % 99 - (TRACK_ORDER.indexOf(b) + 99) % 99 || a.localeCompare(b));
    const pos = new Map<string, { x: number; y: number }>();
    const lanes: { code: string; name: string; y: number; h: number }[] = [];
    let y = TOP;
    for (const code of codes) {
      const mine = topics.filter((t) => t.trackCode === code);
      const perCell = (w: number) => mine.filter((t) => t.week === w).sort((a, b) => a.position - b.position);
      const rowsNeeded = Math.max(1, ...Array.from({ length: maxWeek }, (_, i) => Math.ceil(perCell(i + 1).length / 3)));
      const h = PAD * 2 + (rowsNeeded - 1) * STEP;
      for (let w = 1; w <= maxWeek; w++) {
        const list = perCell(w);
        list.forEach((t, i) => {
          const row = Math.floor(i / 3), inRow = Math.min(3, list.length - row * 3);
          pos.set(t.slug, { x: GUTTER + (w - 0.5) * COL + (i % 3 - (inRow - 1) / 2) * 22, y: y + PAD + row * STEP });
        });
      }
      lanes.push({ code, name: mine[0]!.subject.split(' ')[0]!, y, h });
      y += h;
    }
    return { lanes, pos, H: y + 8 };
  }, [topics, maxWeek]);
  const colour = (s: string) => { const p = byslug.get(s)!; return NODE_COLOR[p.locked ? 'locked' : p.status]; };
  const sel = topics.find((t) => t.slug === selected);
  const near = new Set<string>(sel ? [sel.slug, ...sel.prerequisites, ...sel.unlocks] : []);
  const label = sel && pos.get(sel.slug);
  const pill = sel ? Math.min(sel.name.length * 6.6 + 18, 260) : 0;
  const px = label ? Math.max(pill / 2 + 4, Math.min(W - pill / 2 - 4, label.x)) : 0;
  const py = label ? (label.y > TOP + 40 ? label.y - 30 : label.y + 18) : 0;
  return (
    <div className="starmap">
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Star map of topics">
        {Array.from({ length: maxWeek }, (_, i) => <text key={i} x={GUTTER + (i + 0.5) * COL} y={20} textAnchor="middle" style={{ fontSize: 11, fill: '#8b94b2', fontWeight: 600 }}>Wk {i + 1}</text>)}
        {lanes.map((ln) => (
          <g key={ln.code}>
            <line x1={8} x2={W - 8} y1={ln.y} y2={ln.y} stroke="#2a3158" strokeWidth="1" />
            <text x={10} y={ln.y + ln.h / 2 + 4} style={{ fontSize: 12, fontWeight: 700, fill: '#c9cff0' }}>{ln.name}</text>
          </g>
        ))}
        {topics.flatMap((t) => t.prerequisites.map((r) => {
          const a = pos.get(r), b = pos.get(t.slug);
          if (!a || !b) return null;
          const hot = !!sel && (r === sel.slug || t.slug === sel.slug);
          return <line key={`${r}-${t.slug}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={hot ? '#a99bff' : '#6a5fe0'} strokeWidth={hot ? 2.2 : 1} opacity={hot ? 1 : 0.13} />;
        }))}
        {topics.map((t) => {
          const p = pos.get(t.slug)!, on = t.slug === selected, st = byslug.get(t.slug)!;
          return (
            <g key={t.slug} role="button" tabIndex={0} aria-label={`${t.code ?? ''} ${t.name}, ${st.locked ? 'locked' : st.status.replace('_', ' ')}`} aria-pressed={on}
              onClick={() => onSelect(t.slug)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(t.slug))}>
              <title>{`${t.code ? t.code + ' · ' : ''}${t.name}`}</title>
              <circle cx={p.x} cy={p.y} r={16} fill="transparent" />
              <circle cx={p.x} cy={p.y} r={on ? 11 : 7.5} fill={colour(t.slug)} stroke={on ? '#fff' : near.has(t.slug) ? '#a99bff' : 'none'} strokeWidth={on ? 3 : 2} />
              <text x={p.x} y={p.y + (on ? 24 : 20)} textAnchor="middle" style={{ fontSize: 10.5, fill: on || near.has(t.slug) ? '#fff' : '#aab2d6', fontWeight: on ? 700 : 500 }}>{t.code ?? ''}</text>
            </g>
          );
        })}
        {sel && label && (
          <g pointerEvents="none">
            <rect x={px - pill / 2} y={py - 12} width={pill} height={24} rx={12} fill="#fff" opacity={0.97} />
            <text x={px} y={py + 4} textAnchor="middle" style={{ fontSize: 12, fontWeight: 700, fill: '#10142f' }}>{sel.name.length > 38 ? `${sel.name.slice(0, 36)}…` : sel.name}</text>
          </g>
        )}
      </svg>
    </div>
  );
}

/* ---------------- L4 / L6  Topic ---------------- */
function Topic() {
  const { slug = '' } = useParams();
  const { user } = useSession();
  const { data, error, loading, reload } = useLoad(async () => {
    const [t, tp, all, sum] = await Promise.all([content.get(`/topics/${slug}`), progress.get(`/progress/topics/${slug}`), progress.get('/progress'), quiz.get('/practice/summary')]);
    const lesson = t.topic.status === 'ready' ? null : await content.get(`/topics/${slug}/lesson`);
    return { topic: t.topic, tp, all, sum, lesson };
  }, [slug]);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const { topic, tp, all, lesson } = data;
  const st = new Map<string, Prog>(all.topics.map((p: Prog) => [p.slug, p]));
  const count = data.sum.topics.find((x: any) => x.topicSlug === slug)?.questionCount ?? 0;
  const pace = tp.pace ?? { stage: 'steady', label: 'Steady', multiplier: 1.5, limitSeconds: Math.round(topic.targetSeconds * 1.5), toNext: null };
  const limit = pace.limitSeconds;
  const setBy = user?.memberships?.[0]?.programme ?? (user as any)?.student?.collegeName;
  const need = topic.prerequisites.filter((p: any) => (st.get(p.slug)?.status === 'not_started' || st.get(p.slug)?.status === 'learning'));

  const locked = tp.locked;
  const lessonLabel = tp.lessonChunksViewed > 0 && !tp.lessonCompleted ? 'Continue lesson' : 'Open lesson';
  const prep = topic.status === 'in_preparation';

  return (
    <div className="stack">
      <PageBar title="Topic" back="/app/constellation" />
      <div><p className="crumb">{topic.subject} · Week {topic.week}</p><h1 className="page-h">{topic.name}</h1>
        {prep ? <span className="pill amber big"><Icon name="clock" size={16} /> In preparation</span> : <StatusPill status={tp.status} locked={locked} big />}</div>

      <div className="two-col">
        <div className="stack">
          {prep ? (
            <section className="cardx"><h2>What the lesson will cover</h2><ol style={{ margin: 0, paddingLeft: 24, fontSize: '1.15rem', lineHeight: 1.9 }}>{lesson.outline.map((o: string) => <li key={o}>{o}</li>)}</ol></section>
          ) : (
            <>
              {locked && <Notice tone="warn" icon="lock" title="This topic is locked">It opens when {(tp.lock?.needs ?? need).map((n: any) => n.name).join(' and ')} reach{(tp.lock?.needs ?? need).length === 1 ? 'es' : ''} {tp.lock?.requiredLevel === 'mastered' ? 'Mastered' : 'Practised'}. {tp.requirement.replace('Practised: ', 'Practised means ')}.</Notice>}
              {!locked && tp.lock?.openedEarly && <Notice tone="info" icon="lock" title="Opened early">Your trainer opened this topic early: {tp.lock.openedEarly.reason}.</Notice>}
              <section className="cardx"><h2>Learn these first</h2>
                {topic.prerequisites.length ? <div className="chips-wrap">{topic.prerequisites.map((p: any) => <Link key={p.slug} to={`/app/topic/${p.slug}`} style={{ textDecoration: 'none' }}><StatusPill status={st.get(p.slug)!.status} locked={st.get(p.slug)!.locked} name={p.name} /></Link>)}</div> : <p className="subnote">Nothing. You can start here.</p>}
              </section>
              {topic.unlocks.length > 0 && (
                <section className="cardx"><h2>This opens next</h2>
                  <div className="chips-wrap">{topic.unlocks.map((u: any) => <Link key={u.slug} to={`/app/topic/${u.slug}`} style={{ textDecoration: 'none' }}><StatusPill status={st.get(u.slug)!.status} locked={st.get(u.slug)!.locked} name={u.name} /></Link>)}</div>
                  <p className="subnote" style={{ marginTop: 12 }}>They open when {topic.name} reaches {tp.requirement}.</p></section>
              )}
              <section className="cardx"><div className="kv"><div><small>Target time</small><b>{topic.targetSeconds} seconds a question</b></div><div><small>Your pace</small><b>{pace.label} · {limit} seconds</b></div></div>
                <p className="subnote" style={{ marginTop: 12 }}>{setBy ? `Set by ${setBy}. ` : 'Set by NEBRIQO. '}{pacePhrase(pace.stage)} gives you {pace.multiplier} times the target time.
                  {pace.toNext?.next ? ` You move up after ${pace.toNext.accuracyNeededPercent}% over ${pace.toNext.needed} questions at this pace (${pace.toNext.answered} so far, ${pace.toNext.accuracyPercent}%).` : ''}</p></section>
            </>
          )}
        </div>

        <aside className="cta-card cardx stack" aria-label="Next step">
          {prep ? (
            <>
              <h2>Practise meanwhile</h2>
              {count > 0 && !locked ? <><p className="subnote">{count} practice questions are ready for this topic.</p><Link className="btn block" to={`/app/practice/start/${slug}`}>Practise now</Link></>
                : <p className="subnote">{locked ? 'Practice opens once the topics it needs are practised.' : 'Practice questions for this topic are coming soon.'}</p>}
            </>
          ) : (
            <>
              <h2>{locked ? 'Not open yet' : 'Ready?'}</h2>
              <Link className="btn block" aria-disabled={locked} to={locked ? '#' : `/app/topic/${slug}/lesson`} onClick={(e) => locked && e.preventDefault()} style={locked ? { background: 'var(--disabled-bg)', borderColor: 'var(--disabled-bg)', color: 'var(--disabled-ink)' } : undefined}>{lessonLabel}</Link>
              {!locked && count > 0 && <Link className="btn outline block" to={`/app/practice/start/${slug}`}>Practise this topic</Link>}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

/* ---------------- L5  Lesson ---------------- */
const rich = (t: string) => t.split(/\*\*(.+?)\*\*/g).map((s, i) => (i % 2 ? <strong key={i}>{s}</strong> : s));
const norm = (s: string) => s.toLowerCase().replace(/[\s,₹%]/g, '').replace('−', '-');

function Worked({ b }: { b: any }) {
  const [v, setV] = useState('');
  const [checked, setChecked] = useState(false);
  const right = checked && norm(v) === norm(b.blank.answer);
  return (
    <div className="worked">
      <p className="cap">{b.title}</p>
      <p style={{ fontSize: '1.2rem' }}>{b.prompt}</p>
      {b.steps.map((s: string) => <p key={s} className="step">{s}</p>)}
      <div className="blank-row">
        <span>{b.blank.before}</span>
        <input aria-label="Your answer" inputMode="decimal" value={v} className={checked ? (right ? 'right' : 'wrong') : ''}
          onChange={(e) => { setV(e.target.value); setChecked(false); }} onBlur={() => v && setChecked(true)} onKeyDown={(e) => e.key === 'Enter' && v && setChecked(true)} />
        {b.blank.after && <span>{b.blank.after}</span>}
      </div>
      {checked && <p role="status" style={{ marginTop: 10, color: right ? 'var(--teal)' : 'var(--danger)', fontWeight: 600 }}>{right ? 'Yes, that is right.' : `Not quite. The answer is ${b.blank.answer}.`}</p>}
      {b.why && <p className="why"><b>Why?</b> {b.why.replace(/^Why\s*/i, '')}</p>}
    </div>
  );
}
function QuickCheck({ b }: { b: any }) {
  const [pick, setPick] = useState<string | null>(null);
  return (
    <div>
      <p className="qstem" style={{ fontSize: '1.4rem' }}>{b.question}</p>
      {b.options.map((o: string, i: number) => {
        const state = pick === null ? '' : o === b.answer ? 'right' : pick === o ? 'wrong' : '';
        return <button key={o} className={`option ${state}`} disabled={pick !== null} onClick={() => setPick(o)}><span className="letter">{'ABCD'[i]}</span><span className="txt">{o}</span>{state === 'right' && <span className="tag"><Icon name="check" size={16} /> Correct answer</span>}{state === 'wrong' && <span className="tag"><Icon name="close" size={16} /> Your answer</span>}</button>;
      })}
    </div>
  );
}
function Block({ b }: { b: any }) {
  switch (b.type) {
    case 'p': return <p className="body" style={{ marginBottom: 12 }}>{b.text}</p>;
    case 'callout': return <div className="callout">{b.lines.map((l: string) => <p key={l}>{rich(l)}</p>)}</div>;
    case 'formula': return <ul className="formula">{b.items.map((i: string) => <li key={i}>{i}</li>)}</ul>;
    case 'worked': return <Worked b={b} />;
    case 'quickcheck': return <QuickCheck b={b} />;
    default: return null;
  }
}

function Lesson() {
  const { slug = '' } = useParams();
  const nav = useNavigate();
  const { data, error, loading, reload } = useLoad(async () => {
    const [lesson, tp] = await Promise.all([content.get(`/topics/${slug}/lesson`), progress.get(`/progress/topics/${slug}`)]);
    return { lesson, tp };
  }, [slug]);
  const [idx, setIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  useEffect(() => {
    if (data?.lesson.ready && idx === null) setIdx(data.tp.lessonCompleted ? 0 : Math.min(data.tp.lessonChunksViewed, data.lesson.chunks.length - 1));
  }, [data, idx]);

  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  if (!data.lesson.ready) return <Navigate to={`/app/topic/${slug}`} replace />;
  if (data.tp.locked) return <Navigate to={`/app/topic/${slug}`} replace />;
  const chunks = data.lesson.chunks as { position: number; title: string; blocks: any[] }[];
  const i = idx ?? 0, last = i === chunks.length - 1, c = chunks[i];

  async function next() {
    setBusy(true); setErr(null);
    try {
      await progress.post('/progress/lesson', { topicSlug: slug, chunksViewed: i + 1 });
      if (last) nav(`/app/topic/${slug}`, { replace: true }); else { setIdx(i + 1); window.scrollTo(0, 0); }
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  return (
    <div className="lesson reader">
      <PageBar title={data.lesson.topic.name} back={`/app/topic/${slug}`} />
      <div className="lesson-bar" aria-label="Lesson progress">{chunks.map((ch, n) => <div key={ch.position} className={n < i ? 'done' : n === i ? 'now' : ''} aria-current={n === i ? 'step' : undefined}>{ch.title}</div>)}</div>
      <h1>{c.title}</h1>
      {c.blocks.map((b, n) => <Block key={`${i}-${n}`} b={b} />)}
      {err && <Notice tone="err">{err.message}</Notice>}
      <div className="sticky-cta" style={{ display: 'flex', gap: 12 }}>
        {i > 0 && <button className="btn outline" style={{ minHeight: 56 }} aria-label="Previous part" onClick={() => setIdx(i - 1)}><Icon name="back" /></button>}
        <button className="btn block" style={{ flex: 1 }} disabled={busy} onClick={() => void next()}>{busy ? 'Saving…' : last ? 'Finish lesson' : 'Check your understanding'}</button>
      </div>
    </div>
  );
}

/* ---------------- Practice: list, start, run (L7), results (L8) ---------------- */
function PracticeList() {
  const { data, error, loading, reload } = useLoad(async () => {
    const [t, p, s] = await Promise.all([content.get('/topics'), progress.get('/progress'), quiz.get('/practice/summary')]);
    return { topics: t.topics as TopicLite[], prog: new Map<string, Prog>(p.topics.map((x: Prog) => [x.slug, x])), counts: new Map<string, number>(s.topics.map((x: any) => [x.topicSlug, x.questionCount])) };
  }, []);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const list = data.topics.filter((t) => data.counts.has(t.slug));
  return (
    <div className="narrow-ok stack">
      <h1 className="page-h">Practice</h1>
      <p className="subnote">Pick a topic. Each round has up to 10 questions, and wrong answers show the mistake behind them.</p>
      <div className="card-grid">{list.map((t) => {
        const p = data.prog.get(t.slug)!;
        return (
          <section key={t.slug} className="cardx sel-card">
            <div><h2 style={{ marginBottom: 8 }}>{t.name}</h2><StatusPill status={p.status} locked={p.locked} /> <span className="subnote" style={{ marginLeft: 8 }}>{data.counts.get(t.slug)} questions</span></div>
            {p.locked ? <span className="subnote">Opens after its prerequisites</span> : <Link className="btn" to={`/app/practice/start/${t.slug}`}>Practise</Link>}
          </section>
        );
      })}</div>
    </div>
  );
}

function PracticeStart() {
  const { slug = '' } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const [err, setErr] = useState<ApiError | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    quiz.post('/practice/sessions', { topicSlug: slug, count: Number(sp.get('count') || 10) })
      .then((r) => nav(`/app/practice/s/${r.session.id}`, { replace: true }))
      .catch((e) => setErr(e));
  }, [slug, sp, nav]);
  if (err) return (
    <div className="narrow-ok stack"><PageBar title="Practice" back={`/app/topic/${slug}`} />
      <Notice tone={err.code === 'TOPIC_LOCKED' ? 'warn' : 'err'} icon={err.code === 'TOPIC_LOCKED' ? 'lock' : 'alert'} title={err.code === 'TOPIC_LOCKED' ? 'This topic is locked' : err.code === 'NO_QUESTIONS' ? 'No questions yet' : 'Could not start'}>{err.message}</Notice>
      <Link className="btn outline" to={`/app/topic/${slug}`}>Back to the topic</Link></div>
  );
  return <Loading />;
}

type Fb = { chosen: string; correctKey: string; correct: boolean; mistake: { title: string; why: string | null } | null; shortcut: string | null };

function PracticeRun() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { data, error, loading, reload } = useLoad(() => quiz.get(`/practice/sessions/${id}`), [id]);
  const slug: string | undefined = data?.session.topicSlug;
  const topic = useLoad(() => (slug ? content.get(`/topics/${slug}`) : Promise.resolve(null)), [slug]);
  const [idx, setIdx] = useState<number | null>(null);
  const [fb, setFb] = useState<Fb | null>(null);
  const [sure, setSure] = useState(true);
  const [secs, setSecs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [answered, setAnswered] = useState(0);
  const t0 = useRef(Date.now());

  useEffect(() => {
    if (!data || idx !== null) return;
    const done = new Set(data.answers.map((a: any) => a.questionId));
    const first = data.questions.findIndex((q: any) => !done.has(q.id));
    setAnswered(done.size);
    setIdx(first === -1 ? data.questions.length : first);
  }, [data, idx]);
  useEffect(() => {
    if (fb || idx === null) return;
    t0.current = Date.now(); setSecs(0);
    const t = setInterval(() => setSecs(Math.floor((Date.now() - t0.current) / 1000)), 500);
    return () => clearInterval(t);
  }, [idx, fb]);

  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const total = data.questions.length;
  const finish = async () => {
    setBusy(true); setErr(null);
    try { await quiz.post(`/practice/sessions/${id}/complete`); nav(`/app/practice/results/${id}`, { replace: true }); }
    catch (e) { setErr(e as ApiError); setBusy(false); }
  };
  if (idx !== null && idx >= total) { void (busy ? 0 : finish()); return <Loading />; }
  if (idx === null) return <Loading />;
  const q = data.questions[idx];
  const limit = data.session.limitSeconds;

  async function choose(key: string) {
    if (fb || busy) return;
    setBusy(true); setErr(null);
    try {
      const seconds = Math.floor((Date.now() - t0.current) / 1000);
      const r = await quiz.post(`/practice/sessions/${id}/answer`, { questionId: q.id, optionKey: key, sure, seconds });
      setFb({ chosen: key, correctKey: r.correctKey, correct: r.correct, mistake: r.mistake, shortcut: r.shortcut });
      setAnswered(r.answered); setSecs(seconds);
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  const go = () => { if (idx + 1 >= total) void finish(); else { setIdx(idx + 1); setFb(null); setSure(true); } };

  return (
    <div className="practice-wrap">
      <PageBar title={`Practice · ${topic.data?.topic.name ?? ''}`} back={slug ? `/app/topic/${slug}` : undefined} />
      <div className="qmeta"><span>Question {idx + 1} of {total} · {pacePhrase(data.session.pace)}</span><span className={`timer${secs > limit ? ' over' : ''}`}><Icon name="clock" size={18} /> {mmss(secs)} of {mmss(limit)}</span></div>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered}><i style={{ width: `${((idx + (fb ? 1 : 0)) / total) * 100}%` }} /></div>
      <h1 className="qstem">{q.stem}</h1>
      <div className="sure"><span>How sure are you?</span>
        <button className="chip" aria-pressed={sure} disabled={!!fb} onClick={() => setSure(true)}>Sure</button>
        <button className="chip" aria-pressed={!sure} disabled={!!fb} onClick={() => setSure(false)}>Not sure</button></div>
      <div className="options">{q.options.map((o: any) => {
        const state = !fb ? '' : o.key === fb.correctKey ? 'right' : o.key === fb.chosen ? 'wrong' : '';
        return (
          <button key={o.key} className={`option ${state}`} disabled={!!fb || busy} onClick={() => void choose(o.key)}>
            <span className="letter">{o.key}</span><span className="txt">{o.text}</span>
            {state === 'right' && <span className="tag"><Icon name="check" size={16} /> Correct answer</span>}
            {state === 'wrong' && <span className="tag"><Icon name="close" size={16} /> Your answer</span>}
          </button>
        );
      })}</div>
      {err && <Notice tone={err.status === 409 ? 'warn' : 'err'}>{err.message}</Notice>}
      {fb && (
        <div aria-live="polite">
          {fb.correct
            ? <div className="ok-card"><h3>Correct</h3>{fb.shortcut && <p><b>Shortcut:</b> {fb.shortcut}</p>}</div>
            : <div className="mistake-card"><h3>{fb.mistake ? `The mistake: ${fb.mistake.title}` : 'Not quite'}</h3>{fb.mistake?.why && <p>{fb.mistake.why}</p>}{fb.shortcut && <p className="sc"><b>Shortcut:</b> {fb.shortcut}</p>}</div>}
          <button className="btn block" disabled={busy} onClick={go}>{idx + 1 >= total ? 'See results' : 'Next question'}</button>
          {idx + 1 < total && <button className="link-btn" style={{ display: 'block', margin: '12px auto 0' }} disabled={busy} onClick={() => void finish()}>See results</button>}
        </div>
      )}
    </div>
  );
}

function Results() {
  const { id = '' } = useParams();
  const { data: r, error, loading, reload } = useLoad(() => quiz.get(`/practice/sessions/${id}/results`), [id]);
  const topic = useLoad(() => (r ? content.get(`/topics/${r.topicSlug}`) : Promise.resolve(null)), [r?.topicSlug]);
  if (loading && !r) return <Loading />;
  if (error || !r) return <Problem error={error} onRetry={reload} />;
  const pr = r.progress;
  const name = topic.data?.topic.name ?? '';
  const pct = Math.min(100, (r.medianSeconds / r.limitSeconds) * 100);
  return (
    <div className="practice-wrap stack">
      <PageBar title="Results" back="/app" />
      <div><p className="ey-green">Orbit Complete</p><h1 className="page-h big-score">{r.correct} of {r.total} correct</h1><p className="subnote" style={{ fontSize: '1.1rem' }}>{name} · {pacePhrase(r.pace)} · {r.minutes} {r.minutes === 1 ? 'minute' : 'minutes'}</p></div>

      {pr?.newStatus ? (
        <div className="star-card"><Icon name="star" size={40} /><div><p className="ey">New Star</p><h2>{name} is now {pr.newStatus === 'practised' ? 'Practised' : pr.newStatus === 'mastered' ? 'Mastered' : 'Retained'}</h2><p>{pr.accuracyPercent}% over your last {pr.window} questions.</p></div></div>
      ) : pr ? (
        <section className="cardx"><h2>Keep going</h2><p className="subnote">{pr.answeredTotal} {pr.answeredTotal === 1 ? 'question' : 'questions'} answered in {name} so far, {pr.accuracyPercent}% over the last {pr.window}. {pr.requirement}.</p></section>
      ) : <Notice tone="warn">Your answers are saved, but your topic status could not be updated just now.</Notice>}
      {pr?.paceChange && <section className="cardx"><h2>Moving up to {pr.paceChange.label}</h2><p className="subnote">You answered well enough at your last pace. The next practice in {name} gives you less time per question.</p></section>}

      <div className="card-grid"><section className="cardx"><h2>Speed</h2>
        <div className="row-between" style={{ alignItems: 'center', gap: 14 }}><div className="progress" style={{ flex: 1 }}><i style={{ width: `${pct}%` }} /></div><span className="subnote">{r.medianSeconds} s</span></div>
        <p className="subnote" style={{ marginTop: 10 }}>Median {r.medianSeconds} seconds against a {r.limitSeconds}-second limit. Target is {r.targetSeconds} seconds.</p></section>

      {r.sureWrong.length > 0 && (
        <section className="cardx line-card"><Icon name="alert" size={28} /><div><h3>{r.sureWrong.length} sure but wrong</h3>{r.sureWrong.map((s: any) => <p key={s.questionNo}>Question {s.questionNo}: {s.mistake}.</p>)}</div></section>
      )}
      {pr?.topicsOpened?.length > 0 && (
        <section className="cardx"><h2>Topics opened</h2><div className="chips-wrap">{pr.topicsOpened.map((t: any) => <Link key={t.slug} to={`/app/topic/${t.slug}`} style={{ textDecoration: 'none' }}><StatusPill status="not_started" name={t.name} /></Link>)}</div></section>
      )}
      </div>
      <Link className="btn block" style={{ maxWidth: 420 }} to="/app">Back to today’s plan</Link>
    </div>
  );
}

/* ---------------- Not built yet / empty ---------------- */
const Soon = ({ title, text }: { title: string; text: string }) => (
  <div className="narrow-ok stack"><h1 className="page-h">{title}</h1><Notice tone="info" title="Coming in a later phase">{text}</Notice></div>
);
const Notifications = () => (
  <div className="narrow-ok stack"><PageBar title="Notifications" /><div className="big-state"><div className="ic"><Icon name="bell" size={34} /></div><h1>Nothing new</h1><p>When there is something for you, it will show up here.</p></div></div>
);

export function LearnerApp() {
  return (
    <Shell>
      <Routes>
        <Route index element={<Home />} />
        <Route path="constellation" element={<Constellation />} />
        <Route path="topic/:slug" element={<Topic />} />
        <Route path="topic/:slug/lesson" element={<Lesson />} />
        <Route path="practice" element={<PracticeList />} />
        <Route path="practice/start/:slug" element={<PracticeStart />} />
        <Route path="practice/s/:id" element={<PracticeRun />} />
        <Route path="practice/results/:id" element={<Results />} />
        <Route path="tests" element={<Soon title="Tests" text="Baseline, topic and mock tests arrive next." />} />
        <Route path="progress" element={<Soon title="Progress" text="Trends by week and topic arrive after tests." />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<div className="narrow-ok stack"><PageBar title="Profile" back="/app" /><ProfileView /></div>} />
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    </Shell>
  );
}
