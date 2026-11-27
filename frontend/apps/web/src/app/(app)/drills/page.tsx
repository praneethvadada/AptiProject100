import type { Metadata } from 'next';
import Link from 'next/link';
import { speedSentence, type DrillCatalogue, type SpeedReport } from '@nebriqo/shared';
import { Icon } from '@/components/Icon';
import { DrillButton } from '@/components/StartDrill';
import { Card, Muted } from '@/components/ui';
import { learnerContext, serverApi, ServerApiError } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Speed drills' };

/** Speed drills (SP-05) and the student's speed against the target for each topic (SP-06). */
export default async function DrillsPage() {
  await learnerContext();
  const [d, speed] = await Promise.all([
    serverApi<DrillCatalogue>('/v1/drills'),
    serverApi<SpeedReport>('/v1/speed').catch((e) => { if (e instanceof ServerApiError) return null; throw e; }),
  ]);
  const flagged = speed?.topics.filter((t) => t.flag) ?? [];
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="m-0 text-[24px] font-bold">Speed drills</h1>
        <Muted>Short rounds that make the basics quick. They do not change your topic levels.</Muted>
      </div>

      <section aria-labelledby="sprints" className="flex flex-col gap-2">
        <h2 id="sprints" className="m-0 flex items-center gap-2 text-lg font-semibold"><Icon name="bolt" size={18} className="text-violet" />{d.sprintSeconds}-second sprints</h2>
        <div className="grid grid-cols-2 gap-2">
          {d.sprints.map((s) => <DrillButton key={s.skill} kind={s.kind} skill={s.skill} name={s.name} detail={s.best ? `Best: ${s.best.correct}` : 'No best yet'} />)}
        </div>
      </section>

      <section aria-labelledby="sets" className="flex flex-col gap-2">
        <h2 id="sets" className="m-0 text-lg font-semibold">Timed sets</h2>
        <DrillButton kind="calculation" skill="mixed" name={d.calculation.name} detail={`${d.calculation.questions} questions from the foundation skills. ${d.calculation.best ? `Best: ${d.calculation.best.correct} in ${d.calculation.best.seconds} s` : 'No best yet'}`} />
        <DrillButton kind="recognition" skill="mixed" name={d.recognition.name} detail={`Look for ${d.recognitionSeconds} seconds, then pick the topic and the first step. ${d.recognition.best ? `Best: ${d.recognition.best.correct} of ${d.recognition.questions}` : 'No best yet'}`} />
      </section>

      <section aria-labelledby="shortcuts" className="flex flex-col gap-2">
        <h2 id="shortcuts" className="m-0 text-lg font-semibold">Shortcut drills</h2>
        <p className="m-0 text-[14px] text-slate">One quick method at a time, shown after each answer.</p>
        <div className="grid grid-cols-2 gap-2">
          {d.shortcuts.map((s) => <DrillButton key={s.skill} kind={s.kind} skill={s.skill} name={s.name} detail={s.best ? `Best: ${s.best.correct} of ${s.questions} in ${s.best.seconds} s` : 'No best yet'} />)}
        </div>
      </section>

      <Card as="section" className="flex flex-col gap-3">
        <h2 className="m-0 text-lg font-semibold">Your speed</h2>
        {!speed ? <Muted>Your speed report cannot be loaded just now.</Muted>
          : speed.topics.length === 0 ? <Muted>Practise a few topics and your time for each one shows here, next to the target.</Muted> : (
            <>
              {flagged.map((t) => <p key={t.topic.id} className="m-0 text-[15px]">{speedSentence(t)} <Link href={`/practice/${t.topic.id}`} className="font-semibold text-violet">Practise it</Link></p>)}
              {flagged.length === 0 && <Muted>No topic stands out as slow or careless. A topic needs {speed.minAnswers} answers before it is judged.</Muted>}
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-violet">Time for each topic</summary>
                <ul className="m-0 list-none p-0">
                  {speed.topics.map((t) => (
                    <li key={t.topic.id} className="flex items-start justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
                      <span className="flex min-w-0 flex-col"><span className="font-semibold">{t.topic.code ? `${t.topic.code} · ` : ''}{t.topic.name}</span>
                        <span className="text-[13px] text-slate">{t.accuracyPercent}% right over {t.answers} answer{t.answers === 1 ? '' : 's'}</span></span>
                      <span className="flex flex-none flex-col items-end"><span className="font-semibold tabular-nums">{t.medianSeconds} s</span>
                        <span className="text-[13px] text-slate">{t.targetSeconds ? `target ${t.targetSeconds} s` : 'no target'}</span></span>
                    </li>
                  ))}
                </ul>
                <p className="m-0 text-[13px] text-slate">The typical (middle) time of your last {speed.recent} answers in each topic.</p>
              </details>
            </>
          )}
      </Card>
    </div>
  );
}
