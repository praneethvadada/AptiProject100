'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api, ApiFailure } from '@/lib/api';
import { Banner, Button, Field } from './ui';

export function EnquiryForm() {
  const [f, setF] = useState({ name: '', organisation: '', mobile: '', learners: '', message: '', website: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErrors({}); setFailure(null);
    try {
      await api('/v1/enquiries', { body: { name: f.name, organisation: f.organisation, mobile: f.mobile, learners: f.learners ? Number(f.learners) : undefined, message: f.message || undefined, website: f.website || undefined } });
      setSent(true);
    } catch (err) {
      if (err instanceof ApiFailure && err.body.details?.fields) setErrors(err.body.details.fields as Record<string, string>);
      else setFailure(err instanceof ApiFailure ? err.message : 'Something went wrong. Please try again.');
    } finally { setBusy(false); }
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4" tabIndex={-1} ref={(el) => el?.focus()}>
        <Banner kind="ok" title="Thank you. We have your details.">A CCC team member will call you within 2 working days to understand your batches and dates.</Banner>
        <Link href="/" className="font-semibold text-violet">Back to home</Link>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {failure && <Banner kind="err" title="We could not send that">{failure}</Banner>}
      <Field id="name" label="Your name" autoComplete="name" value={f.name} onChange={set('name')} error={errors.name} required />
      <Field id="organisation" label="Organisation" hint="Write the full name" autoComplete="organization" value={f.organisation} onChange={set('organisation')} error={errors.organisation} required />
      <Field id="mobile" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" value={f.mobile} onChange={set('mobile')} error={errors.mobile} required />
      <Field id="learners" label="Learners (approximate)" type="number" inputMode="numeric" min={1} value={f.learners} onChange={set('learners')} error={errors.learners} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="message" className="text-sm font-semibold">Message (optional)</label>
        <textarea id="message" rows={3} value={f.message} onChange={set('message')} className="w-full rounded-[10px] border-[1.5px] border-control bg-white p-3 text-base" />
      </div>
      {/* Hidden from people; bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px]"><label htmlFor="website">Website</label><input id="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></div>
      <Button type="submit" loading={busy} className="w-fit">Send</Button>
    </form>
  );
}
