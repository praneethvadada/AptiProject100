import type { BaselineStatus } from '@nebriqo/shared';
import { ButtonLink } from './ui';

/** Home's call to take (or finish) the baseline, then to build the plan from it. Nothing once the plan exists or while the test is not ready. */
export function BaselineReminder({ baseline, planBuilt }: { baseline: BaselineStatus; planBuilt: boolean }) {
  const { state, plan } = baseline;
  if (state === 'not_ready' || (state === 'finished' && planBuilt)) return null;
  const [title, text, label, href] = state === 'finished'
    ? ['Build your study plan', 'Your baseline is done. See where you start and get your plan week by week.', 'See where you start', '/baseline/result']
    : state === 'not_started'
    ? ['Take your baseline test', `${plan.questions} questions, about ${plan.minutes} minutes in two parts. It finds what you already know.`, 'See the baseline test', '/baseline']
    : state === 'in_progress'
      ? ['Your baseline test is running', 'The clock keeps going while you are away. Your saved answers are waiting.', 'Continue the test', '/baseline/test']
      : ['Finish your baseline test', `Part ${(baseline.stage ?? 1) + 1} starts when you are ready.`, 'Go to the next part', '/baseline/test'];
  return (
    <section aria-labelledby="baseline" className="rounded-[14px] bg-violet p-5 text-white">
      <h2 id="baseline" className="m-0 text-[20px] font-bold text-white">{title}</h2>
      <p className="m-0 mt-1 text-[15px] text-[#F3F0FF]">{text}</p>
      <ButtonLink href={href} variant="on-dark" className="mt-4">{label}</ButtonLink>
    </section>
  );
}
