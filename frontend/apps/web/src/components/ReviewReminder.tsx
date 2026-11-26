import type { ReviewView } from '@nebriqo/shared';
import { ButtonLink } from './ui';
import { Icon } from './Icon';

/** The day's warm-up (spec 7.7): shown on Home only when something is waiting. */
export function ReviewReminder({ review }: { review: ReviewView }) {
  const topics = review.due.filter((d) => d.hasQuestions).length;
  const parts = [
    topics > 0 && `${topics} topic${topics === 1 ? '' : 's'} due`,
    review.mistakes.due > 0 && `${review.mistakes.due} mistake${review.mistakes.due === 1 ? '' : 's'} to retry`,
    review.remedials.length > 0 && `${review.remedials.length} short lesson${review.remedials.length === 1 ? '' : 's'} waiting`,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <section aria-labelledby="warm-up" className="card flex flex-col gap-3 border-violet p-4">
      <div>
        <h2 id="warm-up" className="m-0 flex items-center gap-2 text-lg font-semibold"><Icon name="refresh" size={18} className="text-violet" />Start with your review</h2>
        <p className="m-0 mt-1 text-[15px] text-slate">{parts.join(' · ')}. A few minutes before new learning.</p>
      </div>
      <ButtonLink href="/review" full>Open Review</ButtonLink>
    </section>
  );
}
