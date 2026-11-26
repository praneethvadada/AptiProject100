import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, authedBlob } from '../../lib/api';
import { Field, Notice, TextInput, useLoad } from '../../components/ui';
import { Loading, PageHead, Problem } from '../../shell/kit';
import { TopicSelect, studio, useTopics, type Mistake } from './shared';

/** The approved mistakes that questions can name, by topic. */
export function LibraryPage() {
  const topics = useTopics();
  const [topic, setTopic] = useState('');
  const [find, setFind] = useState('');
  const { data, error, loading, reload } = useLoad(async () => (await studio.get('/library')).mistakes as Mistake[], []);
  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const rows = data.filter((m) => (!topic || m.topicSlug === topic) && `${m.code} ${m.title} ${m.description}`.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <div className="stack">
      <PageHead title="Mistake library"><Link className="btn" to={`/app/items/new?type=misconception${topic ? `&topic=${topic}` : ''}`}>New mistake</Link></PageHead>
      <p className="subnote">The mistakes behind wrong answers. Questions can name only approved ones. A new or changed mistake goes to review like any other content: see <Link to="/app/items?type=misconception">all mistakes with their status</Link>.</p>
      <div className="toolbar">
        <div style={{ maxWidth: 300, flex: 1 }}><TopicSelect value={topic} onChange={setTopic} tracks={topics.tracks} topics={topics.topics} all="All topics" /></div>
        <input className="input" aria-label="Search" placeholder="Search" value={find} onChange={(e) => setFind(e.target.value)} style={{ maxWidth: 240 }} />
      </div>
      {rows.length === 0 ? <Notice tone="info" title="No mistakes here yet">Write the first one for this topic.</Notice> : (
        <div className="tablewrap"><table className="tbl" style={{ minWidth: 720 }}><thead><tr><th>Code</th><th>Mistake</th><th>Topic</th></tr></thead>
          <tbody>{rows.map((m) => <tr key={m.code}><td><b>{m.code}</b></td><td>{m.title}<div className="sub">{m.description}</div></td><td className="sub">{topics.label(m.topicSlug)}</td></tr>)}</tbody></table></div>
      )}
    </div>
  );
}

type Report = { total: number; imported: number; needFix: number; skipped: { row: number; reason: string }[] };

/** Bring in a CCC question bank from Excel. Good rows wait for a reviewer; the rest are listed with the reason. */
export function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [rights, setRights] = useState('owned');
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [report, setReport] = useState<Report | null>(null);

  async function template() {
    setErr(null);
    try {
      const url = URL.createObjectURL(await authedBlob('/api/author-editing/import/template'));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'question-bank-template.xlsx' });
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (x) { setErr(x as ApiError); }
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!file) return;
    setBusy(true); setErr(null); setReport(null);
    const form = new FormData(); form.append('file', file); form.append('rights', rights); form.append('sourceTitle', source);
    try { setReport((await studio.post('/import', form)) as Report); } catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }
  return (
    <div className="stack">
      <PageHead title="Import questions"><button className="btn outline" onClick={() => void template()}>Download the template</button></PageHead>
      <p className="subnote">Use the template's columns: section, topic, difficulty, question, option_a to option_e, answer, misconception_a to misconception_e, solution, hint, shortcut, data_set_id and exam_tag. Put data tables on the DataSets sheet. For the topic write its code (for example Q9) or its name. For a wrong option write the mistake's code, or “careless”.</p>
      <form className="card" onSubmit={submit} noValidate>
        <Field label="Excel file (.xlsx, up to 10 MB)"><input className="input" type="file" accept=".xlsx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} style={{ padding: 10 }} /></Field>
        <div className="row2">
          <Field label="Rights"><select className="input" value={rights} onChange={(e) => setRights(e.target.value)}><option value="owned">Owned by CCC</option><option value="licensed">Licensed</option><option value="reference_only">Reference only (never shown to students)</option></select></Field>
          <Field label="Source name (optional)" hint="Defaults to the file name"><TextInput value={source} maxLength={200} onChange={(e) => setSource(e.target.value)} /></Field>
        </div>
        {err && <Notice tone="err" title="Nothing was imported">{err.message}</Notice>}
        <button className="btn" disabled={!file || busy}>{busy ? 'Importing…' : 'Import'}</button>
      </form>
      {report && (
        <>
          <Notice tone={report.imported ? 'ok' : 'warn'} title={`${report.imported} of ${report.total} questions sent to the review queue`}>
            {report.needFix > 0 && `${report.needFix} of them need a fix before they can be approved (for example a mistake that is not in the library). `}
            {report.skipped.length > 0 ? `${report.skipped.length} rows were not imported; they are listed below.` : 'No rows were skipped.'} <Link to="/app/items?status=in_review">See them</Link>
          </Notice>
          {report.skipped.length > 0 && <div className="tablewrap"><table className="tbl"><thead><tr><th>Row</th><th>Why it was not imported</th></tr></thead><tbody>{report.skipped.map((s) => <tr key={s.row}><td>{s.row}</td><td>{s.reason}</td></tr>)}</tbody></table></div>}
        </>
      )}
    </div>
  );
}
