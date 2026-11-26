import { useState, type FormEvent } from 'react';
import { ApiError, svc } from '../../lib/api';
import { Field, Notice, TextInput, useLoad } from '../../components/ui';
import { Confirm, Loading, Modal, PageHead, Problem, useToast, when } from '../../shell/kit';

const content = svc('content');

type Section = { position?: number; name: string; questions: number; trackCodes: string[] };
type Pattern = { code: string; name: string; secondsPerQuestion: number; active: boolean; notes: string | null; sections: Section[]; totalQuestions: number; totalMinutes: number; updatedAt: string };
type Track = { code: string; name: string };

/* ---------- add / edit one company ---------- */
function PatternModal({ pattern, tracks, onClose, onDone, onDelete }: { pattern?: Pattern; tracks: Track[]; onClose: () => void; onDone: (m: string) => void; onDelete?: () => void }) {
  const [f, setF] = useState({ code: '', name: pattern?.name ?? '', seconds: String(pattern?.secondsPerQuestion ?? 60), active: pattern?.active ?? true, notes: pattern?.notes ?? '' });
  const [secs, setSecs] = useState<{ name: string; questions: string; trackCodes: string[] }[]>(
    pattern ? pattern.sections.map((s) => ({ name: s.name, questions: String(s.questions), trackCodes: s.trackCodes })) : [{ name: '', questions: '10', trackCodes: ['Q'] }]);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const total = secs.reduce((n, s) => n + (Number(s.questions) || 0), 0);
  const minutes = Math.round((total * (Number(f.seconds) || 0)) / 6) / 10;
  const setSec = (i: number, patch: Partial<(typeof secs)[number]>) => setSecs(secs.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= secs.length) return; const c = [...secs]; [c[i], c[j]] = [c[j], c[i]]; setSecs(c); };

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const body = {
      name: f.name.trim(), secondsPerQuestion: Number(f.seconds), active: f.active, notes: f.notes.trim() || null,
      sections: secs.map((s) => ({ name: s.name.trim(), questions: Number(s.questions), trackCodes: s.trackCodes })),
    };
    try {
      if (pattern) await content.patch(`/admin/company-patterns/${pattern.code}`, body);
      else await content.post('/admin/company-patterns', { ...body, code: f.code.trim().toUpperCase() });
      onDone(pattern ? 'Pattern saved' : 'Company added');
    } catch (x) { setErr(x as ApiError); setBusy(false); }
  }
  const generic = err && (err.errors.length ? err.errors.filter((e) => !/^(name|code|secondsPerQuestion)$/.test(e.field)) : [{ field: '', message: err.message }]);
  return (
    <Modal title={pattern ? `Edit ${pattern.name}` : 'Add a company'} onClose={onClose} wide>
      <form onSubmit={submit} noValidate>
        <div className="row2">
          <Field label="Company name" error={err?.field('name')}><TextInput value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus invalid={!!err?.field('name')} /></Field>
          {!pattern && <Field label="Short code" hint="2 to 12 capital letters or digits, for example TCS" error={err?.field('code')}><TextInput value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} maxLength={12} invalid={!!err?.field('code')} /></Field>}
          <Field label="Seconds per question" error={err?.field('secondsPerQuestion')}><TextInput type="number" min={10} max={300} value={f.seconds} onChange={(e) => setF({ ...f, seconds: e.target.value })} /></Field>
        </div>

        <Field label="Sections" hint="Name, number of questions, and the roadmap tracks the questions come from.">
          <div className="stack">
            {secs.map((s, i) => (
              <div key={i} className="secbox">
                <div className="row2">
                  <TextInput aria-label={`Section ${i + 1} name`} placeholder="Section name" value={s.name} onChange={(e) => setSec(i, { name: e.target.value })} />
                  <TextInput aria-label={`Section ${i + 1} questions`} type="number" min={1} max={100} placeholder="Questions" value={s.questions} onChange={(e) => setSec(i, { questions: e.target.value })} />
                </div>
                <div className="chips-wrap" role="group" aria-label={`Tracks for section ${i + 1}`} style={{ marginTop: 8 }}>
                  {tracks.map((t) => <button type="button" key={t.code} className="chip" aria-pressed={s.trackCodes.includes(t.code)}
                    onClick={() => setSec(i, { trackCodes: s.trackCodes.includes(t.code) ? s.trackCodes.filter((x) => x !== t.code) : [...s.trackCodes, t.code] })}>{t.name}</button>)}
                </div>
                <div className="secact">
                  <button type="button" className="link-btn" disabled={i === 0} onClick={() => move(i, -1)}>Move up</button>
                  <button type="button" className="link-btn" disabled={i === secs.length - 1} onClick={() => move(i, 1)}>Move down</button>
                  <button type="button" className="link-btn danger" disabled={secs.length === 1} onClick={() => setSecs(secs.filter((_, n) => n !== i))}>Remove section</button>
                </div>
              </div>
            ))}
            <div><button type="button" className="btn outline small" disabled={secs.length >= 8} onClick={() => setSecs([...secs, { name: '', questions: '5', trackCodes: ['Q'] }])}>Add a section</button></div>
          </div>
        </Field>
        <p className="subnote" style={{ marginBottom: 14 }}><b>{total} questions</b> · about <b>{minutes} minutes</b> at {f.seconds || 0} seconds a question</p>

        <Field label="Notes (optional)" hint="For example the drive notice this pattern was checked against" error={err?.field('notes')}><TextInput value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={500} /></Field>
        <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /><span>In use (an inactive company is hidden from tests and mocks but kept here)</span></label>

        {err && <Notice tone="err" title="Not saved">{generic && generic.length > 1 ? <ul style={{ margin: 0, paddingLeft: 18 }}>{generic.map((e, i) => <li key={i}>{e.message}</li>)}</ul> : generic?.[0]?.message ?? err.message}</Notice>}
        <div className="foot">
          {onDelete && <button type="button" className="link-btn danger" onClick={onDelete} style={{ marginRight: 'auto' }}>Delete company</button>}
          <button type="button" className="btn outline" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy || !f.name.trim() || (!pattern && !f.code.trim())}>{busy ? 'Saving…' : pattern ? 'Save changes' : 'Add company'}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- the page ---------- */
export function PatternsPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(() => content.get('/company-patterns') as Promise<{ patterns: Pattern[]; tracks: Track[] }>, []);
  const [dlg, setDlg] = useState<{ kind: 'edit'; pattern?: Pattern } | { kind: 'delete'; pattern: Pattern } | null>(null);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const trackName = (c: string) => data.tracks.find((t) => t.code === c)?.name ?? c;

  return (
    <div className="stack">
      <PageHead title="Company patterns"><button className="btn" onClick={() => setDlg({ kind: 'edit' })}>Add a company</button></PageHead>
      <p className="subnote">The test pattern of each recruiter: its sections, the questions in each, and the seconds allowed per question. Trainers use these for classroom rounds and company-style mocks. The values are starting points for the classroom version.</p>
      <Notice tone="warn" title="Check these every placement season">Recruiters change their patterns from season to season. At the start of every placement season, compare each pattern with the latest drive notification and edit it here.</Notice>

      <div className="patgrid">
        {data.patterns.map((p) => (
          <section key={p.code} className="card patcard" style={p.active ? undefined : { opacity: 0.7 }}>
            <div className="row-between" style={{ alignItems: 'flex-start' }}>
              <div><h2 className="seth" style={{ marginBottom: 2 }}>{p.name}</h2><div className="sub">{p.secondsPerQuestion} seconds a question</div></div>
              {!p.active && <span className="badge off">Not in use</span>}
            </div>
            <p style={{ margin: '10px 0' }}><b>{p.totalQuestions} questions</b> · about {p.totalMinutes} minutes</p>
            <ul className="patsec">{p.sections.map((s) => (
              <li key={s.position ?? s.name}><span><b>{s.name}</b> <span className="sub">({s.questions})</span></span><span className="sub">{s.trackCodes.map(trackName).join(' + ')}</span></li>
            ))}</ul>
            {p.notes && <p className="sub" style={{ marginTop: 8 }}>{p.notes}</p>}
            <div className="row-between" style={{ marginTop: 12, alignItems: 'center' }}>
              <span className="sub">Last changed {when(p.updatedAt)}</span>
              <button className="btn small outline" onClick={() => setDlg({ kind: 'edit', pattern: p })}>Edit</button>
            </div>
          </section>
        ))}
      </div>

      {dlg?.kind === 'edit' && <PatternModal pattern={dlg.pattern} tracks={data.tracks} onClose={() => setDlg(null)} onDone={(m) => { setDlg(null); toast(m); reload(); }}
        onDelete={dlg.pattern ? () => setDlg({ kind: 'delete', pattern: dlg.pattern! }) : undefined} />}
      {dlg?.kind === 'delete' && (
        <Confirm title="Delete company" danger label="Delete company" text={<>Delete <b>{dlg.pattern.name}</b> and its pattern? If batches, students or target times use it you will be asked to stop using it first. You can mark it as not in use instead.</>}
          onClose={() => setDlg(null)} onConfirm={async () => { await content.del(`/admin/company-patterns/${dlg.pattern.code}`); setDlg(null); toast('Company deleted'); reload(); }} />
      )}
    </div>
  );
}
