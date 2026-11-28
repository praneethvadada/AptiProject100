'use client';
import { useId, useState } from 'react';
import { sameAnswer, type LessonChunk } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { Formula } from './Formula';
import { Banner, Button, cls } from './ui';
import { Icon } from './Icon';

type Part<K extends keyof LessonChunk> = NonNullable<LessonChunk[K]>;

/** A picture that explains the idea, with the same thing in words under it. */
export function Diagram({ diagram, topicId, part }: { diagram: Part<'diagram'>; topicId: string; part: number }) {
  // In light mode the lesson arrives without the picture; it is fetched only if the student asks (R-16).
  const [src, setSrc] = useState(diagram.src);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function load() {
    setBusy(true); setError(null);
    try { setSrc((await api<{ src: string }>(`/v1/content/topics/${topicId}/parts/${part}/diagram`)).src); }
    catch (e) { setError(e instanceof ApiFailure ? e.message : 'The picture did not load.'); }
    finally { setBusy(false); }
  }
  return (
    <figure className="m-0 mt-3 flex flex-col gap-2">
      {src
        // eslint-disable-next-line @next/next/no-img-element -- a small picture stored with the lesson, so it also works offline
        ? <img src={src} alt={diagram.alt} className="h-auto max-h-80 w-full rounded-xl border border-line bg-white object-contain p-2" />
        : <Button variant="secondary" icon="doc" loading={busy} onClick={() => void load()}>Show the picture{diagram.kb ? ` (${diagram.kb} KB)` : ''}</Button>}
      {error && <p role="alert" className="m-0 text-[14px] font-medium text-err">{error}</p>}
      <figcaption className="text-[14px] text-slate">{diagram.alt}</figcaption>
    </figure>
  );
}

/** Answer from memory first, then look: trying to remember is what makes it stay. */
export function RecallCards({ recall }: { recall: Part<'recall'> }) {
  const [shown, setShown] = useState<number[]>([]);
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[15px] text-slate">Say or write the answer before you look. Do not scroll back.</p>
      {recall.map((r, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-xl border border-line bg-[#F8FAFC] p-4">
          <p className="m-0 text-[17px] font-semibold">{r.question}</p>
          {shown.includes(i)
            ? <p role="status" className="m-0 rounded-lg bg-ok-bg px-3 py-2 text-[16px]"><span className="font-semibold text-ok">Answer: </span>{r.answer}</p>
            : <Button variant="secondary" onClick={() => setShown([...shown, i])}>Show the answer</Button>}
        </div>
      ))}
    </div>
  );
}

/** The formula card: each formula stays hidden until the student has tried to remember it. */
export function FormulaCard({ formulas }: { formulas: Part<'formulas'> }) {
  const [shown, setShown] = useState<number[]>([]);
  const all = shown.length === formulas.length;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-[15px] text-slate">Remember each formula, then check yourself.</p>
        <Button variant="ghost" onClick={() => setShown(all ? [] : formulas.map((_, i) => i))}>{all ? 'Hide all' : 'Show all'}</Button>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {formulas.map((f, i) => (
          <li key={i} className="flex flex-col gap-1 rounded-xl border border-line bg-[#F8FAFC] p-4">
            <p className="m-0 font-semibold">{f.meaning}</p>
            {shown.includes(i)
              ? <div role="status"><Formula tex={f.tex} /><p className="m-0 text-[15px] text-slate">Example: {f.example}</p></div>
              : <button type="button" onClick={() => setShown([...shown, i])} className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-violet"><Icon name="book" size={16} />I remember it. Show me</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

const STAGES = ['Read it', 'Fill one step', 'On your own'];

/** A solved example in three stages: read the whole solution, fill in one step, then solve it alone. */
export function SolvedExample({ example }: { example: Part<'example'> }) {
  const id = useId();
  const [stage, setStage] = useState(0);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<'right' | 'wrong' | 'shown' | null>(null);
  const [open, setOpen] = useState(false);
  const go = (n: number) => { setStage(n); setTyped(''); setResult(null); setOpen(false); };
  const missing = example.steps[example.fadeStep] ?? '';
  const reveal = result === 'right' || result === 'shown';
  const solved = stage === 0 || (stage === 1 && reveal) || (stage === 2 && open);

  return (
    <div className="flex flex-col gap-3">
      <ol className="m-0 flex list-none gap-1.5 overflow-x-auto p-0" aria-label="Stages of this example">
        {STAGES.map((s, i) => (
          <li key={s} className="flex-none"><button type="button" aria-current={stage === i ? 'step' : undefined} onClick={() => go(i)}
            className={cls('min-h-11 rounded-[10px] border-[1.5px] px-3 text-[14px] font-semibold', stage === i ? 'border-violet bg-lav text-violet' : 'border-control bg-white text-ink')}>{i + 1}. {s}</button></li>
        ))}
      </ol>
      <p className="m-0 text-[17px] font-semibold">{example.problem}</p>

      {stage < 2 && (
        <ol className="m-0 flex list-decimal flex-col gap-2 pl-6 text-[16px]">
          {example.steps.map((s, i) => (stage === 1 && i === example.fadeStep && !reveal
            ? (
              <li key={i}>
                <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (!typed.trim()) return; setResult(example.fadeAnswer ? (sameAnswer(typed, example.fadeAnswer) ? 'right' : 'wrong') : 'shown'); }}>
                  <label htmlFor={id} className="font-semibold text-violet">Your turn: write this step</label>
                  <div className="flex flex-wrap gap-2">
                    <input id={id} value={typed} onChange={(e) => { setTyped(e.target.value); if (result === 'wrong') setResult(null); }} autoComplete="off" className="min-h-12 min-w-0 flex-1 rounded-[10px] border-[1.5px] border-control bg-white px-3" />
                    <Button type="submit" variant="secondary">{example.fadeAnswer ? 'Check' : 'Compare'}</Button>
                  </div>
                  {result === 'wrong' && <Banner kind="warn" title="Not quite yet" action={<Button variant="ghost" onClick={() => setResult('shown')}>Show me the step</Button>}>Look at the step before it and try once more.</Banner>}
                </form>
              </li>)
            : <li key={i} className={cls(stage === 1 && i === example.fadeStep && 'rounded-lg bg-ok-bg px-2 py-1')}>{s}</li>))}
        </ol>
      )}
      {stage === 1 && result === 'right' && <Banner kind="ok" title="That’s right">{missing}</Banner>}
      {stage === 1 && result === 'shown' && !example.fadeAnswer && <Banner kind="info" title="Compare with your answer">You wrote: {typed}</Banner>}

      {stage === 2 && (open
        ? <ol className="m-0 flex list-decimal flex-col gap-2 pl-6 text-[16px]">{example.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        : <><p className="m-0 text-[15px] text-slate">Solve it on paper. Open the solution only when you have an answer.</p><Button variant="secondary" onClick={() => setOpen(true)}>Show the solution</Button></>)}

      {solved && example.whyPrompt && <p className="m-0 rounded-lg bg-lav px-3 py-2 text-[15px]"><span className="font-semibold text-violet">Think why: </span>{example.whyPrompt}</p>}
      {solved && example.shortcut && <p className="m-0 flex items-start gap-2 text-[15px]"><Icon name="bolt" size={18} className="mt-0.5 flex-none text-violet" /><span><span className="font-semibold">Shortcut: </span>{example.shortcut}</span></p>}
      {stage < 2 && solved && <Button variant="secondary" onClick={() => go(stage + 1)} icon="arrow">Next stage: {STAGES[stage + 1]}</Button>}
    </div>
  );
}
