import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../lib/api';
import { Chips, Field, Notice, TextInput, useLoad } from '../../components/ui';
import { Loading, PageHead, Problem, useToast } from '../../shell/kit';
import type { ItemView } from './ItemPage';
import { ConceptForm, ExampleForm, FormulaForm, blankConcept, blankExample, blankFormula, type Concept, type Example, type FormulaItem } from './Lesson';
import { KEYS, TYPE_LABEL, TopicSelect, isItemType, studio, useTopics, type ItemType, type Mistake } from './shared';

type Opt = { text: string; mistakeCode: string | null; careless: boolean; why: string };
type Q = { stem: string; options: Opt[]; answer: string | null; solution: string; hint: string; shortcut: string; level: number; targetSeconds: number | null; examTag: string; campusRelevance: string | null; pool: string; dataSet: string };
type M = { code: string; title: string; description: string; example: string; remedialLesson: string };

const blankOption = (): Opt => ({ text: '', mistakeCode: null, careless: false, why: '' });
const blankQ = (): Q => ({ stem: '', options: [blankOption(), blankOption(), blankOption(), blankOption()], answer: null, solution: '', hint: '', shortcut: '', level: 1, targetSeconds: null, examTag: '', campusRelevance: null, pool: 'practice', dataSet: '' });
const blankM = (): M => ({ code: '', title: '', description: '', example: '', remedialLesson: '' });

const Area = ({ value, onChange, rows = 2, label, placeholder }: { value: string; onChange: (v: string) => void; rows?: number; label: string; placeholder?: string }) => (
  <textarea className="input" aria-label={label} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} style={{ height: 'auto', padding: 12 }} />
);

/** Write or change a question or a mistake. A draft can be saved unfinished; sending it for review checks that it is complete. */
export function EditorPage() {
  const { id: routeId } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const topics = useTopics();
  const existing = useLoad(async () => (routeId ? ((await studio.get(`/items/${routeId}`)) as ItemView) : null), [routeId]);
  const lib = useLoad(async () => (await studio.get('/library')).mistakes as Mistake[], []);

  const [savedId, setSavedId] = useState<string | undefined>(routeId);
  const wanted = sp.get('type');
  const [type, setType] = useState<ItemType>(isItemType(wanted) ? wanted : 'question');
  const [concept, setConcept] = useState<Concept>(blankConcept);
  const [formula, setFormula] = useState<FormulaItem>(blankFormula);
  const [example, setExample] = useState<Example>(blankExample);
  const [topic, setTopic] = useState(sp.get('topic') ?? '');
  const [q, setQ] = useState<Q>(blankQ);
  const [m, setM] = useState<M>(blankM);
  const [rights, setRights] = useState('owned');
  const [source, setSource] = useState({ title: '', page: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);

  useEffect(() => {
    const it = existing.data?.item;
    if (!it) return;
    setType(it.type); setTopic(it.topicSlug); setRights(it.rights); setSource({ title: it.sourceTitle ?? '', page: it.sourcePage ?? '' });
    if (it.type === 'question') setQ({ ...blankQ(), ...it.data });
    else if (it.type === 'misconception') setM({ ...blankM(), ...it.data });
    else if (it.type === 'concept_note') setConcept({ ...blankConcept(), ...it.data });
    else if (it.type === 'formula_card') setFormula({ ...blankFormula(), ...it.data });
    else setExample({ ...blankExample(), ...it.data });
  }, [existing.data]);

  if (routeId && existing.loading && !existing.data) return <Loading />;
  if (routeId && (existing.error || !existing.data)) return <Problem error={existing.error} onRetry={existing.reload} />;
  if (existing.data && !existing.data.actions.includes('edit')) return <div className="stack"><PageHead title="Cannot edit" /><Notice tone="info">This item cannot be changed in its current state. <Link to={`/app/items/${routeId}`}>Back to the item</Link></Notice></div>;
  const codeFixed = !!existing.data?.item.publishedVersion;
  const inReview = existing.data?.item.status === 'in_review';

  const opt = (i: number, patch: Partial<Opt>) => setQ({ ...q, options: q.options.map((o, n) => (n === i ? { ...o, ...patch } : o)) });
  const library = lib.data ?? [];
  const here = library.filter((x) => x.topicSlug === topic), elsewhere = library.filter((x) => x.topicSlug !== topic);

  async function save(send: boolean) {
    if (!topic) { setErr(new ApiError(400, { error: 'Choose a topic first.' })); return; }
    setBusy(true); setErr(null);
    const data = type === 'question' ? { ...q, targetSeconds: q.targetSeconds || null } : type === 'misconception' ? m : type === 'concept_note' ? concept : type === 'formula_card' ? formula : example;
    const body = { topicSlug: topic, data, rights, sourceTitle: source.title.trim() || null, sourcePage: source.page.trim() || null };
    try {
      let id = savedId;
      if (id) await studio.put(`/items/${id}`, body);
      // A new draft now has its own address, so reloading the page returns to it instead of starting another one.
      else { id = ((await studio.post('/items', { ...body, type })) as ItemView).item.id; setSavedId(id); window.history.replaceState(window.history.state, '', `/app/items/${id}/edit`); }
      if (send) await studio.post(`/items/${id}/submit`);
      toast(send ? 'Sent for review' : 'Saved');
      nav(`/app/items/${id}`);
    } catch (x) { setErr(x as ApiError); setBusy(false); window.scrollTo({ top: 0 }); }
  }
  const onSubmit = (e: FormEvent) => { e.preventDefault(); void save(false); };

  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <PageHead title={`${savedId ? 'Edit' : 'New'} ${TYPE_LABEL[type].toLowerCase()}`} crumbs={<><Link to="/app/items">Content</Link>{savedId && <> / <Link to={`/app/items/${savedId}`}>Item</Link></>}</>} />
      {err && <Notice tone="err" title={err.code === 'ITEM_INVALID' ? 'Saved as a draft. Fix these before sending it for review' : 'Not saved'}>{err.errors.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{err.errors.map((e, i) => <li key={i}>{e.message}</li>)}</ul> : err.message}</Notice>}

      <section className="card">
        <div className="row2">
          <Field label="Topic"><TopicSelect value={topic} onChange={setTopic} tracks={topics.tracks} topics={topics.topics} /></Field>
          {type === 'question' && <Field label="Difficulty (your estimate)"><Chips options={[{ value: '1', label: 'Easy' }, { value: '2', label: 'Medium' }, { value: '3', label: 'Hard' }]} value={String(q.level)} onChange={(v) => setQ({ ...q, level: Number(v) })} /></Field>}
        </div>
      </section>

      {type === 'question' ? (
        <>
          <section className="card">
            <Field label="Question"><Area label="Question" rows={3} value={q.stem} onChange={(v) => setQ({ ...q, stem: v })} /></Field>
            <h2 className="seth">Options</h2>
            <p className="subnote">Mark the correct one. For every wrong one, say which mistake leads a student to it, or that it is a careless slip.</p>
            {q.options.map((o, i) => {
              const right = q.answer === KEYS[i];
              const chosen = library.find((x) => x.code === o.mistakeCode);
              return (
                <div key={i} className="optbox">
                  <div className="optline">
                    <b>{KEYS[i]}</b>
                    <TextInput aria-label={`Option ${KEYS[i]}`} value={o.text} onChange={(e) => opt(i, { text: e.target.value })} />
                    <label className="check" style={{ margin: 0, whiteSpace: 'nowrap' }}><input type="radio" name="answer" checked={right} onChange={() => setQ({ ...q, answer: KEYS[i], options: q.options.map((x, n) => (n === i ? { ...x, mistakeCode: null, careless: false, why: '' } : x)) })} /><span>Correct</span></label>
                  </div>
                  {!right && (
                    <div className="optwhy">
                      <select className="input" aria-label={`Mistake behind option ${KEYS[i]}`} value={o.careless ? '__slip' : o.mistakeCode ?? ''} onChange={(e) => opt(i, e.target.value === '__slip' ? { careless: true, mistakeCode: null } : { careless: false, mistakeCode: e.target.value || null })}>
                        <option value="">Why would a student choose this?</option>
                        <option value="__slip">Careless slip (no particular mistake)</option>
                        {here.length > 0 && <optgroup label="Mistakes of this topic">{here.map((x) => <option key={x.code} value={x.code}>{x.code} · {x.title}</option>)}</optgroup>}
                        <optgroup label="Other topics">{elsewhere.map((x) => <option key={x.code} value={x.code}>{x.code} · {x.title}</option>)}</optgroup>
                        {o.mistakeCode && !chosen && <option value={o.mistakeCode}>{o.mistakeCode} (not in the library)</option>}
                      </select>
                      {!o.careless && o.mistakeCode && <Area label={`Explanation for option ${KEYS[i]}`} value={o.why} onChange={(v) => opt(i, { why: v })} placeholder={chosen ? `Leave empty to use: ${chosen.description}` : 'Explain the mistake to the student'} />}
                    </div>
                  )}
                </div>
              );
            })}
            <div style={{ display: 'flex', gap: 14 }}>
              {q.options.length < 5 && <button type="button" className="link-btn" onClick={() => setQ({ ...q, options: [...q.options, blankOption()] })}>Add a fifth option</button>}
              {q.options.length > 4 && <button type="button" className="link-btn danger" onClick={() => setQ({ ...q, options: q.options.slice(0, 4), answer: q.answer === 'E' ? null : q.answer })}>Remove option E</button>}
              <Link className="link-btn" to="/app/items/new?type=misconception" target="_blank">Propose a new mistake</Link>
            </div>
          </section>
          <section className="card">
            <Field label="Worked solution" hint="Shown to the student after answering."><Area label="Worked solution" rows={3} value={q.solution} onChange={(v) => setQ({ ...q, solution: v })} /></Field>
            <Field label="Hint (optional)"><TextInput value={q.hint} onChange={(e) => setQ({ ...q, hint: e.target.value })} /></Field>
            <Field label="Shortcut (optional)"><TextInput value={q.shortcut} onChange={(e) => setQ({ ...q, shortcut: e.target.value })} /></Field>
          </section>
          <section className="card">
            <h2 className="seth">Details</h2>
            <div className="row2">
              <Field label="Used for"><select className="input" value={q.pool} onChange={(e) => setQ({ ...q, pool: e.target.value })}><option value="practice">Practice</option><option value="assessment">Assessments only (kept out of practice)</option></select></Field>
              <Field label="Target time in seconds (optional)" hint="Leave empty to use the topic's time"><TextInput type="number" min={5} max={900} value={q.targetSeconds ?? ''} onChange={(e) => setQ({ ...q, targetSeconds: e.target.value ? Number(e.target.value) : null })} /></Field>
              <Field label="Exam tag (optional)" hint="For example TCS"><TextInput value={q.examTag} maxLength={60} onChange={(e) => setQ({ ...q, examTag: e.target.value })} /></Field>
              <Field label="Campus relevance (optional)"><select className="input" value={q.campusRelevance ?? ''} onChange={(e) => setQ({ ...q, campusRelevance: e.target.value || null })}><option value="">Not set</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></Field>
            </div>
            <Field label="Data for the question (optional)" hint="A table or passage shown above the question, for data interpretation"><Area label="Data" rows={3} value={q.dataSet} onChange={(v) => setQ({ ...q, dataSet: v })} /></Field>
          </section>
        </>
      ) : type === 'concept_note' ? <ConceptForm value={concept} onChange={setConcept} />
        : type === 'formula_card' ? <FormulaForm value={formula} onChange={setFormula} />
        : type === 'solved_example' ? <ExampleForm value={example} onChange={setExample} />
        : (
        <section className="card">
          <div className="row2">
            <Field label="Code" hint={codeFixed ? 'The code of an approved mistake cannot change.' : 'Capitals, for example PCT-01'}><TextInput value={m.code} maxLength={32} disabled={codeFixed} onChange={(e) => setM({ ...m, code: e.target.value.toUpperCase() })} /></Field>
            <Field label="Name" hint="As it reads after “The mistake:”"><TextInput value={m.title} maxLength={120} onChange={(e) => setM({ ...m, title: e.target.value })} /></Field>
          </div>
          <Field label="What goes wrong" hint="Students read this when a wrong option has no explanation of its own."><Area label="Description" value={m.description} onChange={(v) => setM({ ...m, description: v })} /></Field>
          <Field label="Example"><Area label="Example" value={m.example} onChange={(v) => setM({ ...m, example: v })} /></Field>
          <Field label="Remedial lesson" hint="A short lesson that puts it right"><Area label="Remedial lesson" rows={5} value={m.remedialLesson} onChange={(v) => setM({ ...m, remedialLesson: v })} /></Field>
        </section>
      )}

      <section className="card">
        <h2 className="seth">Source and rights</h2>
        <div className="row2">
          <Field label="Rights"><select className="input" value={rights} onChange={(e) => setRights(e.target.value)}><option value="owned">Owned by CCC</option><option value="licensed">Licensed</option><option value="reference_only">Reference only (never shown to students)</option></select></Field>
          <Field label="Source (optional)"><TextInput value={source.title} maxLength={200} onChange={(e) => setSource({ ...source, title: e.target.value })} /></Field>
          <Field label="Page (optional)"><TextInput value={source.page} maxLength={40} onChange={(e) => setSource({ ...source, page: e.target.value })} /></Field>
        </div>
      </section>

      <div className="foot" style={{ justifyContent: 'flex-start' }}>
        <button className="btn outline" disabled={busy}>{busy ? 'Saving…' : inReview ? 'Save changes' : 'Save draft'}</button>
        {!inReview && <button type="button" className="btn" disabled={busy} onClick={() => void save(true)}>Save and send for review</button>}
        <Link className="link-btn" to={savedId ? `/app/items/${savedId}` : '/app/items'}>Cancel</Link>
      </div>
    </form>
  );
}
