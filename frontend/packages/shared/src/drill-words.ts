// Words for drills and the speed report, kept apart from the screens so they can be tested.
import type { AreaSpeed, DrillResult, SpeedReport } from './contracts';

/** "23²", "23² and 27²", "a, b and c"; long lists are cut short. */
export function listText(items: string[], most = 5): string {
  if (items.length > most) return `${items.slice(0, most).join(', ')} and ${items.length - most} more`;
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** The two patterns that need different help (spec 9.4), said as on the wireframe L17. */
export function speedSentence(t: SpeedReport['topics'][number]): string | null {
  if (t.flag === 'accurate_slow') return `Accurate but slow in ${t.topic.name}: ${t.ratio} times the target. Speed drills will help.`;
  if (t.flag === 'fast_careless') return `Fast but careless in ${t.topic.name}: well under target time but ${t.accuracyPercent}% correct. Slow down a little and check each step.`;
  return null;
}

/** An area's speed in the progress table (wireframe L17D). */
export function areaSpeedText(s: AreaSpeed): string {
  if (s.state === 'slow') return `${s.ratio} × target`;
  if (s.state === 'careless') return `Fast, ${s.accuracyPercent}% correct`;
  return s.state === 'on_target' ? 'On target' : s.state === 'too_early' ? 'Too few answers' : 'No answers yet';
}

/** The line under a finished drill's score (wireframe L11-S1). */
export function bestText(result: Pick<DrillResult, 'newBest' | 'previousBest' | 'correct' | 'total' | 'answered'>, title: string, timed: boolean): string {
  if (result.total !== null && result.answered < result.total) return `You stopped early, so this does not count as a personal best.`;
  if (result.newBest) {
    const before = result.previousBest;
    if (!before) return `Your first personal best on ${title}.`;
    return `A new personal best on ${title}. Your last best was ${before.correct}${!timed && before.correct === result.correct ? ` in ${before.seconds} seconds` : ''}.`;
  }
  return result.previousBest ? `Your best on ${title} is ${result.previousBest.correct}${timed ? '' : ` in ${result.previousBest.seconds} seconds`}.` : `Have another go at ${title}.`;
}
