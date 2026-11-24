'use client';
import { useId, useState } from 'react';
import type { LessonChunk } from '@nebriqo/shared';
import { Banner, Button } from './ui';

function matches(given: string, answers: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[₹,\s]|rs\.?/g, '').replace(/%$/, '');
  const g = norm(given);
  return g.length > 0 && answers.split('|').some((a) => norm(a) === g);
}

/** "Your turn for one step": the learner fills one blank, gets a kind answer either way, and can always see why. */
export function BlankStep({ blank, label }: { blank: NonNullable<LessonChunk['blank']>; label: string }) {
  const id = useId();
  const [value, setValue] = useState('');
  const [result, setResult] = useState<'right' | 'wrong' | 'shown' | null>(null);
  const [tries, setTries] = useState(0);
  const [why, setWhy] = useState(false);

  const check = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    const ok = matches(value, blank.answer);
    setTries(tries + 1);
    setResult(ok ? 'right' : 'wrong');
  };
  const answer = blank.answer.split('|')[0];
  return (
    <form onSubmit={check} className="flex flex-col gap-3 rounded-xl border border-line bg-[#F8FAFC] p-4" aria-label={label}>
      <label htmlFor={id} className="text-[16px] font-semibold">{blank.prompt}</label>
      <div className="flex gap-2">
        <input id={id} value={value} onChange={(e) => { setValue(e.target.value); if (result === 'wrong') setResult(null); }} disabled={result === 'right' || result === 'shown'}
          autoComplete="off" inputMode="text" className="min-h-12 w-36 rounded-[10px] border-[1.5px] border-control bg-white px-3 text-lg" aria-describedby={result ? `${id}-r` : undefined} />
        {result !== 'right' && result !== 'shown' && <Button type="submit" variant="secondary">Check</Button>}
      </div>
      <div id={`${id}-r`}>
        {result === 'right' && <Banner kind="ok" title="That’s right">{blank.after}</Banner>}
        {result === 'wrong' && (
          <Banner kind="warn" title="Not quite yet" action={tries >= 1 ? <Button variant="ghost" onClick={() => { setResult('shown'); setWhy(true); }}>Show me the answer</Button> : undefined}>
            Look again at the value you started with. Try once more, or see the answer.
          </Banner>
        )}
        {result === 'shown' && <Banner kind="info" title={`The answer is ${answer}`}>{blank.after}</Banner>}
      </div>
      {blank.why && (result || why) && (
        <div>
          <button type="button" aria-expanded={why} onClick={() => setWhy(!why)} className="inline-flex min-h-11 items-center font-semibold text-violet">Why?</button>
          {why && <p className="m-0 text-[15px] text-ink">{blank.why}</p>}
        </div>
      )}
    </form>
  );
}
