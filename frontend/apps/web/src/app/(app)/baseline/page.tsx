import type { Metadata } from 'next';
import type { BaselineStatus } from '@nebriqo/shared';
import { BaselineStart } from '@/components/BaselineStart';
import { Banner, ButtonLink, Card, Muted, WhatHappens } from '@/components/ui';
import { learnerContext, serverApi } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Baseline test' };

export default async function BaselinePage() {
  await learnerContext();
  const b = await serverApi<BaselineStatus>('/v1/baseline');
  const { plan } = b;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="m-0 text-[24px] font-bold">Baseline test</h1>
        <Muted>It finds what you already know, so you do not spend weeks on it again, and where to start on the rest. It is not graded.</Muted>
      </div>

      <Card className="flex flex-col gap-3">
        <h2 className="m-0 text-lg font-semibold">{plan.questions} questions, {plan.minutes} minutes, in {plan.parts.length} parts</h2>
        <ul className="m-0 flex list-none flex-col p-0">
          {plan.sections.map((s) => (
            <li key={s.key} className="flex justify-between gap-3 border-t border-line py-2 text-[15px] first:border-t-0"><span>{s.name}</span><span className="flex-none text-slate">{s.questions} questions</span></li>
          ))}
        </ul>
        <p className="m-0 text-[14px] text-slate">{plan.parts.map((p) => `Part ${p.stage}: ${p.questions} questions, ${p.minutes} minutes.`).join(' ')} Part 2 asks harder questions where you did well.</p>
      </Card>

      {b.state === 'finished' ? (
        <>
          <Banner kind="ok" title="You have taken the baseline">You scored {b.percent}%.</Banner>
          <ButtonLink href="/baseline/result" full>See your result</ButtonLink>
        </>
      ) : b.state === 'in_progress' ? (
        <>
          <Banner kind="warn" title={`Part ${b.stage} is running`}>The clock keeps going while you are away. Your saved answers are waiting.</Banner>
          <ButtonLink href="/baseline/test" full icon="arrow">Continue the test</ButtonLink>
        </>
      ) : b.state === 'between_parts' ? (
        <>
          <Banner kind="info" title={`Part ${b.stage} is done`}>Part {(b.stage ?? 1) + 1} starts when you are ready.</Banner>
          <ButtonLink href="/baseline/test" full icon="arrow">Go to the next part</ButtonLink>
        </>
      ) : b.state === 'not_ready' ? (
        <Banner kind="info" title="Your baseline test is being prepared">It will appear here. Until then, lessons and practice count towards your plan.</Banner>
      ) : (
        <>
          <WhatHappens title="Before you start" items={[
            `The clock starts at once. Set aside about ${plan.parts[0]!.minutes} minutes for part 1; you can pause before part 2.`,
            'Every answer is saved as you go. If your connection drops, carry on: answers wait on your phone and are sent when you are back.',
            'Wrong answers do not take marks away. You can skip a question, flag it and come back within the same part.',
            'A part ends by itself when its time is over. You can take the baseline once.',
          ]} />
          <BaselineStart label="Start part 1" />
        </>
      )}
    </div>
  );
}
