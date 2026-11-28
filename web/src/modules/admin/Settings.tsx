import { useEffect, useMemo, useState } from 'react';
import { ApiError, svc } from '../../lib/api';
import { Notice, useLoad } from '../../components/ui';
import { Loading, PageHead, Problem, api, useToast } from '../../shell/kit';

const content = svc('content');

type Item = { key: string; group: string; label: string; help: string | null; type: 'int' | 'number' | 'ratio' | 'enum' | 'intArray' | 'company'; min: number | null; max: number | null; options: string[] | null;
  assumed: boolean; value: any; source: string; overridden: boolean; inherited: any; default: any };
type Target = { slug: string; code: string | null; name: string; trackCode: string; week: number; drill: boolean; appTarget: number | null; value: number | null; source: string; overridden: boolean; inherited: number | null };
type View = { level: Level; scopeId: string; company: string | null; batchId: string | null; items: Item[]; targets: Target[]; companies: string[] };
type Level = 'app' | 'company' | 'batch' | 'student';

const LEVELS: { value: Level; label: string; blurb: string }[] = [
  { value: 'app', label: 'Everyone', blurb: 'The default for every student, unless a company, batch or student has its own value.' },
  { value: 'company', label: 'A company', blurb: 'Target times for one recruiter. They apply to batches and students whose target company is set to it.' },
  { value: 'batch', label: 'A batch', blurb: 'Values for one batch. A stricter programme can raise the bar here. Set the batch\'s target company here too.' },
  { value: 'student', label: 'One student', blurb: 'The most specific level: it beats the batch, the company and everyone.' },
];
const SOURCE: Record<string, string> = { default: 'the specification default', app: 'the default for everyone', company: 'the company', batch: 'the batch', student: 'this student' };
const GROUP_ORDER = ['Target company', 'Practised', 'Mastered', 'Retained', 'Spaced review', 'Mistakes', 'Placement', 'Study plan', 'Unlocking', 'Pace stages', 'Speed report'];
const ENUM_LABEL: Record<string, string> = { learning: 'Learning', steady: 'Steady', test: 'Test pace', exam_ready: 'Exam ready', practised: 'Practised', mastered: 'Mastered' };
const pct = (v: number) => Math.round(v * 1000) / 10;

function show(i: Item, v: any) {
  if (v === null || v === undefined) return 'none';
  if (i.type === 'ratio') return `${pct(v)}%`;
  if (i.type === 'intArray') return v.join(', ');
  if (i.type === 'enum') return ENUM_LABEL[v] ?? v;
  return String(v);
}

function ListInput({ value, onChange, id }: { value: number[]; onChange: (v: number[]) => void; id: string }) {
  const [text, setText] = useState(value.join(', '));
  useEffect(() => { setText(value.join(', ')); }, [value.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  return <input id={id} className="input" value={text} inputMode="numeric" onChange={(e) => { setText(e.target.value); onChange(e.target.value.split(',').map((x) => x.trim()).filter(Boolean).map(Number)); }} />;
}

type Co = { code: string; name: string };
function SettingRow({ item, value, onChange, onReset, level, companies }: { item: Item; value: any; onChange: (v: any) => void; onReset: () => void; level: Level; companies: Co[] }) {
  const id = `s-${item.key}`;
  const changedHere = item.overridden;
  let control;
  if (item.type === 'ratio') control = <input id={id} className="input" type="number" min={10} max={100} step={1} value={value === null ? '' : pct(value)} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value) / 100)} />;
  else if (item.type === 'int' || item.type === 'number') control = <input id={id} className="input" type="number" min={item.min ?? undefined} max={item.max ?? undefined} step={item.type === 'number' ? 0.05 : 1} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} />;
  else if (item.type === 'enum') control = <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>{item.options!.map((o) => <option key={o} value={o}>{ENUM_LABEL[o] ?? o}</option>)}</select>;
  else if (item.type === 'company') control = <select id={id} className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}><option value="">None</option>{companies.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select>;
  else control = <ListInput id={id} value={value ?? []} onChange={onChange} />;
  return (
    <div className="setrow">
      <div className="setlabel"><label htmlFor={id}>{item.label}</label>{item.assumed && <span className="badge" title="The specification does not give this value. CCC should confirm it.">to confirm</span>}
        {item.help && <div className="sub">{item.help}</div>}</div>
      <div className="setctl">{control}
        <div className="sub">{changedHere ? <>Changed here. <button className="link-btn" onClick={onReset}>Use {level === 'app' ? 'the specification default' : show(item, item.inherited)}</button></> : <>Uses {SOURCE[item.source] ?? item.source}{level === 'app' ? '' : ''}.</>}</div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const toast = useToast();
  const [level, setLevel] = useState<Level>('app');
  const [company, setCompany] = useState('');
  const cos = useLoad(async () => ((await content.get('/company-patterns')).patterns as Co[]), []);
  const companies = cos.data ?? [];
  useEffect(() => { if (!company && companies.length) setCompany(companies[0].code); }, [company, companies.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [batchId, setBatchId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [tab, setTab] = useState<'rules' | 'targets'>('rules');
  const [draft, setDraft] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [find, setFind] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  const batches = useLoad(async () => ((await api.get('/admin/batches')).batches as any[]), []);
  const students = useLoad(async () => (level === 'student' && batchId ? ((await api.get(`/admin/batches/${batchId}/students?limit=100`)).students as any[]).filter((s) => s.userId) : []), [level, batchId]);
  const scopeId = level === 'app' ? '' : level === 'company' ? company : level === 'batch' ? batchId : studentId;
  const ready = level === 'app' || level === 'company' || !!scopeId;
  const view = useLoad(async () => (ready ? (await content.get(`/admin/settings?level=${level}&scopeId=${encodeURIComponent(scopeId)}`)) as View : null), [level, scopeId]);
  const history = useLoad(async () => (showHistory ? ((await content.get('/admin/settings/history?limit=25')).entries as any[]) : []), [showHistory]);
  useEffect(() => { setDraft({}); setErr(null); }, [level, scopeId]);
  useEffect(() => { if (level === 'app') setTab('rules'); }, [level]);

  const dirty = Object.keys(draft).length > 0;
  const groups = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of view.data?.items ?? []) m.set(i.group, [...(m.get(i.group) ?? []), i]);
    return [...m.entries()].sort((a, b) => GROUP_ORDER.indexOf(a[0]) - GROUP_ORDER.indexOf(b[0]));
  }, [view.data]);

  async function save() {
    setBusy(true); setErr(null);
    try { await content.put('/admin/settings', { level, scopeId, values: draft }); setDraft({}); toast('Settings saved'); view.reload(); if (showHistory) history.reload(); }
    catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }
  const stage = (key: string, v: any) => setDraft((d) => ({ ...d, [key]: v }));
  const reset = (key: string) => setDraft((d) => ({ ...d, [key]: null }));
  const current = (i: Item) => (i.key in draft ? (draft[i.key] === null ? i.inherited : draft[i.key]) : i.value);

  const blurb = LEVELS.find((l) => l.value === level)!.blurb;
  const targets = (view.data?.targets ?? []).filter((t) => `${t.code ?? ''} ${t.name}`.toLowerCase().includes(find.trim().toLowerCase()));

  return (
    <div className="stack">
      <PageHead title="Mastery and speed"><button className="btn" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : dirty ? `Save ${Object.keys(draft).length} change${Object.keys(draft).length > 1 ? 's' : ''}` : 'Save changes'}</button></PageHead>
      <p className="subnote">How a topic reaches Practised, Mastered and Retained, how spaced review is timed, how the pace stages work, and the target time per question. The most specific level wins: a student beats their batch, which beats the company, which beats everyone.</p>

      <div className="card stack">
        <div className="chips-wrap" role="group" aria-label="Who the settings are for">{LEVELS.map((l) => <button key={l.value} className="chip" aria-pressed={level === l.value} onClick={() => setLevel(l.value)}>{l.label}</button>)}</div>
        <p className="subnote">{blurb}</p>
        {level === 'company' && <select className="input" aria-label="Company" value={company} onChange={(e) => setCompany(e.target.value)} style={{ maxWidth: 280 }}>{companies.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select>}
        {(level === 'batch' || level === 'student') && (
          <div className="row2">
            <select className="input" aria-label="Batch" value={batchId} onChange={(e) => { setBatchId(e.target.value); setStudentId(''); }}>
              <option value="">Choose a batch</option>{(batches.data ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.collegeName} · {b.name}</option>)}</select>
            {level === 'student' && <select className="input" aria-label="Student" value={studentId} disabled={!batchId} onChange={(e) => setStudentId(e.target.value)}>
              <option value="">{batchId ? 'Choose a student' : 'Choose a batch first'}</option>{(students.data ?? []).map((s: any) => <option key={s.userId} value={s.userId}>{s.rollNumber} · {s.fullName}</option>)}</select>}
          </div>
        )}
        {level === 'student' && batchId && students.data && students.data.length === 0 && <Notice tone="info">No student in this batch has signed in yet. A student appears here after they join.</Notice>}
      </div>

      {!ready ? <Notice tone="info" title="Choose who these settings are for">Pick a {level === 'batch' ? 'batch' : 'batch and student'} above.</Notice>
        : view.loading && !view.data ? <Loading />
        : view.error || !view.data ? <Problem error={view.error} onRetry={view.reload} />
        : (
          <>
            {level !== 'app' && <p className="subnote">{view.data.company && level !== 'company' ? <>Target company: <b>{view.data.company}</b>. </> : null}Fields marked "Uses…" show the value that applies today and where it comes from; change one to give this {level === 'company' ? 'company' : level} its own value.</p>}
            {level !== 'app' && (
              <div className="chips-wrap"><button className="chip" aria-pressed={tab === 'rules'} onClick={() => setTab('rules')}>Rules</button><button className="chip" aria-pressed={tab === 'targets'} onClick={() => setTab('targets')}>Target times ({view.data.targets.length})</button></div>
            )}
            {err && <Notice tone="err" title="Not saved">{err.errors.length > 1 ? <ul style={{ margin: 0, paddingLeft: 18 }}>{err.errors.map((e, i) => <li key={i}>{e.message}</li>)}</ul> : err.message}</Notice>}

            {tab === 'rules'
              ? groups.map(([name, items]) => (
                <section key={name} className="card">
                  <h2 className="seth">{name}</h2>
                  {items.map((i) => <SettingRow key={i.key} item={i} level={level} companies={companies} value={current(i)} onChange={(v) => stage(i.key, v)} onReset={() => reset(i.key)} />)}
                </section>))
              : (
                <section className="card">
                  <h2 className="seth">Target time per question</h2>
                  <p className="subnote">Leave a box empty to use the time shown on the right. Foundations topics are drills (no seconds per question); give one seconds here only if this {level === 'company' ? 'company' : level} needs a timed target.</p>
                  <div className="toolbar"><input className="input" placeholder="Search by code or name" aria-label="Search topics" value={find} onChange={(e) => setFind(e.target.value)} style={{ maxWidth: 280 }} /></div>
                  <div className="tablewrap"><table className="tbl" style={{ minWidth: 640 }}>
                    <thead><tr><th>Code</th><th>Topic</th><th>Roadmap time</th><th>Time here</th><th>Now uses</th></tr></thead>
                    <tbody>{targets.map((t) => {
                      const k = `target.${t.slug}`;
                      const staged = k in draft;
                      const val = staged ? draft[k] : t.overridden ? t.value : null;
                      return (
                        <tr key={t.slug}>
                          <td><b>{t.code ?? '—'}</b></td><td>{t.name}</td><td>{t.drill ? <span className="badge">Drill</span> : `${t.appTarget} s`}</td>
                          <td style={{ width: 150 }}><input className="input" type="number" min={5} max={900} aria-label={`Seconds for ${t.name}`} placeholder={t.inherited === null ? 'Drill' : String(t.inherited)} value={val ?? ''}
                            onChange={(e) => stage(k, e.target.value === '' ? null : Number(e.target.value))} /></td>
                          <td className="sub">{staged ? (draft[k] === null ? 'Back to the inherited time' : 'Unsaved') : t.overridden ? `${t.value} s (${SOURCE[t.source]})` : t.source !== 'default' ? `${t.value} s (${SOURCE[t.source]})` : t.drill ? 'Drill' : `${t.appTarget} s`}</td>
                        </tr>);
                    })}</tbody>
                  </table></div>
                </section>
              )}
          </>
        )}

      <div>
        <button className="link-btn" onClick={() => setShowHistory(!showHistory)}>{showHistory ? 'Hide recent changes' : 'Show recent changes'}</button>
        {showHistory && (history.loading ? <Loading /> : (history.data ?? []).length === 0 ? <p className="subnote">Nothing has been changed yet.</p> : (
          <div className="tablewrap"><table className="tbl" style={{ minWidth: 640 }}><thead><tr><th>When</th><th>For</th><th>Setting</th><th>Was</th><th>Now</th></tr></thead>
            <tbody>{(history.data ?? []).map((h: any) => (
              <tr key={h.id}><td>{new Date(h.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td>
                <td className="sub">{h.level === 'app' ? 'Everyone' : `${h.level} ${String(h.scopeId).slice(0, 8)}`}</td><td>{h.key}</td>
                <td className="sub">{h.old === null ? 'inherited' : JSON.stringify(h.old)}</td><td>{h.new === null ? 'back to inherited' : JSON.stringify(h.new)}</td></tr>))}</tbody></table></div>
        ))}
      </div>
    </div>
  );
}
