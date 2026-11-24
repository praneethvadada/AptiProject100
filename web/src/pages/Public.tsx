import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, post } from '../lib/api';
import { Chips, Constellation, Field, Icon, Notice, TextInput } from '../components/ui';
import { PublicLayout } from '../components/layouts';
import { useSession } from '../lib/session';

/* ================= W1 / W1M  Home ================= */
const SEGMENTS = [
  { value: 'school', label: 'School', as: 'school learner' },
  { value: 'college', label: 'College', as: 'college learner' },
  { value: 'graduate', label: 'Graduate or job seeker', as: 'graduate or job seeker' },
  { value: 'competitive', label: 'Competitive exams', as: 'exam aspirant' },
] as const;
const PATH = ['Choose goal', 'Baseline', 'Roadmap', 'Learn and practise', 'Mock tests', 'Ready'];

export function Home() {
  const [seg, setSeg] = useState<(typeof SEGMENTS)[number]['value']>('college');
  const nav = useNavigate();
  const { user } = useSession();
  const asText = SEGMENTS.find((s) => s.value === seg)!.as;
  return (
    <PublicLayout>
      <section className="hero dark">
        <div className="pub-wrap">
          <div className="grid">
            <div>
              <h1>Where Intelligence Takes Shape.</h1>
              <p className="lead">Aptitude, learnt in the right order. Start with a free baseline test, get a roadmap built around what you already know, and practise until you are test-ready.</p>
            </div>
            <Constellation />
          </div>
          <p className="iam" id="iam">I am</p>
          <Chips dark options={SEGMENTS.map((s) => ({ value: s.value, label: s.label }))} value={seg} onChange={setSeg} />
          <div className="path" id="how">
            <h2>Your path on NEBRIQO, as a {asText}</h2>
            <ol className="steps" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {PATH.map((p, i) => (
                <li key={p} className={`step${i === 0 ? ' here' : ''}`}>
                  <div className="dot">{i === 0 ? 1 : ''}</div>
                  <span>{p}</span>
                  {i === 0 && <span className="here-tag">You are here</span>}
                </li>
              ))}
            </ol>
            <div className="cta">
              <button className="btn" onClick={() => nav(user ? '/app' : '/signup')}><Icon name="arrow" size={20} /> {user ? 'Go to your home' : 'Sign up with your college'}</button>
              <p>Your college adds you first. Pick your college and branch, enter your roll number and you are in.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="pub-wrap">
          <h2>Three ways to join</h2>
          <div className="cards3">
            <div className="card"><Icon name="flag" size={32} /><h3>With your college</h3><p>Your college has added your roll number. Choose your college and branch, sign up, and start learning straight away.</p><Link className="btn" to="/signup">Sign up</Link></div>
            <div className="card"><Icon name="users" size={32} /><h3>For my institution</h3><p>Colleges, branches, student lists, trainers and reports for every learner you bring on board.</p><Link className="btn outline" to="/institutions">Talk to us</Link></div>
            <div className="card"><Icon name="user" size={32} /><h3>On my own <span className="badge">Preview</span></h3><p>Individual sign-up with a mobile code is planned for a later phase.</p><Link className="btn outline" to="/demo">See the preview</Link></div>
          </div>
        </div>
      </section>

      <section className="section band">
        <div className="pub-wrap">
          <div className="cards3">
            <div className="item"><h3>Topics in the right order</h3><p>78 topics, each opening only when the topics it needs are in place.</p></div>
            <div className="item"><h3>Every mistake teaches</h3><p>Each wrong answer names the mistake behind it and shows the method.</p></div>
            <div className="item"><h3>Trainers see the class live</h3><p>Phones vote, the projector shows the result within 2 seconds.</p></div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

/* ================= W2  Made for everyone ================= */
export function Everyone() {
  const items = [
    { icon: 'user', title: 'Learners', text: 'Know what to learn next, practise at the right pace and see your progress every day.', cta: 'Sign up', to: '/signup' },
    { icon: 'shield', title: 'Parents and guardians', text: 'A short weekly summary of your child’s learning, and full control of their data.', cta: 'See a sample weekly summary', to: '/signin' },
    { icon: 'users', title: 'Trainers', text: 'Run live classes from phones, see who is stuck and on what, and teach from ready guides.', cta: 'How classes work', to: '/institutions' },
    { icon: 'flag', title: 'Institutions and programmes', text: 'Seats, batches, reports and readiness for every learner you bring on board.', cta: 'Talk to us', to: '/institutions' },
    { icon: 'square', title: 'Content team', text: 'Turn books into reviewed lessons and questions, with every wrong option tied to its mistake.', cta: 'Learn more', to: '/institutions' },
  ] as const;
  return (
    <PublicLayout>
      <div className="pub-wrap">
        <h1 className="page-title">Made for everyone who helps a learner grow</h1>
        <div className="cards3" style={{ paddingBottom: 64 }}>
          {items.map((i) => (
            <div className="card" key={i.title}>
              <Icon name={i.icon} size={32} /><h3>{i.title}</h3><p>{i.text}</p>
              <Link className="btn outline" to={i.to}>{i.cta}</Link>
            </div>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

/* ================= W3  Plans ================= */
const Tick = () => <Icon name="check" size={18} />;
export function Plans() {
  const list = (items: string[]) => <ul>{items.map((t) => <li key={t}><Tick /> {t}</li>)}</ul>;
  return (
    <PublicLayout>
      <div className="pub-wrap">
        <h1 className="page-title" style={{ paddingBottom: 8 }}>Plans</h1>
        <Notice tone="warn" icon="info" title="Preview">Individual plans are planned for a later phase. In phase 1, students get access through their institution.</Notice>
        <p className="muted" style={{ fontSize: '1.2rem', margin: '12px 0 28px' }}>Every plan starts with the same free baseline test. Your progress carries over whenever your plan changes.</p>
        <div className="plans">
          <div className="plan">
            <h3>Free</h3><div className="price">₹0</div><p className="sub">Always free</p>
            {list(['Baseline test and your roadmap', 'Daily warm-up', 'Two new topics a week', 'Practice levels 1 and 2', 'One sample mock test'])}
            <Link className="btn outline block" to="/signup">Sign up</Link>
          </div>
          <div className="plan pro">
            <span className="badge">Most complete</span><h3>Pro</h3>
            <div className="price-note">Price announced at launch</div><p className="sub">Monthly or yearly, GST included</p>
            {list(['The full roadmap at your pace', 'All practice levels and speed drills', 'Every mock and company pattern', 'Mistake book with reviews', 'Weekly summary for a guardian'])}
            <Link className="btn block" to="/demo">Choose Pro (preview)</Link>
          </div>
          <div className="plan">
            <h3>Exam pack</h3><div className="price-note">Price announced at launch</div><p className="sub">One payment for a set number of months</p>
            {list(['Pro, focused on one exam', 'Mocks in that exam’s pattern', 'A plan sized to your exam date'])}
            <Link className="btn outline block" to="/demo">Choose an exam pack (preview)</Link>
          </div>
          <div className="plan">
            <h3>Institutions and programmes</h3><div className="price-note">Priced per learner, per year</div><p className="sub">By order or programme agreement</p>
            {list(['Seats and batches with join codes', 'Trainers and live classes', 'Reports and readiness', 'Your logo beside NEBRIQO'])}
            <Link className="btn outline block" to="/institutions">Talk to us</Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

/* ================= W4  Institutions (+ W4-S1 enquiry sent) ================= */
export function Institutions() {
  const [f, setF] = useState({ name: '', organisation: '', mobile: '', learners: '', message: '' });
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await post('/enquiries', f); setSent(true); } catch (x) { setErr(x as ApiError); } finally { setBusy(false); }
  }
  const steps = [
    ['Order seats', 'Seats for a term or a year, by purchase order.'],
    ['Bring learners in', 'Upload an Excel list or share a join code per batch.'],
    ['Baseline in week 1', 'Every learner gets a roadmap from what they already know.'],
    ['Follow progress', 'Trainers and admins see readiness by batch.'],
  ];
  return (
    <PublicLayout>
      <div className="pub-wrap">
        <div className="inst">
          <div>
            <h1 className="page-title">For schools, colleges, centres and programmes</h1>
            <div className="how">
              {steps.map(([t, d], i) => <div key={t}><div className="num">{i + 1}</div><h3>{t}</h3><p>{d}</p></div>)}
            </div>
            <div className="card"><h3 style={{ fontFamily: 'var(--font-body)', fontSize: '1.3rem', marginBottom: 8 }}>What your admins see</h3>
              <p className="muted">Seats used, batches and join codes, readiness by batch, invoices. A CCC super admin sets exactly what each of your admins can see and do, so each person gets only what their job needs.</p></div>
          </div>
          <div className="form-card">
            {sent ? (
              <div role="status">
                <h2>Thank you, we have your message</h2>
                <Notice tone="ok" title="Enquiry sent">We will call you on {f.mobile} within one working day.</Notice>
                <button className="btn outline" onClick={() => { setSent(false); setF({ name: '', organisation: '', mobile: '', learners: '', message: '' }); }}>Send another</button>
              </div>
            ) : (
              <form onSubmit={submit} noValidate>
                <h2>Talk to us</h2>
                <Field label="Your name" error={err?.field('name')}><TextInput required value={f.name} onChange={set('name')} autoComplete="name" invalid={!!err?.field('name')} /></Field>
                <Field label="Organisation" hint="Write the full name" error={err?.field('organisation')}><TextInput required value={f.organisation} onChange={set('organisation')} autoComplete="organization" invalid={!!err?.field('organisation')} /></Field>
                <Field label="Mobile number" error={err?.field('mobile')}><TextInput required type="tel" inputMode="tel" value={f.mobile} onChange={set('mobile')} autoComplete="tel" invalid={!!err?.field('mobile')} /></Field>
                <Field label="Learners"><TextInput value={f.learners} onChange={set('learners')} inputMode="numeric" /></Field>
                <Field label="Message (optional)"><textarea className="input" value={f.message} onChange={set('message')} /></Field>
                {err && !err.errors.length && <Notice tone="err">{err.message}</Notice>}
                <button className="btn block" disabled={busy || !f.name || !f.organisation || !f.mobile}>{busy ? 'Sending…' : 'Send'}</button>
              </form>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
