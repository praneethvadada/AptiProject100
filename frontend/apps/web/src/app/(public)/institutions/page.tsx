import type { Metadata } from 'next';
import { EnquiryForm } from '@/components/EnquiryForm';

export const metadata: Metadata = { title: 'For institutions and programmes' };
const STEPS = [
  ['Order seats', 'Seats for a term or a year, by purchase order.'],
  ['Bring learners in', 'Upload an Excel list or share a join code per batch.'],
  ['Baseline in week 1', 'Every learner gets a roadmap from what they already know.'],
  ['Follow progress', 'Trainers and admins see readiness by batch.'],
];

export default function Institutions() {
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="flex flex-col gap-8">
        <h1 className="m-0 font-display text-3xl font-bold">For schools, colleges, centres and programmes</h1>
        <ol className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="card flex gap-3 p-4">
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-violet text-sm font-bold text-white">{i + 1}</span>
              <div><h2 className="m-0 text-base font-semibold">{t}</h2><p className="m-0 text-[15px] text-slate">{d}</p></div>
            </li>
          ))}
        </ol>
        <section className="card p-5" aria-labelledby="admins">
          <h2 id="admins" className="m-0 mb-2 text-lg font-semibold">What your admins see</h2>
          <p className="m-0 text-[15px] text-slate">Seats used, batches and join codes, readiness by batch, invoices. A CCC super admin sets exactly what each of your admins can see and do, so each person gets only what their job needs.</p>
        </section>
      </div>
      <section className="card h-fit p-5" aria-labelledby="talk">
        <h2 id="talk" className="m-0 mb-4 text-xl font-semibold">Talk to us</h2>
        <EnquiryForm />
      </section>
    </div>
  );
}
