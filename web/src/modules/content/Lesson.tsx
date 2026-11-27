// Lesson items in the content studio (spec section 18): editing forms and previews for concept notes, formula cards and solved examples.
import { useMemo, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { Field, Notice, TextInput } from '../../components/ui';
import { smallPicture } from './picture';

export type Concept = { heading: string; text: string; order: number; recallQuestion: string; recallAnswer: string; diagram: { dataUrl: string; alt: string } | null };
export type FormulaItem = { formula: string; meaning: string; example: string; order: number };
export type Example = { problem: string; steps: string[]; fadeStep: number | null; fadeAnswer: string; whyPrompt: string; shortcut: string; order: number };
export const blankConcept = (): Concept => ({ heading: '', text: '', order: 1, recallQuestion: '', recallAnswer: '', diagram: null });
export const blankFormula = (): FormulaItem => ({ formula: '', meaning: '', example: '', order: 1 });
export const blankExample = (): Example => ({ problem: '', steps: ['', ''], fadeStep: null, fadeAnswer: '', whyPrompt: '', shortcut: '', order: 1 });

const Area = ({ value, onChange, rows = 2, label, mono }: { value: string; onChange: (v: string) => void; rows?: number; label: string; mono?: boolean }) => (
  <textarea className="input" aria-label={label} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} style={{ height: 'auto', padding: 12, ...(mono ? { fontFamily: 'ui-monospace, monospace' } : {}) }} />
);

/** Maths as students will see it. */
export function Tex({ tex }: { tex: string }) {
  const html = useMemo(() => katex.renderToString(tex, { displayMode: true, throwOnError: false, output: 'htmlAndMathml' }), [tex]);
  return <div className="texbox" dangerouslySetInnerHTML={{ __html: html }} />;
}

const Order = ({ value, onChange }: { value: number; onChange: (n: number) => void }) => (
  <Field label="Place in the lesson" hint="1 comes first. Items of the same kind are shown in this order.">
    <TextInput type="number" min={1} max={99} value={value} onChange={(e) => onChange(Number(e.target.value) || 1)} style={{ maxWidth: 120 }} /></Field>
);

export function ConceptForm({ value: c, onChange }: { value: Concept; onChange: (c: Concept) => void }) {
  const [problem, setProblem] = useState('');
  const set = (p: Partial<Concept>) => onChange({ ...c, ...p });
  const [size, setSize] = useState<number | null>(null);
  async function pick(file?: File) {
    setProblem('');
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return setProblem('Choose a PNG, JPEG or WebP picture.');
    if (file.size > 10 * 1024 * 1024) return setProblem('The picture is larger than 10 MB. Choose a smaller one.');
    const small = await smallPicture(file).catch(() => null);
    if (!small) return setProblem('This picture could not be made small enough. Try a simpler or smaller one.');
    setSize(small.kb);
    set({ diagram: { dataUrl: small.dataUrl, alt: c.diagram?.alt ?? '' } });
  }
  return (
    <>
      <section className="card">
        <Field label="Heading"><TextInput value={c.heading} maxLength={150} onChange={(e) => set({ heading: e.target.value })} /></Field>
        <Field label="Explanation" hint={`One idea, in short paragraphs (${c.text.length} of 1,500). Leave a blank line between paragraphs; start list lines with "- ".`}><Area label="Explanation" rows={7} value={c.text} onChange={(v) => set({ text: v })} /></Field>
        <Order value={c.order} onChange={(order) => set({ order })} />
      </section>
      <section className="card">
        <h2 className="seth">Recall question</h2>
        <p className="subnote">Students answer it from memory after every two or three chunks.</p>
        <Field label="Question"><TextInput value={c.recallQuestion} maxLength={300} onChange={(e) => set({ recallQuestion: e.target.value })} /></Field>
        <Field label="Answer"><TextInput value={c.recallAnswer} maxLength={600} onChange={(e) => set({ recallAnswer: e.target.value })} /></Field>
      </section>
      <section className="card">
        <h2 className="seth">Diagram (optional)</h2>
        <Field label="Picture" hint={size ? `Saved at ${size} KB.` : 'PNG, JPEG or WebP. It is made smaller for students on slow connections.'}><input className="input" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void pick(e.target.files?.[0])} style={{ padding: 10 }} /></Field>
        {problem && <Notice tone="err">{problem}</Notice>}
        {c.diagram && (
          <>
            <img src={c.diagram.dataUrl} alt={c.diagram.alt} className="diagramimg" />
            <Field label="The diagram in words" hint="Read out to students who cannot see it, and shown under it."><TextInput value={c.diagram.alt} maxLength={200} onChange={(e) => set({ diagram: { ...c.diagram!, alt: e.target.value } })} /></Field>
            <button type="button" className="link-btn danger" onClick={() => set({ diagram: null })}>Remove the picture</button>
          </>
        )}
      </section>
    </>
  );
}

export function FormulaForm({ value: f, onChange }: { value: FormulaItem; onChange: (f: FormulaItem) => void }) {
  const set = (p: Partial<FormulaItem>) => onChange({ ...f, ...p });
  return (
    <section className="card">
      <Field label="Formula" hint={'Maths notation (LaTeX), for example (a+b)^2 = a^2 + 2ab + b^2 or \\frac{a}{b} \\times 100'}><Area label="Formula" mono value={f.formula} onChange={(v) => set({ formula: v })} /></Field>
      {f.formula.trim() && <><p className="subnote">As students see it:</p><Tex tex={f.formula} /></>}
      <Field label="What it means, in plain words" hint="Students see this first and try to remember the formula."><TextInput value={f.meaning} maxLength={500} onChange={(e) => set({ meaning: e.target.value })} /></Field>
      <Field label="Example"><TextInput value={f.example} maxLength={600} onChange={(e) => set({ example: e.target.value })} /></Field>
      <Order value={f.order} onChange={(order) => set({ order })} />
    </section>
  );
}

export function ExampleForm({ value: x, onChange }: { value: Example; onChange: (x: Example) => void }) {
  const set = (p: Partial<Example>) => onChange({ ...x, ...p });
  const step = (i: number, v: string) => set({ steps: x.steps.map((s, n) => (n === i ? v : s)) });
  return (
    <>
      <section className="card">
        <Field label="Problem"><Area label="Problem" rows={3} value={x.problem} onChange={(v) => set({ problem: v })} /></Field>
        <h2 className="seth">Solution steps</h2>
        <p className="subnote">Students first read the whole solution, then fill in the step you mark, then solve it on their own.</p>
        {x.steps.map((s, i) => (
          <div key={i} className="optbox">
            <div className="optline"><b>{i + 1}</b><TextInput aria-label={`Step ${i + 1}`} value={s} onChange={(e) => step(i, e.target.value)} />
              <label className="check" style={{ margin: 0, whiteSpace: 'nowrap' }}><input type="radio" name="fade" checked={x.fadeStep === i} onChange={() => set({ fadeStep: i })} /><span>Students fill this</span></label></div>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 14 }}>
          {x.steps.length < 10 && <button type="button" className="link-btn" onClick={() => set({ steps: [...x.steps, ''] })}>Add a step</button>}
          {x.steps.length > 2 && <button type="button" className="link-btn danger" onClick={() => set({ steps: x.steps.slice(0, -1), fadeStep: x.fadeStep !== null && x.fadeStep >= x.steps.length - 1 ? null : x.fadeStep })}>Remove the last step</button>}
        </div>
      </section>
      <section className="card">
        <Field label="Short answer for the step (optional)" hint="If given, the app checks what the student types. Use | between accepted answers. If empty, the student compares their step with yours."><TextInput value={x.fadeAnswer} maxLength={100} onChange={(e) => set({ fadeAnswer: e.target.value })} /></Field>
        <Field label="Why question (optional)" hint="Asked after the solution, to make the student think about the method"><TextInput value={x.whyPrompt} maxLength={400} onChange={(e) => set({ whyPrompt: e.target.value })} /></Field>
        <Field label="Shortcut (optional)"><TextInput value={x.shortcut} maxLength={400} onChange={(e) => set({ shortcut: e.target.value })} /></Field>
        <Order value={x.order} onChange={(order) => set({ order })} />
      </section>
    </>
  );
}

export function LessonPreview({ type, data }: { type: string; data: any }) {
  if (type === 'concept_note') return (
    <div className="stack">
      <p className="qstem">{data.heading || 'No heading'}</p>
      <p style={{ whiteSpace: 'pre-wrap' }}>{data.text || '—'}</p>
      {data.diagram && <figure style={{ margin: 0 }}><img src={data.diagram.dataUrl} alt={data.diagram.alt} className="diagramimg" /><figcaption className="sub">{data.diagram.alt}</figcaption></figure>}
      <p><b>Recall: </b>{data.recallQuestion ? <>{data.recallQuestion} <span className="sub">Answer: {data.recallAnswer}</span></> : 'No recall question'}</p>
      <p className="sub">Place {data.order} in the lesson</p>
    </div>
  );
  if (type === 'formula_card') return (
    <div className="stack">
      <p className="qstem">{data.meaning || 'No meaning given'}</p>
      {data.formula ? <Tex tex={data.formula} /> : <p>—</p>}
      <p><b>Example: </b>{data.example || '—'}</p>
      <p className="sub">Place {data.order} on the formula card</p>
    </div>
  );
  return (
    <div className="stack">
      <p className="qstem">{data.problem || 'No problem yet'}</p>
      <ol style={{ margin: 0, paddingLeft: 22 }}>{data.steps.map((s: string, i: number) => <li key={i} style={{ marginBottom: 6 }}>{s || <span className="sub">Empty step</span>}{data.fadeStep === i && <> <span className="badge role">Students fill this</span></>}</li>)}</ol>
      {data.fadeAnswer && <p><b>Accepted answer: </b>{data.fadeAnswer}</p>}
      {data.whyPrompt && <p><b>Why: </b>{data.whyPrompt}</p>}
      {data.shortcut && <p><b>Shortcut: </b>{data.shortcut}</p>}
      <p className="sub">Place {data.order} among the examples</p>
    </div>
  );
}
