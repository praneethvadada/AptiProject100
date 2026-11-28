import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../../lib/api';
import { Field, Notice, TextInput, useLoad } from '../../../components/ui';
import { Confirm, Loading, Modal, PageHead, Problem, useToast } from '../../../shell/kit';
import { Schedule } from './Schedule';
import { ContextBox, type QContext } from './ContextBox';
import { LEVELS, NEGATIVE, gapText, negativeLabel, tests, typeLabel, type Detail } from './shared';

type Draft = { title: string; negative: number; timing: 'total' | 'sections'; minutes: string; sections: { name: string; questions: string; minutes: string; levels: [string, string, string]; topics: { slug: string; name: string }[] }[] };
const draftOf = (t: Detail): Draft => ({
  title: t.title, negative: t.negative, timing: t.timing, minutes: String(t.minutes),
  sections: t.sections.map((s) => ({ name: s.name, questions: String(s.questions), minutes: s.minutes ? String(s.minutes) : '', topics: s.topics,
    levels: [1, 2, 3].map((l) => (s.levels ? String(s.levels[l as 1 | 2 | 3] ?? 0) : '')) as [string, string, string] })),
});

export function TestPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { data: t, error, loading, reload } = useLoad(async () => (await tests.get(`/tests/${id}`)) as Detail, [id]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [ask, setAsk] = useState<'publish' | 'delete' | 'archive' | null>(null);
  const [preview, setPreview] = useState(false);
  useEffect(() => { if (t) { setDraft(draftOf(t)); setErr(null); } }, [t]);

  if (loading && !t) return <Loading />;
  if (error || !t || !draft) return error ? <Problem error={error} onRetry={reload} /> : <Loading />;
  const editing = t.status === 'draft' && t.canChange;
  const final = t.type === 'final';
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(t));
  const set = (change: Partial<Draft>) => setDraft({ ...draft, ...change });
  const setSection = (i: number, change: Partial<Draft['sections'][number]>) => set({ sections: draft.sections.map((s, n) => (n === i ? { ...s, ...change } : s)) });

  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const d = draft!;
    try {
      await tests.put(`/tests/${id}`, {
        title: d.title.trim(), negative: d.negative,
        ...(final ? {} : {
          timing: d.timing, ...(d.timing === 'total' ? { minutes: Number(d.minutes) } : {}),
          sections: d.sections.map((s) => ({ name: s.name.trim(), questions: Number(s.questions), minutes: d.timing === 'sections' && s.minutes ? Number(s.minutes) : null, topics: s.topics.map((x) => x.slug),
            // No numbers: any mix. Some: exactly those, an empty box counting as none.
            levels: s.levels.some((v) => v !== '') ? { 1: Number(s.levels[0] || 0), 2: Number(s.levels[1] || 0), 3: Number(s.levels[2] || 0) } : null })),
        }),
      });
      toast('Saved'); reload();
    } catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }
  const act = async (what: 'publish' | 'delete' | 'archive') => {
    if (what === 'delete') { await tests.del(`/tests/${id}`); toast('Draft deleted'); nav('/app/tests'); return; }
    await tests.post(`/tests/${id}/${what}`); setAsk(null); toast(what === 'publish' ? 'Published' : 'Archived'); reload();
  };

  return (
    <div className="stack">
      <PageHead title={t.title} crumbs={<><Link to="/app/tests">Tests</Link> / {typeLabel(t.type)}</>}>
        <button className="btn outline" onClick={() => setPreview(true)} disabled={editing && !t.ready}>Read a sample paper</button>
        {editing && <button className="btn" disabled={!t.ready || dirty} title={dirty ? 'Save your changes first' : undefined} onClick={() => setAsk('publish')}>Publish</button>}
        {t.status === 'published' && t.canChange && <button className="btn outline" onClick={() => setAsk('archive')}>Archive</button>}
      </PageHead>
      <p className="subnote">
        <span className={`badge ${t.status === 'published' ? 'on' : t.status === 'draft' ? 'role' : ''}`}>{t.status === 'published' ? 'Published' : t.status === 'draft' ? 'Draft' : 'Archived'}</span>
        {' '}{t.questions} questions · {t.minutes} minutes · {t.timing === 'sections' ? 'each section timed' : 'one timer'} · {negativeLabel(t.negative)}
      </p>

      {t.status === 'draft' && !t.ready && (
        <Notice tone="warn" title="Not enough questions to publish this test">
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{t.gaps.slice(0, 12).map((g, i) => <li key={i}>{gapText(g)}</li>)}{t.gaps.length > 12 && <li>and {t.gaps.length - 12} more.</li>}</ul>
          Ask for fewer questions below, or ask the content team for more assessment questions.
        </Notice>)}

      {t.status === 'published' && <Schedule test={t} />}

      {editing ? (
        <form onSubmit={save} noValidate className="card stack">
          <h2 className="seth">Settings</h2>
          <Field label="Name"><TextInput value={draft.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} style={{ maxWidth: 560 }} /></Field>
          <Field label="Wrong answers"><select className="input" value={draft.negative} onChange={(e) => set({ negative: Number(e.target.value) })} style={{ maxWidth: 260 }}>{NEGATIVE.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}</select></Field>
          {final ? <p className="subnote">The final test takes its sections, questions and times from each student’s baseline.</p> : (
            <>
              <div className="chips-wrap" role="group" aria-label="Timing">
                <button type="button" className="chip" aria-pressed={draft.timing === 'total'} onClick={() => set({ timing: 'total' })}>One timer for the test</button>
                <button type="button" className="chip" aria-pressed={draft.timing === 'sections'} onClick={() => set({ timing: 'sections' })}>Each section timed</button>
              </div>
              {draft.timing === 'total' && <Field label="Minutes" error={err?.field('minutes')}><TextInput type="number" min={1} max={600} value={draft.minutes} onChange={(e) => set({ minutes: e.target.value })} style={{ maxWidth: 160 }} /></Field>}
              <div className="tablewrap"><table className="tbl" style={{ minWidth: 720 }}>
                <thead><tr><th>Section</th><th>Questions</th>{draft.timing === 'sections' && <th>Minutes</th>}<th>Easy</th><th>Medium</th><th>Hard</th></tr></thead>
                <tbody>{draft.sections.map((s, i) => (
                  <tr key={i}>
                    <td><input className="input" aria-label={`Name of section ${i + 1}`} value={s.name} maxLength={60} onChange={(e) => setSection(i, { name: e.target.value })} />
                      <details><summary className="sub">{s.topics.length} topic{s.topics.length === 1 ? '' : 's'}</summary><p className="sub">{s.topics.map((x) => x.name).join(', ')}</p></details></td>
                    <td><input className="input" type="number" min={1} max={200} aria-label={`Questions in ${s.name}`} value={s.questions} onChange={(e) => setSection(i, { questions: e.target.value })} style={{ width: 90 }} /></td>
                    {draft.timing === 'sections' && <td><input className="input" type="number" min={1} max={300} aria-label={`Minutes for ${s.name}`} value={s.minutes} onChange={(e) => setSection(i, { minutes: e.target.value })} style={{ width: 90 }} /></td>}
                    {[0, 1, 2].map((l) => <td key={l}><input className="input" type="number" min={0} max={200} placeholder="any" aria-label={`${LEVELS[l + 1]} questions in ${s.name}`} value={s.levels[l]} style={{ width: 80 }}
                      onChange={(e) => setSection(i, { levels: s.levels.map((v, n) => (n === l ? e.target.value : v)) as [string, string, string] })} /></td>)}
                  </tr>))}</tbody>
              </table></div>
              <p className="subnote">Leave the three difficulty boxes empty to use any mix. If you fill them, they must add up to the section’s questions.</p>
            </>)}
          {err && <Notice tone="err" title="Not saved">{err.errors.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{err.errors.map((x, i) => <li key={i}>{x.message}</li>)}</ul> : err.message}</Notice>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save changes'}</button>
            <button type="button" className="link-btn danger" onClick={() => setAsk('delete')}>Delete this draft</button>
          </div>
        </form>
      ) : !final && (
        <div className="tablewrap"><table className="tbl">
          <thead><tr><th>Section</th><th>Questions</th>{t.timing === 'sections' && <th>Minutes</th>}<th>Topics</th></tr></thead>
          <tbody>{t.sections.map((s) => <tr key={s.name}><td><b>{s.name}</b></td><td>{s.questions}</td>{t.timing === 'sections' && <td>{s.minutes}</td>}<td className="sub">{s.topics.length}</td></tr>)}</tbody>
        </table></div>
      )}

      {t.plan.length > 0 && (
        <details className="card">
          <summary><b>What every student’s paper holds</b></summary>
          <p className="subnote">Each student gets the same number of questions from each topic and difficulty, with their own questions where there is a choice.</p>
          <div className="tablewrap"><table className="tbl" style={{ minWidth: 520 }}>
            <thead><tr><th>Section</th><th>Topic</th><th>Difficulty</th><th>Questions</th></tr></thead>
            <tbody>{t.plan.map((p) => <tr key={`${p.section}-${p.topic}-${p.level}`}><td>{t.sections[p.section]?.name}</td><td>{p.name}</td><td>{LEVELS[p.level]}</td><td>{p.questions}</td></tr>)}</tbody>
          </table></div>
        </details>)}

      {preview && <Preview id={id} onClose={() => setPreview(false)} />}
      {ask && (
        <Confirm title={ask === 'publish' ? 'Publish this test' : ask === 'delete' ? 'Delete this draft' : 'Archive this test'} danger={ask === 'delete'}
          label={ask === 'publish' ? 'Publish' : ask === 'delete' ? 'Delete' : 'Archive'}
          text={ask === 'publish' ? 'A published test cannot be changed. You then schedule it for a batch. Other trainers can see it and schedule it for theirs.' : ask === 'delete' ? 'The draft is removed.' : 'No one else can start it. Results already given are kept.'}
          onClose={() => setAsk(null)} onConfirm={() => act(ask)} />
      )}
    </div>
  );
}

type Paper = { complete: boolean; sections: { name: string; questions: { id: string; stem: string; level: number; correctKey: string; source: string; context: QContext | null; options: { key: string; text: string }[] }[] }[] };
/** One paper such as a student might get, with the answers. */
function Preview({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error, loading, reload } = useLoad(async () => (await tests.get(`/tests/${id}/preview`)) as Paper, [id]);
  let no = 0;
  return (
    <Modal title="A sample paper, with answers" onClose={onClose} wide>
      <p className="subnote">Students’ own papers differ in questions and order. Keep this to yourself: these are test questions.</p>
      {loading && !data ? <Loading /> : error || !data ? <Problem error={error} onRetry={reload} /> : (
        <>
          {!data.complete && <Notice tone="warn">Some places could not be filled with the questions there are.</Notice>}
          {data.sections.map((s) => (
            <section key={s.name}>
              <h3 className="seth">{s.name}</h3>
              {s.questions.map((q) => (
                <div key={q.id} style={{ marginBottom: 18 }}>
                  <ContextBox context={q.context} />
                  <p className="qstem">{++no}. {q.stem}</p>
                  <ol className="qopts">{q.options.map((o) => <li key={o.key} className={o.key === q.correctKey ? 'right' : ''}><b>{o.key}</b><div>{o.text}{o.key === q.correctKey && <> <span className="badge on">Correct answer</span></>}</div></li>)}</ol>
                  <p className="sub">{LEVELS[q.level]}{q.source === 'sample' ? ' · sample question' : ''}</p>
                </div>))}
            </section>))}
        </>
      )}
      <div className="foot"><button className="btn" onClick={onClose}>Close</button></div>
    </Modal>
  );
}
