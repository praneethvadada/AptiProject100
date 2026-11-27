import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../../../lib/api';
import { Field, Notice, TextInput, useLoad } from '../../../components/ui';
import { Loading, PageHead, Problem, useToast } from '../../../shell/kit';
import { NEGATIVE, TYPES, tests, type Detail, type Options, type TestType } from './shared';

export function NewTest() {
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(async () => (await tests.get('/tests/options')) as Options, []);
  const [type, setType] = useState<TestType>('company_mock');
  const [topic, setTopic] = useState('');
  const [week, setWeek] = useState(4);
  const [company, setCompany] = useState('');
  const [version, setVersion] = useState<'classroom' | 'full'>('classroom');
  const [questions, setQuestions] = useState('');
  const [title, setTitle] = useState('');
  const [negative, setNegative] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);

  if (loading && !data) return <Loading />;
  if (error || !data) return <Problem error={error} onRetry={reload} />;
  const chosenCompany = company || data.companies[0]?.code || '';
  const pattern = data.companies.find((c) => c.code === chosenCompany);
  const sized = type === 'topic' || type === 'check';
  const ready = type !== 'topic' || !!topic;

  async function create(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const made = (await tests.post('/tests', {
        type, negative,
        ...(title.trim() ? { title: title.trim() } : {}),
        ...(type === 'topic' ? { topicSlug: topic } : {}),
        ...(type === 'check' ? { week } : {}),
        ...(type === 'company_mock' ? { company: chosenCompany, version } : {}),
        ...(sized && questions ? { questions: Number(questions) } : {}),
      })) as Detail;
      toast('Draft made'); nav(`/app/tests/${made.id}`);
    } catch (x) { setErr(x as ApiError); setBusy(false); }
  }

  return (
    <div className="stack">
      <PageHead title="New test" crumbs={<><Link to="/app/tests">Tests</Link> / New</>} />
      <form onSubmit={create} noValidate className="card stack">
        <div className="chips-wrap" role="group" aria-label="Kind of test">{TYPES.map((t) => <button key={t.value} type="button" className="chip" aria-pressed={type === t.value} onClick={() => { setType(t.value); setErr(null); }}>{t.label}</button>)}</div>
        <p className="subnote">{TYPES.find((t) => t.value === type)!.about}</p>

        {type === 'topic' && (
          <Field label="Topic" hint="The number in brackets is how many test questions the topic has now (easy / medium / hard)." error={err?.field('topicSlug')}>
            <select className="input" value={topic} onChange={(e) => setTopic(e.target.value)} style={{ maxWidth: 560 }}>
              <option value="">Choose a topic</option>
              {data.topics.map((t) => <option key={t.slug} value={t.slug}>{t.code ? `${t.code} · ` : ''}{t.name} ({t.questions[1]} / {t.questions[2]} / {t.questions[3]})</option>)}
            </select>
          </Field>)}
        {type === 'check' && (
          <Field label="Week" error={err?.field('week')}><select className="input" value={week} onChange={(e) => setWeek(Number(e.target.value))} style={{ maxWidth: 220 }}>{data.checkWeeks.map((w) => <option key={w} value={w}>Week {w}</option>)}</select></Field>)}
        {type === 'company_mock' && (
          <>
            <Field label="Company" hint={pattern ? `${pattern.sections.map((s) => `${s.name} ${s.questions}`).join(', ')} · ${pattern.secondsPerQuestion} seconds a question` : undefined} error={err?.field('company')}>
              <select className="input" value={chosenCompany} onChange={(e) => setCompany(e.target.value)} style={{ maxWidth: 320 }}>{data.companies.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></Field>
            <div className="chips-wrap" role="group" aria-label="Length">
              <button type="button" className="chip" aria-pressed={version === 'classroom'} onClick={() => setVersion('classroom')}>Classroom length</button>
              <button type="button" className="chip" aria-pressed={version === 'full'} onClick={() => setVersion('full')}>Full length ({data.defaults.fullMockFactor} times the questions)</button>
            </div>
          </>)}
        {sized && (
          <Field label="Number of questions" hint={`Leave empty for ${type === 'topic' ? data.defaults.topicQuestions : data.defaults.checkQuestions}. You can change it later.`} error={err?.field('questions')}>
            <TextInput type="number" min={1} max={200} value={questions} onChange={(e) => setQuestions(e.target.value)} style={{ maxWidth: 160 }} /></Field>)}
        <Field label="Name (optional)" hint="Students see this name. Leave empty for the usual one."><TextInput value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} style={{ maxWidth: 560 }} /></Field>
        <Field label="Wrong answers"><select className="input" value={negative} onChange={(e) => setNegative(Number(e.target.value))} style={{ maxWidth: 260 }}>{NEGATIVE.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}</select></Field>
        {err && !['topicSlug', 'week', 'company', 'questions'].some((f) => err.field(f)) && <Notice tone="err" title="Not made">{err.message}</Notice>}
        <div><button className="btn" disabled={busy || !ready}>{busy ? 'Making…' : 'Make the draft'}</button></div>
      </form>
    </div>
  );
}
