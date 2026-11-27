'use client';
import { useState } from 'react';
import { REPORT_REASONS, type ReportReason } from '@nebriqo/shared';
import { api, ApiFailure } from '@/lib/api';
import { Banner, Button } from './ui';
import { Icon } from './Icon';
import { Modal } from './Modal';

/** "Report a problem" with the question on screen (RA-04; wireframe L7-S4). */
export function ReportProblem({ sessionId, questionId }: { sessionId: string; questionId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!reason) return;
    setBusy(true); setError(null);
    try {
      await api(`/v1/practice/sessions/${sessionId}/questions/${questionId}/report`, { body: { reason, note: note.trim() || null } });
      setSent(true); setOpen(false);
    } catch (e) { setError(e instanceof ApiFailure ? e.message : 'Your report was not sent. Please try again.'); }
    finally { setBusy(false); }
  }

  if (sent) return <Banner kind="ok" title="Thank you. We check every report.">You can carry on.</Banner>;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] font-semibold text-violet"><Icon name="flag" size={16} />Report a problem</button>
      {open && (
        <Modal sheet labelledBy="report-title" onClose={() => setOpen(false)}>
          <div className="flex max-h-[90dvh] flex-col gap-3 overflow-y-auto rounded-t-[20px] bg-white p-5 md:rounded-[20px]">
            <div>
              <h2 id="report-title" className="m-0 text-xl font-bold">Report a problem</h2>
              <p className="m-0 mt-1 text-[15px] text-slate">We check every report. Three reports send the question back for review.</p>
            </div>
            <fieldset className="m-0 flex flex-col border-0 p-0">
              <legend className="sr-only">What is wrong?</legend>
              {REPORT_REASONS.map((r) => (
                <label key={r.value} className="flex min-h-12 cursor-pointer items-center gap-3 text-[16px]">
                  <input type="radio" name="report-reason" className="h-5 w-5 accent-violet" checked={reason === r.value} onChange={() => setReason(r.value)} />{r.label}
                </label>
              ))}
            </fieldset>
            <label className="flex flex-col gap-1 text-[14px] text-slate">Tell us more (optional)
              <textarea value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)} className="w-full rounded-[10px] border-[1.5px] border-control p-2.5 text-[16px] text-ink" />
            </label>
            {error && <Banner kind="err" title="Not sent">{error}</Banner>}
            <Button full loading={busy} disabled={!reason} onClick={() => void send()}>Send report</Button>
            <Button full variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
