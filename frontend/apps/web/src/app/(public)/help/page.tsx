import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Help' };
const QA: { id: string; q: string; a: string[] }[] = [
  { id: 'code', q: 'My sign-in code did not arrive', a: ['Check the number shown on the screen. If it is wrong, choose Change number.', 'SMS can take up to a minute on a weak network. You can ask for a new code after 30 seconds.', 'You can also have the code sent on WhatsApp, or sign in with an email code.'] },
  { id: 'paused', q: 'Sign-in by code is paused', a: ['After three wrong codes in a row we pause code sign-in for 30 minutes to keep your account safe.', 'You can still sign in with an email code, or try your mobile again after the time shown.'] },
  { id: 'join-code', q: 'My join code does not work', a: ['Codes look like NEB-VJA-27B. Capital letters and dashes do not matter when you type it.', 'If the screen says the code has ended or the batch is full, ask your institution for the current code. You can start on the free plan now and add the code later; your progress carries over.'] },
  { id: 'under-18', q: 'I am under 18', a: ['A parent or guardian needs to agree before NEBRIQO keeps any of your learning. This is what the law in India asks.', 'Until they agree, we keep only the mobile number you signed in with, your name and your date of birth.', 'Your guardian can withdraw their agreement at any time; your learning is then erased within 30 days.'] },
  { id: 'free-plan', q: 'What does the free plan include?', a: ['Lessons for two new topics a week, the baseline test and your roadmap. Topics you have started stay open.', 'Looking at a lesson does not use up a topic; a topic counts once you move past its first part.', 'A place from your school, college or programme opens every topic.'] },
  { id: 'place-ends', q: 'What happens when my place from my institution ends?', a: ['Everything you learnt stays with you: topic levels, answers, results and progress.', 'Your institution may give a few extra days after the end date. After that you move to the free plan and your institution no longer sees your new learning.'] },
  { id: 'offline', q: 'Can I read lessons without internet?', a: ['Open a lesson and choose Save for offline. It stays on your phone and opens even without a connection.', 'Your place in the lesson is saved on the phone and sent when you are back online.'] },
];

export default function Help() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="m-0 mb-6 font-display text-3xl font-bold">Help</h1>
      <div className="flex flex-col gap-3">
        {QA.map((x) => (
          <details key={x.id} id={x.id} className="card scroll-mt-6 p-0 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 text-base font-semibold">{x.q}<span aria-hidden="true" className="text-violet">+</span></summary>
            <div className="flex flex-col gap-2 px-5 pb-5 text-[15px] text-slate">{x.a.map((p) => <p key={p} className="m-0">{p}</p>)}</div>
          </details>
        ))}
      </div>
      <section className="card mt-8 p-5" aria-labelledby="support">
        <h2 id="support" className="m-0 mb-2 text-lg font-semibold">Still stuck?</h2>
        <p className="m-0 text-[15px] text-slate">Write to <a className="font-semibold text-violet" href="mailto:support@nebriqo.com">support@nebriqo.com</a> with your mobile number and what you see on the screen. We reply within one working day.</p>
      </section>
    </div>
  );
}
