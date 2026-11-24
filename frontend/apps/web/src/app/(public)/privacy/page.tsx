import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacy' };
const SECTIONS: [string, string[]][] = [
  ['What we keep', ['Your mobile number or email, your name, date of birth and the goal you choose.', 'Your learning: lessons read, answers, test results and progress.', 'Learners under 18: nothing about learning is kept until a parent or guardian agrees.']],
  ['Why we keep it', ['To build your plan, show your progress and keep your account safe.', 'If you joined with a code, your institution or programme sees the learning you do while your place is active. They stop seeing new learning when your place ends.']],
  ['Who can see it', ['You, and the people your institution or programme has given that access: your trainers and their admins.', 'A guardian sees a weekly summary for learners under 18.', 'We never sell your data or show advertising.']],
  ['How long we keep it', ['While your account is open. If you ask us to delete your account, there is a 7-day period to change your mind; then your data is erased within 30 days.', 'Records the law requires, such as invoices and consent records, are kept with the least personal detail.']],
  ['Your choices', ['See and correct your details, download a copy of your data, or ask for your account to be deleted.', 'Write to support@nebriqo.com for any of these.']],
];

export default function Privacy() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="m-0 mb-2 font-display text-3xl font-bold">Privacy, in plain words</h1>
      <p className="m-0 mb-8 text-slate">NEBRIQO follows the Digital Personal Data Protection Act, 2023 and the DPDP Rules, 2025.</p>
      {SECTIONS.map(([h, ps]) => (
        <section key={h} className="mb-6">
          <h2 className="m-0 mb-2 text-xl font-semibold">{h}</h2>
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-[15px]">{ps.map((p) => <li key={p}>{p}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}
