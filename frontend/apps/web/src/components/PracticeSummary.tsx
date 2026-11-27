import { formatDateIST, type PracticeResult, type ProgressChange, type RemedialEvent } from '@nebriqo/shared';
import { Banner, ButtonLink, Card } from './ui';
import { Icon } from './Icon';
import { LevelChip, LOOK } from './LevelChip';

const PACE_WORD: Record<string, string> = { learning: 'Learning', steady: 'Steady', test: 'Test pace', exam_ready: 'Exam ready' };
const longDay = (d: string) => formatDateIST(d, { day: 'numeric', month: 'long' });

/** What a spaced review did to a topic. */
function ReviewOutcome({ name, review }: { name: string; review: NonNullable<ProgressChange['review']> }) {
  if (review.passed) return <Banner kind="ok" title={`${name}: review passed`}>It comes back on {longDay(review.nextOn)}.</Banner>;
  return (
    <Banner kind="warn" title={review.dropped ? `${name} is back to Practised` : `${name}: review not passed`}>
      {review.dropped ? 'This is normal after a gap. Practise it again to reach Mastered. ' : ''}It comes back for review on {longDay(review.nextOn)}.
    </Banner>
  );
}

const Lessons = ({ events }: { events: RemedialEvent[] }) => (
  <>
    {/* A lesson opened and cleared in the same session is no longer waiting: only the good news is shown. */}
    {events.filter((e) => e.type === 'cleared' || !events.some((x) => x.type === 'cleared' && x.id === e.id)).map((e) => e.type === 'opened'
      ? <Banner key={`${e.type}-${e.id}`} kind="warn" title="A short lesson is waiting for you" action={<ButtonLink href={`/review/lesson/${e.id}`} variant="secondary">Open the lesson</ButtonLink>}>You have repeated this mistake: {e.title}.</Banner>
      : <Banner key={`${e.type}-${e.id}`} kind="ok" title="Mistake cleared">You have stopped making this one: {e.title}.</Banner>)}
  </>
);

function Opened({ topics }: { topics: { slug: string; name: string }[] }) {
  if (!topics.length) return null;
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="m-0 flex items-center gap-2 text-lg font-semibold"><Icon name="spark" size={18} className="text-violet" />Now open</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {topics.map((t) => <li key={t.slug}><ButtonLink href={`/practice/${t.slug}`} variant="secondary" full>{t.name}</ButtonLink></li>)}
      </ul>
    </Card>
  );
}

/** After a session: the score and speed, what changed in your level and pace, what opened, and what to look at again. */
export function PracticeSummary({ result }: { result: PracticeResult }) {
  const p = result.progress;   // null for sessions over several topics
  const oneTopic = result.kind === 'topic' && !!p;
  const percent = Math.round((result.correct / result.answered) * 100);
  // Only a level worth celebrating: starting a topic ("Learning") is not an achievement to announce.
  const reached = p?.newStatus && p.newStatus !== 'not_started' && p.newStatus !== 'learning' && !p.review?.dropped ? p.newStatus : null;
  const timed = oneTopic && result.pace !== 'learning';
  const stat = (label: string, value: string, sub?: string) => (
    <div className="rounded-xl border border-line bg-white p-3 text-center">
      <p className="m-0 text-[13px] text-slate">{label}</p><p className="m-0 text-[22px] font-bold">{value}</p>{sub && <p className="m-0 text-[12px] text-slate">{sub}</p>}
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="m-0 text-[13px] text-slate">{result.topic.code ? `${result.topic.code} · ` : ''}{result.topic.name}</p>
        <h1 className="m-0 text-[24px] font-bold">{result.correct} of {result.answered} right</h1>
        {result.answered < result.total && <p className="m-0 text-[14px] text-slate">{result.total - result.answered} questions were left unanswered.</p>}
        {oneTopic && <div className="mt-2"><LevelChip status={p.after} /></div>}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {stat('Accuracy', `${percent}%`)}
        {stat('Typical time', `${result.medianSeconds} s`, oneTopic ? (timed ? `limit ${result.limitSeconds} s` : 'no timer') : undefined)}
        {stat('Time taken', `${result.minutes} min`)}
      </div>

      <Lessons events={result.remedials} />

      {oneTopic ? (
        <>
          {p.review && <ReviewOutcome name={result.topic.name} review={p.review} />}
          {reached ? (
            <Banner kind="ok" title={`You reached ${LOOK[reached].label}`}>
              {reached === 'practised' ? 'Topics that were waiting for this one may now be open.' : reached === 'mastered' ? 'Well done. It will come back for review so it stays.' : 'This topic is staying with you.'}
            </Banner>
          ) : (
            <Banner kind="info" title={p.requirement}>
              So far {p.accuracyPercent}% right over your last {p.window} question{p.window === 1 ? '' : 's'}; {p.answeredTotal} answered in this topic.
            </Banner>
          )}
          {p.paceChange && <Banner kind="ok" title={`You moved up to ${p.paceChange.label}`}>Your next session in this topic uses the {PACE_WORD[p.paceChange.to] ?? p.paceChange.to} pace.</Banner>}
          {p.retention && <Banner kind="ok" title={`Day ${p.retention.passedDay} review passed`}>This topic is staying with you.</Banner>}
          <Opened topics={p.topicsOpened} />
        </>
      ) : (
        <>
          {result.topics.map((t) => t.progress.review && <ReviewOutcome key={t.slug} name={t.topic.name} review={t.progress.review} />)}
          {result.topics.map((t) => t.progress.retention && <Banner key={t.slug} kind="ok" title={`${t.topic.name}: day ${t.progress.retention.passedDay} review passed`}>This topic is staying with you.</Banner>)}
          <Card className="flex flex-col gap-1">
            <h2 className="m-0 text-lg font-semibold">By topic</h2>
            <ul className="m-0 list-none p-0">
              {result.topics.map((t) => (
                <li key={t.slug} className="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
                  <span className="flex min-w-0 flex-col"><span className="font-semibold">{t.topic.code ? `${t.topic.code} · ` : ''}{t.topic.name}</span><span className="text-[13px] text-slate">{t.correct} of {t.answered} right</span></span>
                  <LevelChip status={t.progress.after} />
                </li>
              ))}
            </ul>
          </Card>
          <Opened topics={result.topics.flatMap((t) => t.progress.topicsOpened)} />
        </>
      )}

      {result.sureWrong.length > 0 && (
        <Card className="flex flex-col gap-2">
          <h2 className="m-0 text-lg font-semibold">You were sure, but these were wrong</h2>
          <p className="m-0 text-[14px] text-slate">These are worth a second look: being sure and wrong is the easiest mistake to repeat.</p>
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-[15px]">{result.sureWrong.map((w) => <li key={w.questionNo}>Question {w.questionNo}: {w.mistake}</li>)}</ul>
        </Card>
      )}

      <div className="flex flex-col gap-2">
        <ButtonLink href="/home" full icon="home">Back to today’s plan</ButtonLink>
        {result.kind === 'topic' ? <ButtonLink href={`/practice/${result.topic.id}`} variant="secondary" full icon="bolt">Practise again</ButtonLink>
          : result.kind !== 'warmup' ? <ButtonLink href="/review" variant="secondary" full icon="refresh">Back to Review</ButtonLink> : null}
        <ButtonLink href="/roadmap" variant="ghost" full icon="map">Open the roadmap</ButtonLink>
      </div>
    </div>
  );
}
