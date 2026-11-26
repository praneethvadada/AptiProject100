import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { formatDateIST, type BaselineResult, type Placement } from '@nebriqo/shared';
import { PlacementReport } from '@/components/PlacementReport';
import { Banner, ButtonLink, Muted } from '@/components/ui';
import { learnerContext, serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Baseline result' };

/** The score (BT-04) and where the student starts in each area (BT-03; wireframe L13). */
export default async function BaselineResultPage() {
  await learnerContext();
  let r: BaselineResult;
  try { r = await serverApi<BaselineResult>('/v1/baseline/result'); }
  catch (e) { if (e instanceof ServerApiError && e.code === 'not_finished') redirect('/baseline'); throw e; }
  // The score is shown even if placement cannot be worked out just now. A lost session still goes to sign-in.
  const placement = await serverApi<Placement>('/v1/placement').catch((e) => { if (e instanceof ServerApiError) return null; throw e; });
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="m-0 text-[26px] font-bold">You scored {r.score.percent}% in {r.minutes} minute{r.minutes === 1 ? '' : 's'}</h1>
        <Muted>{r.score.correct} of {r.score.total} right, {r.score.answered} answered, on {formatDateIST(r.finishedAt)}. Here is where you start in each area.</Muted>
      </div>
      {r.timedOutParts.length > 0 && <Banner kind="info" title={r.timedOutParts.length > 1 ? 'Time ran out in both parts' : `Time ran out in part ${r.timedOutParts[0]}`}>The answers you gave in time were counted.</Banner>}
      {placement ? <PlacementReport placement={placement} result={r} /> : (
        <>
          <Banner kind="warn" title="Where you start is not ready yet">Your score is safe. Open this page again in a moment.</Banner>
          <ButtonLink href="/baseline/result" full icon="refresh">Try again</ButtonLink>
        </>
      )}
    </div>
  );
}
