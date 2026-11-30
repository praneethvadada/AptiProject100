// R-23 projector view: what a key press or clicker button means, and the next step of the class. Pure functions.
import type { Session } from './shared';

export type Step = { path: 'show'; no: number } | { path: 'close' } | { path: 'reveal' } | null;
export type Command = 'forward' | 'back' | 'blank' | 'fullscreen' | 'timer';
type ClassNow = Pick<Session, 'status' | 'stage'> & { current: { no: number } | null; questions: { no: number; state: Session['questions'][number]['state'] }[] };

/** One press forward: show the first question, close voting, show the result, then the next question. Never ends the class. */
export function nextStep(s: ClassNow): Step {
  if (s.status !== 'open') return null;
  if (s.current && s.stage === 'voting') return { path: 'close' };
  if (s.current && s.stage === 'closed') return { path: 'reveal' };
  const next = s.questions.find((q) => q.state === 'waiting' && q.no !== s.current?.no);
  return next ? { path: 'show', no: next.no } : null;
}

/** One press back: open voting again on a closed question. A result that has been shown cannot be taken back. */
export function backStep(s: ClassNow): Step {
  return s.status === 'open' && s.current && s.stage === 'closed' ? { path: 'show', no: s.current.no } : null;
}

export type KeyPress = { key: string; repeat?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; target?: string };

/**
 * Presenter clickers send Page Down and Page Up (some send arrows), and "." or "b" for their blank-screen button.
 * A held-down key and browser shortcuts are ignored, and a focused control keeps its own keys.
 */
export function keyCommand({ key, repeat, ctrlKey, metaKey, altKey, target = '' }: KeyPress): Command | null {
  if (repeat || ctrlKey || metaKey || altKey) return null;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(target)) return null;
  if ((key === ' ' || key === 'Enter') && (target === 'BUTTON' || target === 'A')) return null;
  if (key === 'PageDown' || key === 'ArrowRight' || key === ' ' || key === 'Enter') return 'forward';
  if (key === 'PageUp' || key === 'ArrowLeft') return 'back';
  const k = key.toLowerCase();
  if (k === 'b' || k === '.') return 'blank';
  if (k === 'f') return 'fullscreen';
  return k === 't' ? 'timer' : null;
}
