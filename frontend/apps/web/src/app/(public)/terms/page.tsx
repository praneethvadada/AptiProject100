import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Terms of use' };
const TERMS = [
  'NEBRIQO is provided by CCC for learning aptitude. One account is for one person; please keep your sign-in codes to yourself.',
  'Lessons, questions and tests are for your own learning. Please do not copy or share them.',
  'If you joined with a code, your place lasts for the period your institution or programme set. When it ends, you keep your learning and move to the free plan.',
  'The free plan is free and stays free. Anything paid is shown with its price, including GST, before you pay.',
  'We may pause an account that is misused, and will tell you why. You can ask support to review the decision.',
  'Questions about these terms: support@nebriqo.com.',
];

export default function Terms() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="m-0 mb-6 font-display text-3xl font-bold">Terms of use</h1>
      <ol className="m-0 flex list-decimal flex-col gap-3 pl-5 text-[15px]">{TERMS.map((t) => <li key={t}>{t}</li>)}</ol>
    </div>
  );
}
