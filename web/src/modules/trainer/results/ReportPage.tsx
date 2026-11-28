// One test for one group (AS-07): ranks, a topic heat map, each question, and the Excel file. Leaving the test screen
// and full screen is shown beside each student's result (AS-08).
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { authedBlob, type ApiError } from '../../../lib/api';
import { Notice, useLoad } from '../../../components/ui';
import { Loading, PageHead, Problem } from '../../../shell/kit';
import { ContextBox } from '../tests/ContextBox';
import { LEVELS, dateTime, negativeLabel, tests, typeLabel } from '../tests/shared';
import { BANDS, FLAGS, away, band, fileName, type Question, type Report, type Student } from './shared';

const VIEWS = [['students', 'Students'], ['topics', 'Topics'], ['questions', 'Questions']] as const;

export function ReportPage() {
  const { batchId = '', testId = '' } = useParams();
  const path = `/batch-results/${batchId}/tests/${testId}`;
  const { data: r, error, loading, reload } = useLoad(async () => (await tests.get(path)) as Report, [path]);
  const [view, setView] = useState<(typeof VIEWS)[number][0]>('students');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  if (loading) return <Loading />;
  if (error || !r) return <Problem error={error} onRetry={reload} />;

  async function save() {
    setSaving(true); setFailed(null);
    try {
      const url = URL.createObjectURL(await authedBlob(`/api/assessment${path}/export`));
      const a = document.createElement('a');
      a.href = url; a.download = fileName(r!.test.title, r!.batch.name);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { setFailed((e as ApiError).message); } finally { setSaving(false); }
  }
  const s = r.summary;
  const figure = (v: number | null) => (v === null ? '—' : `${v}%`);

  return (
    <div className="stack">
      <PageHead title={r.test.title} crumbs={<><Link to="/app/results">Batch results</Link> / <Link to={`/app/results/${batchId}`}>{r.batch.name}</Link></>}>
        <button className="btn outline" onClick={reload}>Refresh</button>
        <button className="btn" onClick={save} disabled={saving}>{saving ? 'Preparing…' : 'Download Excel'}</button>
      </PageHead>
      <p className="subnote">{typeLabel(r.test.type)} · {negativeLabel(r.test.negative)} · as of {dateTime(r.generatedAt)}. Where a student has taken it more than once, the latest finished attempt is counted.</p>
      {failed && <Notice tone="err" title="The file could not be made">{failed}</Notice>}

      <div className="stat-grid">
        <div className="stat"><b>{s.finished} of {s.students}</b><span>Finished{s.running ? ` · ${s.running} writing now` : ''}{s.notTaken ? ` · ${s.notTaken} not taken` : ''}</span></div>
        <div className="stat"><b>{figure(s.average)}</b><span>Average score</span></div>
        <div className="stat"><b>{figure(s.median)}</b><span>Middle score (median)</span></div>
        <div className="stat"><b>{s.highest === null ? '—' : `${s.lowest}–${s.highest}%`}</b><span>Lowest to highest</span></div>
      </div>

      <div className="chips" role="group" aria-label="What to look at">{VIEWS.map(([v, label]) => <button key={v} type="button" className="chip" aria-pressed={view === v} onClick={() => setView(v)}>{label}</button>)}</div>

      {s.students === 0 ? <Notice tone="info">No student is in this group yet.</Notice>
        : view === 'students' ? <Students rows={r.students} />
        : s.finished === 0 ? <Notice tone="info" title="Nothing to analyse yet">This appears once a student has finished the test.</Notice>
        : view === 'topics' ? <Topics report={r} /> : <Questions rows={r.questions} />}
    </div>
  );
}

function Students({ rows }: { rows: Student[] }) {
  return (
    <>
      <div className="tablewrap"><table className="tbl ranks">
        <thead><tr><th>Rank</th><th>Student</th><th>Marks</th><th>Score</th><th>Right · wrong · blank</th><th>Minutes</th><th>Left screen</th><th>Left full screen</th></tr></thead>
        <tbody>{rows.map((s) => (
          <tr key={s.userId}>
            <td><b>{s.rank ?? '—'}</b></td>
            <td><b>{s.name}</b><div className="sub">{s.rollNumber}{s.attempts > 1 && ` · ${s.attempts} attempts`}</div></td>
            {s.status !== 'finished' ? <td colSpan={6}><span className={`badge ${s.status === 'running' ? 'role' : ''}`}>{s.status === 'running' ? 'Writing now' : 'Not taken'}</span></td> : (
              <>
                <td>{s.marks} of {s.outOf}</td><td><b>{s.percent}%</b></td><td>{s.correct} · {s.wrong} · {s.unanswered}</td>
                <td>{s.minutes}{s.timedOut && <div className="sub">Time ran out</div>}</td>
                <td>{s.leaves ? <span className="badge off">{s.leaves} time{s.leaves === 1 ? '' : 's'}{s.awaySeconds ? ` · ${away(s.awaySeconds)}` : ''}</span> : <span className="sub">No</span>}</td>
                <td>{s.fullscreenExits ? <span className="badge off">{s.fullscreenExits} time{s.fullscreenExits === 1 ? '' : 's'}</span> : <span className="sub">No</span>}</td>
              </>)}
          </tr>))}</tbody>
      </table></div>
      <p className="subnote">Leaving the screen is recorded to inform you and changes no marks. A call or a notification can cause it, so ask the student before drawing a conclusion. Full screen is not available on every phone.</p>
    </>
  );
}

function Topics({ report }: { report: Report }) {
  const done = report.students.filter((s) => s.status === 'finished');
  return (
    <div className="stack">
      <div className="chips-wrap" aria-label="Colours">{BANDS.map((b) => <span key={b.cls} className={`heatkey ${b.cls}`}>{b.label}</span>)}</div>
      <h2 className="seth">The group, weakest topic first</h2>
      <div className="tablewrap"><table className="tbl" style={{ minWidth: 480 }}>
        <thead><tr><th>Topic</th><th>Answers right</th><th>Score</th></tr></thead>
        <tbody>{report.topics.map((t) => <tr key={t.slug}><td>{t.name}</td><td>{t.correct} of {t.total}</td><td className={`heat ${band(t.percent)}`}>{t.percent}%</td></tr>)}</tbody>
      </table></div>
      <h2 className="seth">Student by topic</h2>
      <p className="subnote">Each cell is right answers out of questions asked. A topic has only a few questions in one paper, so read a single cell with care.</p>
      <div className="tablewrap" tabIndex={0} role="region" aria-label="Student by topic"><table className="tbl heatgrid">
        <thead><tr><th>Student</th>{report.topics.map((t) => <th key={t.slug}>{t.name}</th>)}</tr></thead>
        <tbody>{done.map((s) => (
          <tr key={s.userId}><th scope="row">{s.name}<div className="sub">{s.rollNumber}</div></th>
            {report.topics.map((t) => { const c = s.topics[t.slug]; return c ? <td key={t.slug} className={`heat ${band((c[0] / c[1]) * 100)}`}>{c[0]}/{c[1]}</td> : <td key={t.slug} className="heat sub">—</td>; })}
          </tr>))}</tbody>
      </table></div>
    </div>
  );
}

function Questions({ rows }: { rows: Question[] }) {
  const [only, setOnly] = useState(false);
  const flagged = rows.filter((q) => q.flags.length);
  const shown = only ? flagged : rows;
  return (
    <div className="stack">
      <p className="subnote">Least often right first. Students’ papers differ, so a question may have been asked to only some of them; a question is marked for a look only once 5 students have been asked it. These are test questions: keep them to yourself.</p>
      <div className="chips-wrap" role="group" aria-label="Which questions">
        <button type="button" className="chip" aria-pressed={!only} onClick={() => setOnly(false)}>All ({rows.length})</button>
        <button type="button" className="chip" aria-pressed={only} onClick={() => setOnly(true)}>To look at ({flagged.length})</button>
      </div>
      {shown.length === 0 && <Notice tone="ok">No question is marked for a look.</Notice>}
      {shown.map((q) => (
        <details key={q.id} className="card qrow">
          <summary>
            <span className="qrow-stem">{q.stem}</span>
            <span className="sub">{q.topic} · {LEVELS[q.level]} · {q.correct} of {q.asked} right ({q.percent}%){q.asked > q.answered ? ` · ${q.asked - q.answered} left blank` : ''}{q.medianSeconds === null ? '' : ` · typically ${Math.round(q.medianSeconds)} s`}</span>
            {q.flags.map((f) => <span key={f} className="badge off">{FLAGS[f]}</span>)}
          </summary>
          <ContextBox context={q.context} />
          <ol className="qopts">{q.options.map((o) => (
            <li key={o.key} className={o.key === q.correctKey ? 'right' : ''}><b>{o.key}</b>
              <div>{o.text}<div className="sub">Chosen by {o.count} of {q.asked}{o.key === q.correctKey && <> · <b>Correct answer</b></>}</div></div></li>))}</ol>
        </details>))}
    </div>
  );
}
