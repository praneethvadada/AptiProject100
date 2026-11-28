'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Lesson, TopicCard, PracticeTopic, PracticeSession } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { isSavedOffline, saveLessonOffline } from '@/lib/offline';
import { flush, hold } from '@/lib/outbox';
import { useStudent } from './Offline';
import { BlankStep } from './BlankStep';
import { Diagram, FormulaCard, RecallCards, SolvedExample } from './LessonParts';
import { LevelChip } from './LevelChip';
import { Formula } from './Formula';
import { Icon } from './Icon';
import { LessonText } from './LessonText';
import { Modal } from './Modal';
import { Banner, Button, ButtonLink, Chip, cls } from './ui';

const plansOn = process.env.NEXT_PUBLIC_FEATURE_PLANS === 'true';
const KIND_LABEL: Record<string, string> = { concept: 'Key idea', example: 'Worked example', formula: 'Formula card', check: 'Quick check', tip: 'Tip' };

type View =
  | { s: 'loading' }
  | { s: 'lesson'; lesson: Lesson; fromCache?: boolean }
  | { s: 'limit'; topicName: string; message: string; started: number }
  | { s: 'error'; message: string };

/** L5 Lesson, L6 Lesson in preparation, S4 Weekly limit on the free plan, S10 In preparation, L5-S1 Saved for offline. */
export function LessonView({ topicId, startPart }: { topicId: string; startPart?: number }) {
  const router = useRouter();
  const userId = useStudent();
  const [view, setView] = useState<View>({ s: 'loading' });
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [saved, setSaved] = useState(false);
  const [online, setOnline] = useState(true);
  const [moving, setMoving] = useState(false);
  const [sheet, setSheet] = useState(false);
  const closeSheet = useCallback(() => setSheet(false), []);
  // The student's level in this topic (LN-01), and whether it can be practised. Left empty when offline.
  const [practice, setPractice] = useState<PracticeTopic | null>(null);
  useEffect(() => {
    let live = true;
    api<PracticeTopic>(`/v1/practice/topics/${topicId}`).then((t) => { if (live) setPractice(t); }).catch(() => undefined);
    return () => { live = false; };
  }, [topicId, finished]);

  const sendProgress = useCallback((i: { topicId: string; chunkOrder: number; completed?: boolean }) => api(`/v1/content/topics/${i.topicId}/progress`, { body: { chunkOrder: i.chunkOrder, completed: i.completed } }), []);

  const load = useCallback(async () => {
    setView({ s: 'loading' });
    try {
      // In light mode the pictures are left out until asked for.
      const light = document.documentElement.hasAttribute('data-light') ? '?light=1' : '';
      const lesson = await api<Lesson>(`/v1/content/topics/${topicId}/lesson${light}`);
      const last = lesson.chunks.length - 1;
      const wanted = startPart !== undefined && startPart >= 0 && startPart <= last ? startPart : null;
      setIndex(wanted ?? (lesson.progress.completed ? 0 : Math.min(lesson.progress.lastChunkOrder, Math.max(last, 0))));
      setView({ s: 'lesson', lesson });
    } catch (e) {
      if (e instanceof ApiFailure && e.code === 'weekly_topic_limit') return setView({ s: 'limit', topicName: String(e.body.details?.topicName ?? 'This topic'), message: e.message, started: Number(e.body.details?.started ?? 2) });
      if (e instanceof ApiFailure && e.code === 'guardian_consent_required') return router.replace('/join/guardian');
      if (e instanceof ApiFailure && e.code === 'consent_withdrawn') return router.replace('/access');
      if (e instanceof ApiFailure && e.status === 404) return setView({ s: 'error', message: 'We could not find that topic. It may have moved.' });
      setView({ s: 'error', message: e instanceof ApiFailure ? e.message : 'This lesson did not load.' });
    }
  }, [topicId, router, startPart]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update); window.addEventListener('offline', update);
    void isSavedOffline(topicId).then(setSaved).catch(() => undefined);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, [topicId]);

  async function record(chunkOrder: number, completed = false): Promise<boolean> {
    const keep = () => { hold(userId, { type: 'progress', topicId, body: { chunkOrder, ...(completed ? { completed } : {}) } }); void flush(userId); };
    if (!navigator.onLine) { keep(); return true; }
    try { await sendProgress({ topicId, chunkOrder, completed }); return true; }
    catch (e) {
      if (e instanceof ApiFailure && e.code === 'weekly_topic_limit') {
        setView({ s: 'limit', topicName: String(e.body.details?.topicName ?? 'This topic'), message: e.message, started: Number(e.body.details?.started ?? 2) });
        return false;
      }
      keep(); // network trouble: keep the place and move on
      return true;
    }
  }

  async function go(to: number) {
    if (view.s !== 'lesson') return;
    setMoving(true);
    const ok = to > index ? await record(to) : true;
    setMoving(false);
    if (ok) { setIndex(to); document.getElementById('part-title')?.focus(); window.scrollTo({ top: 0 }); }
  }
  async function finish() {
    if (view.s !== 'lesson') return;
    setMoving(true);
    const ok = await record(view.lesson.chunks.length - 1, true);
    setMoving(false);
    if (ok) { setFinished(true); window.scrollTo({ top: 0 }); }
  }

  if (view.s === 'loading') return <div className="flex flex-col gap-4" role="status" aria-busy="true" aria-label="Loading the lesson"><div className="skeleton h-6 w-1/3" /><div className="skeleton h-10 w-2/3" /><div className="skeleton h-12" /><div className="skeleton h-64" /></div>;
  if (view.s === 'error') return <div className="flex flex-col gap-4"><Banner kind="err" title="This lesson did not load">{view.message}</Banner><div className="flex gap-2"><Button icon="refresh" onClick={() => void load()}>Try again</Button><ButtonLink href="/learn" variant="ghost">Back to lessons</ButtonLink></div></div>;
  if (view.s === 'limit') return <WeeklyLimit topicName={view.topicName} message={view.message} started={view.started} />;

  const { lesson } = view;
  if (lesson.status === 'in_preparation') return <InPreparation lesson={lesson} />;
  if (finished) return <Finished lesson={lesson} practice={practice} />;

  const chunk = lesson.chunks[index]!;
  const last = index === lesson.chunks.length - 1;
  const mark = lesson.bookmarks.find((b) => b.partOrder === chunk.order);
  const setMarks = (bookmarks: Lesson['bookmarks']) => setView({ s: 'lesson', lesson: { ...lesson, bookmarks } });
  return (
    <article className="flex min-w-0 flex-col gap-4" aria-labelledby="lesson-title">
      <div className="flex items-center justify-between gap-2">
        <Link href="/learn" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-violet"><Icon name="back" size={18} />Lessons</Link>
        <SaveOffline topicId={topicId} name={lesson.topicName} saved={saved} onSaved={() => setSaved(true)} />
      </div>
      <div>
        <p className="m-0 text-[13px] text-slate">{lesson.track} · Week {lesson.week}</p>
        <h1 id="lesson-title" className="m-0 text-[24px] font-bold">{lesson.topicName}</h1>
        {practice && <div className="mt-2"><LevelChip status={practice.status} locked={practice.locked} /></div>}
      </div>

      <nav aria-label="Parts of this lesson" className="min-w-0">
        <ol className="relative m-0 flex list-none gap-1.5 overflow-x-auto p-0 pb-1">
          {lesson.chunks.map((c, i) => (
            <li key={c.id} className="flex-none">
              <button type="button" onClick={() => void go(i)} aria-current={i === index ? 'step' : undefined}
                className={cls('min-h-11 whitespace-nowrap rounded-full border-[1.5px] px-3 text-[13px] font-semibold', i === index ? 'border-violet bg-violet text-white' : i < index || i <= lesson.progress.lastChunkOrder ? 'border-violet bg-lav text-violet' : 'border-control bg-white text-ink')}>
                <span className="sr-only">Part {i + 1}: </span>{c.title.length > 24 ? KIND_LABEL[c.kind] : c.title}
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true"><div className="h-full rounded-full bg-violet transition-all" style={{ width: `${((index + 1) / lesson.chunks.length) * 100}%` }} /></div>
        <p className="m-0 mt-1 text-[13px] text-slate" aria-live="polite">Part {index + 1} of {lesson.chunks.length}</p>
      </nav>

      {!online && <Banner kind="off" title={saved ? 'Saved for offline' : 'You are offline'}>{saved ? 'This lesson is on your phone. Your place is sent when you reconnect.' : 'Keep reading. Your place in this lesson is saved on this phone and sent when you reconnect.'}</Banner>}
      {index === 0 && lesson.progress.completed && <Banner kind="ok" title="You have read this lesson">Read it again any time; going over it helps it stay.</Banner>}

      <section className="card relative overflow-hidden p-5" style={{ backgroundImage: WATERMARK }} aria-labelledby="part-title">
        {!chunk.recall && !chunk.example && !chunk.title.toLowerCase().startsWith(KIND_LABEL[chunk.kind]!.toLowerCase()) && <p className="m-0 text-[13px] font-semibold text-violet">{KIND_LABEL[chunk.kind]}</p>}
        <div className="mb-3 flex items-start justify-between gap-2">
          <h2 id="part-title" tabIndex={-1} className="m-0 text-[20px] font-bold">{chunk.title}</h2>
          <button type="button" onClick={() => setSheet(true)} aria-label={mark ? 'Bookmarked. Edit the note' : 'Bookmark and add a note'} aria-haspopup="dialog"
            className={cls('inline-flex h-11 w-11 flex-none items-center justify-center rounded-[10px] border-[1.5px]', mark ? 'border-violet bg-lav text-violet' : 'border-control bg-white text-ink')}>
            <Icon name="bookmark" size={20} fill={mark ? 'currentColor' : 'none'} />
          </button>
        </div>
        {mark?.note && <p className="m-0 mb-3 rounded-lg bg-lav px-3 py-2 text-[14px] text-ink"><span className="font-semibold">Your note: </span>{mark.note}</p>}
        <LessonText body={chunk.body} />
        {chunk.formula && chunk.formula.split('\n').map((f, i) => <Formula key={i} tex={f} />)}
        {chunk.diagram && <Diagram key={chunk.id} diagram={chunk.diagram} topicId={topicId} part={chunk.order} />}
        {chunk.recall && <RecallCards key={chunk.id} recall={chunk.recall} />}
        {chunk.formulas && <FormulaCard key={chunk.id} formulas={chunk.formulas} />}
        {chunk.example && <SolvedExample key={chunk.id} example={chunk.example} />}
        {chunk.blank && <div className="mt-3"><BlankStep key={chunk.id} blank={chunk.blank} label={chunk.kind === 'check' ? 'Quick check' : 'Your turn for one step'} /></div>}
      </section>

      {sheet && <BookmarkSheet topicId={topicId} partOrder={chunk.order} partTitle={chunk.title} topicName={lesson.topicName} current={mark ?? null}
        onClose={closeSheet}
        onSaved={(note) => { setMarks([...lesson.bookmarks.filter((b) => b.partOrder !== chunk.order), { partOrder: chunk.order, note }]); setSheet(false); }}
        onRemoved={() => { setMarks(lesson.bookmarks.filter((b) => b.partOrder !== chunk.order)); setSheet(false); }} />}

      <div className="sticky bottom-16 z-10 flex gap-2 bg-bg/95 py-2 md:bottom-0">
        {index > 0 && <Button variant="secondary" onClick={() => void go(index - 1)} icon="back">Previous</Button>}
        {last ? <Button full loading={moving} onClick={() => void finish()} icon="check">Finish the lesson</Button>
          : <Button full className="min-w-0" loading={moving} onClick={() => void go(index + 1)}><span className="truncate">Next: {shortTitle(lesson.chunks[index + 1]!)}</span></Button>}
      </div>
    </article>
  );
}

function shortTitle(c: Lesson['chunks'][number]) {
  return c.title.length > 26 ? KIND_LABEL[c.kind]!.toLowerCase() : c.title;
}

const WATERMARK = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="260" height="160"><text x="0" y="90" transform="rotate(-18 130 80)" font-family="Inter,sans-serif" font-size="15" fill="#5B36D1" fill-opacity="0.03">NEBRIQO · Powered by CCC</text></svg>')}")`;

/** L5-S2: bookmark the part with an optional note. Saved notes appear in Lessons, under Bookmarks. */
function BookmarkSheet({ topicId, partOrder, partTitle, topicName, current, onClose, onSaved, onRemoved }: {
  topicId: string; partOrder: number; partTitle: string; topicName: string; current: { note: string | null } | null;
  onClose: () => void; onSaved: (note: string | null) => void; onRemoved: () => void;
}) {
  const [note, setNote] = useState(current?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api<{ note: string | null }>(`/v1/content/topics/${topicId}/parts/${partOrder}/bookmark`, { method: 'PUT', body: { note: note.trim() || undefined } });
      onSaved(r.note);
    } catch (e) { setError(e instanceof ApiFailure ? (e.field('note') ?? e.message) : 'Your bookmark was not saved. Try again.'); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/v1/content/topics/${topicId}/parts/${partOrder}/bookmark`, { method: 'DELETE' }); onRemoved(); }
    catch { setError('The bookmark was not removed. Try again.'); }
    finally { setBusy(false); }
  };
  return (
    <Modal sheet labelledBy="bm-title" onClose={onClose}>
      <div className="w-full rounded-t-2xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:rounded-2xl">
        <h2 id="bm-title" className="m-0 text-[20px] font-bold">{current ? 'Bookmarked' : 'Bookmark this part'}</h2>
        <p className="m-0 mt-1 text-[14px] text-slate">{partTitle}, in {topicName}</p>
        <label htmlFor="bm-note" className="mt-4 block text-sm font-semibold">Your note (optional)</label>
        <textarea ref={ref} id="bm-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: always divide by the starting value."
          aria-describedby="bm-hint" className="mt-1.5 w-full rounded-[10px] border-[1.5px] border-control bg-white p-3 text-base" />
        <p id="bm-hint" className="m-0 mt-1 text-[13px] text-slate">Find it later in Lessons, under Bookmarks.</p>
        {error && <p role="alert" className="m-0 mt-2 text-[14px] font-medium text-err">{error}</p>}
        <div className="mt-4 flex flex-col gap-2">
          <Button full loading={busy} onClick={() => void save()}>{current ? 'Save note' : 'Save bookmark'}</Button>
          {current ? <Button full variant="ghost" onClick={() => void remove()}>Remove bookmark</Button> : <Button full variant="ghost" onClick={onClose}>Cancel</Button>}
        </div>
      </div>
    </Modal>
  );
}

function SaveOffline({ topicId, name, saved, onSaved }: { topicId: string; name: string; saved: boolean; onSaved: () => void }) {
  const userId = useStudent();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (saved) return <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ok" role="status"><Icon name="check" size={16} />Saved for offline</span>;
  return (
    <Button variant="ghost" loading={busy} icon={failed ? 'alert' : 'phone'} onClick={async () => {
      setBusy(true); setFailed(false);
      try { if (await saveLessonOffline(userId, topicId, name)) onSaved(); else setFailed(true); } catch { setFailed(true); } finally { setBusy(false); }
    }}>{failed ? 'Could not save. Try again' : 'Save for offline'}</Button>
  );
}

function Finished({ lesson, practice }: { lesson: Lesson; practice: PracticeTopic | null }) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const canPractise = !!practice && !practice.locked && practice.questions.total > 0;
  /** The lesson ends with a quick check of a few questions (LN-07): a short practice session, with the same feedback. */
  async function quickCheck() {
    setStarting(true); setCheckError(null);
    try {
      const s = await api<PracticeSession>('/v1/practice/sessions', { body: { topicId: lesson.topicId, count: 4 } });
      router.push(`/practice/session/${s.session.id}`);
    } catch (e) { setCheckError(e instanceof ApiFailure ? e.message : 'The quick check did not start. Please try again.'); setStarting(false); }
  }
  const [next, setNext] = useState<TopicCard | null>(null);
  useEffect(() => {
    api<TopicCard[]>('/v1/content/topics').then((ts) => setNext(ts.find((t) => t.id !== lesson.topicId && t.lessonStatus === 'published' && t.chunksRead < t.chunksTotal) ?? null)).catch(() => undefined);
  }, [lesson.topicId]);

  return (
    <section className="flex flex-col items-start gap-4" aria-labelledby="done">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ok-bg text-ok"><Icon name="check" size={30} strokeWidth={2.4} /></span>
      <h1 id="done" tabIndex={-1} ref={(el) => el?.focus()} className="m-0 text-[24px] font-bold">Lesson read: {lesson.topicName}</h1>
      <p className="m-0 text-[16px]">{canPractise ? 'Well done. Check yourself with a few questions, then practise: that is what makes it stay.' : 'Well done. When practice opens for this topic, having read the lesson will help.'}</p>
      {checkError && <Banner kind="err" title="The quick check did not start">{checkError}</Banner>}
      {canPractise && <Button full icon="check" loading={starting} onClick={() => void quickCheck()}>Quick check: {Math.min(4, practice!.questions.total)} questions</Button>}
      {canPractise && <ButtonLink href={`/practice/${lesson.topicId}`} variant="secondary" full icon="bolt">Practise this topic</ButtonLink>}
      {next && <ButtonLink href={`/learn/${next.id}`} full variant={canPractise ? 'secondary' : 'primary'}>Next lesson: {next.name}</ButtonLink>}
      <ButtonLink href="/learn" variant="secondary" full>Back to lessons</ButtonLink>
    </section>
  );
}

function InPreparation({ lesson }: { lesson: Lesson }) {
  const [watching, setWatching] = useState(lesson.notifyRequested);
  const [busy, setBusy] = useState(false);
  const outline = lesson.outline.length ? lesson.outline : ['Key idea', 'Worked examples', 'Formula card', 'Quick check'];
  return (
    <section className="flex flex-col gap-4" aria-labelledby="prep-title">
      <Link href="/learn" className="inline-flex min-h-11 w-fit items-center gap-1.5 font-semibold text-violet"><Icon name="back" size={18} />Lessons</Link>
      <div>
        <p className="m-0 text-[13px] text-slate">{lesson.track} · Week {lesson.week}</p>
        <h1 id="prep-title" className="m-0 text-[24px] font-bold">{lesson.topicName}</h1>
        <div className="mt-2"><Chip kind="prep">In preparation</Chip></div>
      </div>
      <p className="m-0 text-[16px]">{lesson.expectedNote ?? 'This lesson is being written and reviewed by the CCC content team.'}</p>
      <div className="card p-4">
        <h2 className="m-0 mb-2 text-base font-semibold">What the lesson will cover</h2>
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-[15px]">{outline.map((o) => <li key={o}>{o}</li>)}</ul>
      </div>
      {watching
        ? <Banner kind="ok" title="We will tell you when it is ready" action={<Button variant="ghost" loading={busy} onClick={async () => { setBusy(true); try { await api(`/v1/content/topics/${lesson.topicId}/notify`, { method: 'DELETE' }); setWatching(false); } finally { setBusy(false); } }}>Stop reminding me</Button>}>You will get a message on NEBRIQO and your phone.</Banner>
        : <Button variant="secondary" full loading={busy} icon="bell" onClick={async () => { setBusy(true); try { await api(`/v1/content/topics/${lesson.topicId}/notify`, { method: 'POST' }); setWatching(true); } finally { setBusy(false); } }}>Tell me when it is ready</Button>}
      <ButtonLink href="/learn" variant="ghost" full>Read another lesson meanwhile</ButtonLink>
    </section>
  );
}

function WeeklyLimit({ topicName, message, started }: { topicName: string; message: string; started: number }) {
  const rest = message.replace(/^You have started \d+ new topics this week\. /, '');
  return (
    <section className="flex flex-col gap-4" aria-labelledby="limit-title">
      <Link href="/learn" className="inline-flex min-h-11 w-fit items-center gap-1.5 font-semibold text-violet"><Icon name="back" size={18} />Lessons</Link>
      <div>
        <p className="m-0 text-[13px] text-slate">Topic</p>
        <h1 id="limit-title" className="m-0 text-[24px] font-bold">{topicName}</h1>
      </div>
      <Banner kind="info" title={`You have started ${started} new topics this week`}>{rest}</Banner>
      <div className="flex flex-col gap-2">
        <ButtonLink href="/learn" full>Keep reading this week’s topics</ButtonLink>
        <ButtonLink href="/join-code" variant="secondary" full>I have a join code</ButtonLink>
        {plansOn && <ButtonLink href="/plans" variant="ghost" full>Compare plans</ButtonLink>}
      </div>
    </section>
  );
}
