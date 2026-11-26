import type { Metadata } from 'next';
import type { StudyPlan } from '@nebriqo/shared';
import { Banner } from '@/components/ui';
import { RoadmapBoard } from '@/components/RoadmapBoard';
import { getRoadmap, learnerContext, serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Roadmap' };

export default async function Roadmap({ searchParams }: { searchParams: Promise<{ built?: string }> }) {
  await learnerContext();
  // The plan is an extra on this page: the roadmap still opens if it cannot be read. A lost session still goes to sign-in.
  const [roadmap, plan, sp] = await Promise.all([getRoadmap(), serverApi<StudyPlan>('/v1/plan').catch((e) => { if (e instanceof ServerApiError) return null; throw e; }), searchParams]);
  if (roadmap.topics.length === 0) {
    return <Banner kind="info" title="Your roadmap is being set up">The topics for your programme will appear here soon.</Banner>;
  }
  return (
    <div className="flex flex-col gap-4">
      {sp.built === '1' && plan?.built && <Banner kind="ok" title="Your plan is ready">{plan.testedOut.length ? `${plan.testedOut.length} topics are skipped and ${plan.summary.planned} are planned over ${plan.totalWeeks} weeks.` : `${plan.summary.planned} topics are planned over ${plan.totalWeeks} weeks.`}</Banner>}
      <RoadmapBoard roadmap={roadmap} plan={plan?.built ? plan : null} />
    </div>
  );
}
