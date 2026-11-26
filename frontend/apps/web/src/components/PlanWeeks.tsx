import { formatDateIST, type StudyPlan } from '@nebriqo/shared';
import { Banner, cls } from './ui';
import { Icon } from './Icon';

type Built = Extract<StudyPlan, { built: true }>;
type Topic = Built['weeks'][number]['topics'][number] | Built['testedOut'][number];

// As on the wireframe (L2): a tinted chip with a mark and the topic's name. The mark and the spoken label carry the level too.
const LOOKS = {
  locked: { word: 'Locked', chip: 'bg-[#F1F5F9] text-[#475569]', mark: 'lock' },
  not_started: { word: 'Not started', chip: 'bg-[#F1F5F9] text-[#475569]', mark: 'dot' },
  learning: { word: 'Learning', chip: 'bg-info-bg text-info', mark: 'dot' },
  practised: { word: 'Practised', chip: 'bg-lav text-violet', mark: 'dot' },
  mastered: { word: 'Mastered', chip: 'bg-ok-bg text-ok', mark: 'check' },
  retained: { word: 'Retained', chip: 'bg-warn-bg text-warn', mark: 'check' },
} as const;

function TopicChip({ t, selected, onSelect }: { t: Topic; selected: boolean; onSelect: (id: string) => void }) {
  const l = LOOKS[t.locked ? 'locked' : t.status];
  const quick = 'mode' in t && t.mode === 'quick_review';
  return (
    <button type="button" onClick={() => onSelect(t.id)} aria-pressed={selected} aria-label={`${t.name}, ${l.word}${quick ? ', quick review' : ''}`}
      className={cls('inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-left text-[15px] font-semibold', l.chip, selected ? 'border-ink' : 'border-transparent')}>
      {l.mark === 'dot' ? <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rounded-full bg-current" /> : <Icon name={l.mark} size={15} strokeWidth={2.4} className="flex-none" />}
      <span className="min-w-0">{t.name}{quick && <span className="font-normal"> · quick review</span>}</span>
    </button>
  );
}

/** The student's own plan week by week (LP-04, LP-05): this week stands out; tested-out topics are listed apart. */
export function PlanWeeks({ plan, shows, selected, onSelect }: { plan: Built; shows: (id: string) => boolean; selected: string | null; onSelect: (id: string) => void }) {
  const chips = (list: Topic[]) => <div className="flex flex-wrap gap-2">{list.map((t) => <TopicChip key={t.id} t={t} selected={t.id === selected} onSelect={onSelect} />)}</div>;
  const skipped = plan.testedOut.filter((t) => shows(t.id));
  const dayOne = (week: number) => formatDateIST(new Date(Date.parse(`${plan.startDate}T00:00:00Z`) + (week - 1) * 7 * 86_400_000), { day: 'numeric', month: 'short' });
  return (
    <div className="flex flex-col gap-3">
      {plan.tooTight && (
        <Banner kind="warn" title={`This plan needs about ${plan.hoursNeeded} hours a week`}>
          {plan.batchName ? 'Your batch is' : 'It is'} set to {plan.hoursPerWeek} hours a week for {plan.totalWeeks} weeks. Give it a little more time, or ask your trainer.
        </Banner>
      )}
      {skipped.length > 0 && (
        <details className="card p-4">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-semibold">Skipped after your baseline<span className="text-[14px] font-normal text-slate">{skipped.length} topics</span></summary>
          <div className="mt-2">{chips(skipped)}</div>
        </details>
      )}
      {plan.weeks.map((w) => {
        const here = w.week === plan.currentWeek;
        const list = w.topics.filter((t) => shows(t.id));
        return (
          <section key={w.week} aria-labelledby={`pw${w.week}`} aria-current={here ? 'step' : undefined} className={cls('rounded-[14px] border p-4', here ? 'border-violet bg-lav' : 'border-line bg-white')}>
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <h2 id={`pw${w.week}`} className="m-0 text-[17px] font-bold">Week {w.week} <span className="ml-1 text-[13px] font-normal text-slate">from {dayOne(w.week)}</span></h2>
              {here && <span className="flex-none rounded-full bg-white px-3 py-1 text-[13px] font-semibold text-violet">You are here</span>}
            </div>
            {list.length ? chips(list) : <p className="m-0 text-[14px] text-slate">{w.topics.length ? 'No topics of this track this week.' : 'No new topics: review, practice and mock tests.'}</p>}
            {here && plan.summary.behind > 0 && <p className="m-0 mt-2.5 text-[14px] text-slate">{plan.summary.behind} topic{plan.summary.behind === 1 ? ' from an earlier week is' : 's from earlier weeks are'} not practised yet. Pick them up when you can.</p>}
          </section>
        );
      })}
    </div>
  );
}
