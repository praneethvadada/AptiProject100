import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../lib/api';
import { Field, Notice, TextInput, useLoad } from '../../components/ui';
import { Modal, api } from '../../shell/kit';

const SEGMENTS = [['', 'No preset'], ['school', 'School'], ['college', 'College'], ['graduate', 'Graduate or job seeker'], ['competitive', 'Competitive exams']];

export function JoinCodeModal({ onClose, onDone, prefill }: { onClose: () => void; onDone: (m: string) => void; prefill?: { collegeId?: string; batchId?: string; label?: string; programme?: string } }) {
  const colleges = useLoad(() => api.get('/admin/colleges'), []);
  const [f, setF] = useState({ label: prefill?.label ?? '', code: '', programme: prefill?.programme ?? '', collegeId: prefill?.collegeId ?? '', branchId: '', validUntil: '', capacity: '', requiresRegistration: false, goalSegment: '', goalName: '' });
  const [branches, setBranches] = useState<any[]>([]);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  useEffect(() => {
    setBranches([]);
    if (f.collegeId) api.get(`/admin/colleges/${f.collegeId}/branches`).then((r) => setBranches(r.branches)).catch(() => {});
  }, [f.collegeId]);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const r = await api.post('/admin/join-codes', {
        label: f.label, code: f.code || undefined, programme: f.programme || undefined, collegeId: f.collegeId || undefined, branchId: f.branchId || undefined, batchId: prefill?.batchId,
        validUntil: f.validUntil || undefined, capacity: f.capacity ? Number(f.capacity) : undefined, requiresRegistration: f.requiresRegistration,
        goalSegment: f.goalSegment || undefined, goalName: f.goalSegment && f.goalName ? f.goalName : undefined,
      });
      onDone(`Join code ${r.joinCode.code} created`);
    } catch (x) { setErr(x as ApiError); setBusy(false); }
  }
  return (
    <Modal title="Create join code" wide onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Name learners will see" hint="For example: Campus Vijayawada, PO-2027 Section B" error={err?.field('label')}><TextInput value={f.label} onChange={set('label')} autoFocus invalid={!!err?.field('label')} /></Field>
        <div className="row2">
          <Field label="Code (optional)" hint="Leave blank to generate one" error={err?.field('code')}><TextInput value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field>
          <Field label="Programme (optional)"><TextInput value={f.programme} onChange={set('programme')} placeholder="PO-2027" /></Field>
        </div>
        <div className="row2">
          <Field label="College (optional)"><select className="input" value={f.collegeId} onChange={(e) => setF({ ...f, collegeId: e.target.value, branchId: '' })}><option value="">None</option>{colleges.data?.colleges.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Branch (optional)"><select className="input" value={f.branchId} disabled={!f.collegeId} onChange={set('branchId')}><option value="">Any branch</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
        </div>
        <div className="row2">
          <Field label="Valid until (optional)" error={err?.field('validUntil')}><TextInput type="date" value={f.validUntil} onChange={set('validUntil')} /></Field>
          <Field label="Places (optional)"><TextInput type="number" min={1} inputMode="numeric" value={f.capacity} onChange={set('capacity')} /></Field>
        </div>
        <label className="check"><input type="checkbox" checked={f.requiresRegistration} onChange={(e) => setF({ ...f, requiresRegistration: e.target.checked })} /><span><b>Check the registration number against the college’s student list</b><br /><span className="subnote">Learners must type a roll number that is on the master list of the chosen college{f.branchId ? ' and branch' : ''}. Needs a college.</span></span></label>
        <div className="row2">
          <Field label="Preset goal group (optional)"><select className="input" value={f.goalSegment} onChange={set('goalSegment')}>{SEGMENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Preset goal (optional)"><TextInput value={f.goalName} onChange={set('goalName')} disabled={!f.goalSegment} placeholder="Bank PO and Clerk" /></Field>
        </div>
        {err && !err.errors.length && <Notice tone="err">{err.message}</Notice>}
        {err?.field('collegeId') && <Notice tone="err">{err.field('collegeId')}</Notice>}
        <div className="foot"><button type="button" className="btn outline" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !f.label.trim() || (f.requiresRegistration && !f.collegeId)}>{busy ? 'Creating…' : 'Create'}</button></div>
      </form>
    </Modal>
  );
}

