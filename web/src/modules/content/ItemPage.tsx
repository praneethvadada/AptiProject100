import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../lib/api';
import { Notice, useLoad } from '../../components/ui';
import { Confirm, Loading, Modal, PageHead, Problem, useToast } from '../../shell/kit';
import { LessonPreview } from './Lesson';
import { KEYS, LEVELS, StatusBadge, TYPE_LABEL, studio, useTopics, type Flag, type ItemType, type Mistake, type Status } from './shared';

type Item = { id: string; type: ItemType; topicSlug: string; status: Status; version: number; data: any; flags: Flag[]; rights: string; sourceTitle: string | null; sourcePage: string | null; origin: string;
  createdByName: string | null; reviewedByName: string | null; mine: boolean; reviewNote: string | null; publishedVersion: number | null };
type History = { at: string; action: string; version: number; note: string | null; byName: string | null; you: boolean };
export type ItemView = { item: Item; history: History[]; actions: string[]; approveRefusal: string | null; problems: { field: string; message: string }[] };

const ACTION_WORD: Record<string, string> = { created: 'Created', imported: 'Imported from Excel', edited: 'Changed', submitted: 'Sent for review', approved: 'Approved', sent_back: 'Sent back', rejected: 'Rejected', new_version: 'New version started', withdrawn: 'Withdrawn from students', deleted: 'Deleted', reported: 'Hidden after student reports' };
const RIGHTS: Record<string, string> = { owned: 'Owned by CCC', licensed: 'Licensed', reference_only: 'Reference only (never shown to students)' };
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function QuestionPreview({ item, library }: { item: Item; library: Map<string, Mistake> }) {
  const q = item.data;
  return (
    <div className="stack">
      {q.dataSet && <pre className="databox">{q.dataSet}</pre>}
      <p className="qstem">{q.stem || <span className="sub">No question text yet.</span>}</p>
      <ol className="qopts">{q.options.map((o: any, i: number) => {
        const right = q.answer === KEYS[i];
        const m = o.mistakeCode ? library.get(o.mistakeCode) : null;
        return (
          <li key={i} className={right ? 'right' : ''}>
            <b>{KEYS[i]}</b>
            <div><span>{o.text || <span className="sub">Empty</span>}</span>
              {right ? <div className="sub"><span className="badge on">Correct answer</span></div>
                : <div className="sub">{o.careless ? 'Careless slip' : o.mistakeCode ? <><b>{o.mistakeCode}</b> {m ? m.title : '(not in the approved library)'}</> : 'No mistake chosen yet'}{(o.why || (m && !o.careless)) ? <> · {o.why || m!.description}</> : null}</div>}
            </div>
          </li>);
      })}</ol>
      {q.solution && <p><b>Worked solution: </b>{q.solution}</p>}
      {q.hint && <p><b>Hint: </b>{q.hint}</p>}
      {q.shortcut && <p><b>Shortcut: </b>{q.shortcut}</p>}
      <p className="sub">{LEVELS[q.level]} · {q.pool === 'assessment' ? 'Assessment pool (not used in practice)' : 'Practice pool'}{q.targetSeconds ? ` · ${q.targetSeconds} s` : ''}{q.examTag ? ` · ${q.examTag}` : ''}{q.campusRelevance ? ` · campus relevance ${q.campusRelevance}` : ''}</p>
    </div>
  );
}

const MistakePreview = ({ item }: { item: Item }) => (
  <div className="stack">
    <p className="qstem">{item.data.code || 'No code'} · {item.data.title || 'Untitled'}</p>
    <p><b>What goes wrong: </b>{item.data.description || '—'}</p>
    <p><b>Example: </b>{item.data.example || '—'}</p>
    <p style={{ whiteSpace: 'pre-wrap' }}><b>Remedial lesson: </b>{item.data.remedialLesson || '—'}</p>
  </div>
);

export function ItemPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const topics = useTopics();
  const { data, error, loading, reload } = useLoad(async () => (await studio.get(`/items/${id}`)) as ItemView, [id]);
  const lib = useLoad(async () => new Map(((await studio.get('/library')).mistakes as Mistake[]).map((m) => [m.code, m])), []);
  const [ask, setAsk] = useState<{ action: 'approve' | 'send-back' | 'reject' | 'withdraw' } | null>(null);
  const [del, setDel] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);

  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const { item, actions, problems, history } = data;
  const can = (a: string) => actions.includes(a);

  async function run(action: string, body: unknown = {}, done = 'Done') {
    setBusy(true); setErr(null);
    try { await studio.post(`/items/${id}/${action}`, body); setAsk(null); setNote(''); toast(done); reload(); }
    catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }
  const ASK = {
    approve: { title: 'Approve', text: 'Students will see this as soon as you approve it.', label: 'Approve', required: false, done: 'Approved and published' },
    'send-back': { title: 'Send back', text: 'Say what needs to change. The writer sees your note.', label: 'Send back', required: true, done: 'Sent back' },
    reject: { title: 'Reject', text: 'A rejected item cannot be changed or sent again. Say why.', label: 'Reject', required: true, done: 'Rejected' },
    withdraw: { title: 'Withdraw from students', text: 'Students stop seeing this at once. It goes back to the writer with your note.', label: 'Withdraw', required: true, done: 'Withdrawn' },
  } as const;

  return (
    <div className="stack">
      <PageHead title={TYPE_LABEL[item.type]} crumbs={<><Link to="/app/items">Content</Link> / {topics.label(item.topicSlug)}</>}>
        {can('edit') && <Link className="btn outline" to={`/app/items/${id}/edit`}>Edit</Link>}
        {can('submit') && <button className="btn" disabled={busy} onClick={() => void run('submit', {}, 'Sent for review')}>Send for review</button>}
        {can('approve') && <button className="btn" disabled={busy} onClick={() => { setErr(null); setAsk({ action: 'approve' }); }}>Approve</button>}
        {can('send_back') && <button className="btn outline" onClick={() => { setErr(null); setAsk({ action: 'send-back' }); }}>Send back</button>}
        {can('reject') && <button className="btn outline" onClick={() => { setErr(null); setAsk({ action: 'reject' }); }}>Reject</button>}
        {can('revise') && <button className="btn outline" disabled={busy} onClick={() => void run('revise', {}, 'New version started')}>New version</button>}
      </PageHead>
      <p><StatusBadge status={item.status} version={item.version} publishedVersion={item.publishedVersion} /> <span className="sub">· Version {item.version} · Written by {item.mine ? 'you' : item.createdByName ?? 'someone'}{item.reviewedByName ? ` · Reviewed by ${item.reviewedByName}` : ''}</span></p>

      {err && !ask && <Notice tone="err" title="That did not work">{err.errors.length > 1 ? <ul style={{ margin: 0, paddingLeft: 18 }}>{err.errors.map((e, i) => <li key={i}>{e.message}</li>)}</ul> : err.message}</Notice>}
      {item.reviewNote && (item.status === 'sent_back' || item.status === 'rejected') && <Notice tone="warn" title="Note from the reviewer">{item.reviewNote}</Notice>}
      {item.status === 'in_review' && !can('approve') && data.approveRefusal && <Notice tone="info">{data.approveRefusal}</Notice>}
      {item.flags.length > 0 && item.status !== 'approved' && <Notice tone="warn" title="Check these"><ul style={{ margin: 0, paddingLeft: 18 }}>{item.flags.map((f, i) => <li key={i}>{f.message}</li>)}</ul></Notice>}
      {problems.length > 0 && item.status !== 'approved' && item.status !== 'rejected' && <Notice tone="err" title={item.status === 'in_review' ? 'It cannot be approved until these are fixed' : 'Still needed before it can be sent for review'}><ul style={{ margin: 0, paddingLeft: 18 }}>{problems.map((p, i) => <li key={i}>{p.message}</li>)}</ul></Notice>}

      <section className="card">{item.type === 'question' ? <QuestionPreview item={item} library={lib.data ?? new Map()} /> : item.type === 'misconception' ? <MistakePreview item={item} /> : <LessonPreview type={item.type} data={item.data} />}</section>
      <p className="sub">Rights: {RIGHTS[item.rights] ?? item.rights}{item.sourceTitle ? ` · Source: ${item.sourceTitle}` : ''}{item.sourcePage ? `, ${item.sourcePage}` : ''}</p>

      <section>
        <h2 className="seth">History</h2>
        <ul className="histlist">{history.map((h, i) => <li key={i}><b>{ACTION_WORD[h.action] ?? h.action}</b> <span className="sub">v{h.version} · {h.you ? 'You' : h.byName ?? 'Someone'} · {when(h.at)}</span>{h.note && <div className="sub">“{h.note}”</div>}</li>)}</ul>
      </section>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        {can('withdraw') && <button className="link-btn danger" onClick={() => { setErr(null); setAsk({ action: 'withdraw' }); }}>Withdraw from students</button>}
        {can('delete') && <button className="link-btn danger" onClick={() => setDel(true)}>Delete this draft</button>}
      </div>

      {ask && (
        <Modal title={ASK[ask.action].title} onClose={() => { setAsk(null); setNote(''); }}>
          <p>{ASK[ask.action].text}</p>
          <textarea className="input" rows={3} aria-label="Note" placeholder={ASK[ask.action].required ? 'Your note (required)' : 'Note (optional)'} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} style={{ height: 'auto', padding: 12, marginTop: 10 }} />
          {err && <Notice tone="err">{err.message}</Notice>}
          <div className="foot"><button className="btn outline" onClick={() => { setAsk(null); setNote(''); }}>Cancel</button>
            <button className="btn" disabled={busy || (ASK[ask.action].required && note.trim().length < 3)} onClick={() => void run(ask.action, note.trim() ? { note: note.trim() } : {}, ASK[ask.action].done)}>{busy ? 'Working…' : ASK[ask.action].label}</button></div>
        </Modal>
      )}
      {del && <Confirm title="Delete this draft" danger label="Delete" text="This removes the draft. The change history keeps a record." onClose={() => setDel(false)}
        onConfirm={async () => { await studio.del(`/items/${id}`); toast('Draft deleted'); nav('/app/items'); }} />}
    </div>
  );
}
