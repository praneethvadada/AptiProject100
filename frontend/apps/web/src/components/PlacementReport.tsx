'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { BaselineResult, Placement, PlacementMode, StudyPlan } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { Banner, Button, ButtonLink, Card, cls } from './ui';

const WORD: Record<PlacementMode, string> = { test_out: 'Skip ahead', quick_review: 'Quick review', full: 'Learn step by step' };
const CHIP: Record<PlacementMode, string> = { test_out: 'bg-ok-bg text-ok', quick_review: 'bg-warn-bg text-warn', full: 'bg-lav text-violet' };
const WHY: Record<Placement['clusters'][number]['reason'], string> = {
  strong: 'right and on time', slow: 'right but slow', unsteady: 'not steady yet', few_questions: 'too few questions to skip', weak: 'not there yet', not_asked: 'not asked in this test',
};
const Chip = ({ mode, mostly = false }: { mode: PlacementMode; mostly?: boolean }) => <span className={cls('flex-none rounded-full px-3 py-1 text-[13px] font-semibold', CHIP[mode])}>{mostly ? 'Mostly skip ahead' : WORD[mode]}</span>;

/** One line about an area, as on the wireframe: what stands out most. */
function line(a: Placement['areas'][number], mode: PlacementMode) {
  if (a.answered === 0) return 'No questions answered';
  if (a.answered * 2 < a.total) return `${a.answered} question${a.answered === 1 ? '' : 's'} only`;
  if (mode === 'test_out') return `${a.withinPercent}% within target time`;
  if (a.slow) return `${a.percent}%, a little slow`;
  return `${a.percent}% right, ${a.withinPercent}% within target time`;
}

/**
 * Where the student starts (BT-03): each area with its topic groups, the offer to skip the Foundations (FD-04),
 * and the button that builds the plan.
 */
export function PlacementReport({ placement: p, result }: { placement: Placement; result: BaselineResult }) {
  const router = useRouter();
  const [skip, setSkip] = useState(p.skipFoundations);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offered = !p.built && p.foundations.eligible;
  // Before building, the Foundations follow the choice on this page.
  const foundations = p.clusters.filter((k) => k.section === 'foundations');
  const plain = foundations.every((k) => k.mode === 'test_out') ? 'test_out' : foundations.filter((k) => k.mode === 'full').reduce((n, k) => n + k.topics.length, 0) * 2 > foundations.reduce((n, k) => n + k.topics.length, 0) ? 'full' : 'quick_review';
  const modeOf = (a: Placement['areas'][number]): PlacementMode => (a.key === 'foundations' && offered ? (skip ? 'test_out' : plain) : a.mode);
  // "Skip ahead" for a whole area must not hide that a few of its topics are still to be learnt.
  const mostly = (a: Placement['areas'][number]) => modeOf(a) === 'test_out' && !(a.key === 'foundations' && offered) && a.counts.quick_review + a.counts.full > 0;

  async function build() {
    setBusy(true); setError(null);
    try {
      await api<StudyPlan>('/v1/plan', { body: { skipFoundations: skip } });
      router.push('/roadmap?built=1');
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : 'Your plan was not built. Please try again.');
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {p.areas.map((a) => {
          const mode = modeOf(a);
          const detail = result.sections.find((s) => s.key === a.key);
          return (
            <li key={a.key}>
              <Card as="article" className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="m-0 text-[17px] font-semibold">{a.name}</h2>
                    <p className="m-0 text-[15px] text-slate">{line(a, mode)}</p>
                  </div>
                  <Chip mode={mode} mostly={mostly(a)} />
                </div>
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-semibold text-violet">Topic by topic</summary>
                  {detail?.medianSeconds != null && <p className="m-0 mb-1 text-[13px] text-slate">Typically {detail.medianSeconds} s a question; the target is {detail.targetSeconds} s.</p>}
                  <ul className="m-0 list-none p-0">
                    {p.clusters.filter((k) => k.section === a.key).map((k) => {
                      const m: PlacementMode = offered && k.section === 'foundations' && skip ? 'test_out' : k.mode;
                      return (
                        <li key={k.key} className="flex items-start justify-between gap-3 border-t border-line py-2 first:border-t-0">
                          <span className="flex min-w-0 flex-col">
                            <span className="text-[15px] font-semibold">{k.name}</span>
                            <span className="text-[13px] text-slate">{k.asked ? `${k.correct} of ${k.asked} right, ${WHY[k.reason]}` : WHY[k.reason]}</span>
                            <span className="text-[13px] text-slate">{k.topics.map((t) => t.code ?? t.name).join(', ')}</span>
                          </span>
                          <Chip mode={m} />
                        </li>
                      );
                    })}
                  </ul>
                </details>
              </Card>
            </li>
          );
        })}
      </ul>

      {offered && (
        <Banner kind="ok" title="You can skip the foundations track">
          <p className="m-0">{p.foundations.withinPercent}% at target time. Your daily warm-up keeps these skills sharp.</p>
          <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
            <input type="checkbox" className="h-5 w-5 accent-violet" checked={skip} onChange={(e) => setSkip(e.target.checked)} />Skip the foundations track
          </label>
        </Banner>
      )}

      {error && <Banner kind="err" title="Something went wrong">{error}</Banner>}
      {p.built
        ? <ButtonLink href="/roadmap" full icon="map">See my plan</ButtonLink>
        : <>
            <p className="m-0 text-[14px] text-slate">Topics marked “Skip ahead” are counted as Mastered and come back for short reviews, so a skipped topic that slips returns to you.</p>
            <Button full loading={busy} icon="map" onClick={() => void build()}>Build my roadmap</Button>
          </>}
    </div>
  );
}
