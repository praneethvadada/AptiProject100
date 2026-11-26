'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { PracticeSession, PracticeTopic } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { Banner, Button, ButtonLink, Card, Muted, PillChoice } from './ui';
import { Icon } from './Icon';
import { LevelChip } from './LevelChip';

type Choice = 'mixed' | '1' | '2' | '3';

/** Before practising: where you are in the topic, what Practised needs, your pace, and which questions to take. */
export function PracticeStart({ topic }: { topic: PracticeTopic }) {
  const router = useRouter();
  const [level, setLevel] = useState<Choice>('mixed');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = topic.questions;
  const options = [
    { value: 'mixed' as const, label: 'A mix' },
    ...(q.easy ? [{ value: '1' as const, label: 'Easy' }] : []),
    ...(q.medium ? [{ value: '2' as const, label: 'Medium' }] : []),
    ...(q.hard ? [{ value: '3' as const, label: 'Hard' }] : []),
  ];
  const count = Math.min(10, level === 'mixed' ? q.total : level === '1' ? q.easy : level === '2' ? q.medium : q.hard);

  async function start() {
    setBusy(true); setError(null);
    try {
      const s = await api<PracticeSession>('/v1/practice/sessions', { body: { topicId: topic.id, level: level === 'mixed' ? null : Number(level) } });
      router.push(`/practice/session/${s.session.id}`);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : 'Practice did not start. Please try again.');
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Link href="/roadmap" className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-violet"><Icon name="back" size={18} />Roadmap</Link>
      <div>
        <p className="m-0 text-[13px] text-slate">{topic.track} · Week {topic.week}</p>
        <h1 className="m-0 text-[24px] font-bold">Practise: {topic.name}</h1>
        <div className="mt-2"><LevelChip status={topic.status} locked={topic.locked} /></div>
      </div>

      {topic.locked && topic.lock ? (
        <Banner kind="warn" title="This topic is locked"
          action={<>{topic.lock.needs.map((n) => <ButtonLink key={n.id} href={`/practice/${n.id}`} variant="secondary">Practise {n.code ?? n.name}</ButtonLink>)}</>}>
          It opens when {topic.lock.needs.map((n) => (n.code ? `${n.code} ${n.name}` : n.name)).join(' and ')} {topic.lock.needs.length === 1 ? 'is' : 'are'} practised well enough.
        </Banner>
      ) : q.total === 0 ? (
        <Banner kind="info" title="Practice questions are on their way" action={<ButtonLink href="/roadmap" variant="secondary">Back to the roadmap</ButtonLink>}>
          This topic has no questions yet. Other topics are ready to practise.
        </Banner>
      ) : (
        <>
          {topic.lock?.openedEarly && <Banner kind="info" title="Opened early by your trainer">{topic.lock.openedEarly.reason}</Banner>}
          <Card className="flex flex-col gap-2">
            <h2 className="m-0 text-lg font-semibold">Where you are</h2>
            <Muted>{topic.status === 'mastered' || topic.status === 'retained' ? topic.masteredRequirement : topic.requirement}</Muted>
            <p className="m-0 text-[15px]">{topic.answered === 0 ? 'You have not answered any questions here yet.'
              : <>You have answered <b>{topic.answered}</b>. Over your last {topic.recentWindow}, <b>{topic.recentAccuracyPercent}%</b> were right.</>}</p>
          </Card>
          <Card className="flex flex-col gap-2">
            <h2 className="m-0 flex items-center gap-2 text-lg font-semibold"><Icon name="clock" size={18} className="text-violet" />Your pace: {topic.pace.label}</h2>
            <Muted>{topic.pace.limitSeconds === null ? 'No timer while you are learning. Take your time and read each solution.' : `${topic.pace.limitSeconds} seconds for each question. Going over does not end the question.`}</Muted>
            {topic.pace.toNext.next && <p className="m-0 text-[14px] text-slate">You move up after {topic.pace.toNext.accuracyNeededPercent}% over {topic.pace.toNext.needed} questions at this pace ({topic.pace.toNext.answered} so far{topic.pace.toNext.answered ? `, ${topic.pace.toNext.accuracyPercent}% right` : ''}).</p>}
          </Card>
          {options.length > 2 && <PillChoice name="level" legend="Which questions?" options={options} value={level} onChange={setLevel} />}
          {error && <Banner kind="err" title="Practice did not start">{error}</Banner>}
          <Button full loading={busy} icon="bolt" onClick={() => void start()}>Start {count} question{count === 1 ? '' : 's'}</Button>
        </>
      )}
      {topic.lessonStatus === 'published' && !topic.locked && <ButtonLink href={`/learn/${topic.id}`} variant="ghost" full icon="book">Read the lesson first</ButtonLink>}
    </div>
  );
}
