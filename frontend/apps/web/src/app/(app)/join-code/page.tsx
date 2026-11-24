'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { JoinCodeCheck } from '@/components/JoinCodeCheck';
import { api, ApiFailure, newKey } from '@/lib/api';

/** Adding a join code after joining ("I have a join code"). Progress carries over. */
export default function AddJoinCode() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [key] = useState(newKey);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="m-0 text-[24px] font-bold">Add a join code</h1>
        <p className="m-0 text-[15px] text-slate">Everything you have learnt so far stays with you.</p>
      </div>
      <JoinCodeCheck
        confirmLabel="Join this batch"
        busy={busy}
        outerError={error}
        onConfirmed={async (_p, code, registrationNumber) => {
          setBusy(true); setError(null);
          try {
            await api('/v1/join', { headers: { 'Idempotency-Key': key }, body: { code, registrationNumber } });
            router.push('/home?joined=1'); router.refresh();
          } catch (e) { if (e instanceof ApiFailure) setError(e); } finally { setBusy(false); }
        }}
      />
    </div>
  );
}
