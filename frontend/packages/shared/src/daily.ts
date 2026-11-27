// Words for the daily plan, kept apart from the screen so they can be tested.
import type { DailyPlan, DayItem } from './contracts';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** "tables, squares and cubes and fraction equivalents" is hard to read: two skills are joined with a semicolon. */
const skills = (names: string[]) => names.join('; ');

export function itemText(item: DayItem, day: Pick<DailyPlan, 'topic' | 'warmup'>): string {
  const topic = day.topic?.name ?? '';
  switch (item.id) {
    case 'warmup': return day.warmup.focus.length ? `Warm-up: ${skills(day.warmup.focus.map((f) => f.name))}` : 'Warm-up';
    case 'learn': return `Learn: ${topic}, ${item.fromPart === item.toPart ? `part ${item.fromPart}` : `parts ${item.fromPart} and ${item.toPart}`}`;
    case 'practise': return `Practise: ${topic}, ${plural(item.questions, 'question')}`;
    case 'review': return item.topics ? `Review: ${plural(item.topics, 'topic')} due` : 'Mixed practice';
    case 'mistakes': return item.due ? `Mistake book: ${plural(item.due, 'question')} due` : 'Mistake book';
  }
}

/** The line under today's topic: what the new learning is, and how long the rest of the day takes. */
export function missionText(day: DailyPlan): string {
  const learn = day.items.find((i) => i.id === 'learn'), practise = day.items.find((i) => i.id === 'practise');
  const steps: string[] = [];
  if (learn?.id === 'learn') steps.push(learn.fromPart === learn.toPart ? 'one lesson part' : 'two lesson parts');
  if (practise?.id === 'practise') steps.push(`${plural(practise.questions, 'question')}${day.topic?.timed ? ` at ${day.topic.pace} pace` : ' with no timer'}`);
  const left = day.items.filter((i) => !i.done).reduce((n, i) => n + i.minutes, 0);
  const first = steps.join(', then ');
  return `${first ? `${first[0]!.toUpperCase()}${first.slice(1)}. ` : ''}About ${left} minutes for what is left today.`;
}
