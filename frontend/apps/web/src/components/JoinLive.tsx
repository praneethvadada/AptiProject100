'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ApiFailure } from '@/lib/api';
import { Icon } from './Icon';
import { OtpInput } from './OtpInput';
import { Banner, Button, Card } from './ui';

type Problem = { kind: 'err' | 'warn' | 'info' | 'off'; title: string; text: string; wrong?: boolean };
function problemOf(e: unknown): Problem {
  if (!(e instanceof ApiFailure)) return { kind: 'err', title: 'You could not join', text: 'Please try again.' };
  if (e.status === 0) return { kind: 'off', title: 'You seem to be offline', text: 'Check your Wi-Fi or mobile data, then tap Join again.' };
  if (e.code === 'code_not_found') return { kind: 'err', title: 'We could not find a class with that code', text: e.message, wrong: true };
  if (e.code === 'session_full') return { kind: 'warn', title: 'This class is full', text: e.message };
  if (e.code === 'session_ended') return { kind: 'info', title: 'This class has ended', text: e.message };
  if (e.code === 'other_batch') return { kind: 'warn', title: 'This class is for another batch', text: e.message };
  return { kind: 'err', title: 'You could not join', text: e.message };
}

export function JoinLive({ initialCode, name, place }: { initialCode: string; name: string; place: string | null }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [scan, setScan] = useState(false);

  async function join() {
    setBusy(true); setProblem(null);
    try { router.push(`/live/${(await api<{ sessionId: string }>('/v1/live/join', { body: { code }, timeoutMs: 15_000 })).sessionId}`); }
    catch (e) { setProblem(problemOf(e)); setBusy(false); }
  }

  return (
    <form className="flex flex-1 flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (code.length === 6 && !busy) void join(); }}>
      <h1 className="m-0 text-[24px] font-bold">Join a live class</h1>
      <OtpInput value={code} onChange={(v) => { setCode(v); setProblem(null); }} error={problem?.wrong} disabled={busy} label="6-digit class code" autoComplete="off" />
      {problem && <Banner kind={problem.kind} title={problem.title}>{problem.text}</Banner>}
      <Button variant="secondary" full icon="phone" aria-expanded={scan} onClick={() => setScan(!scan)}>Scan the QR code instead</Button>
      {scan && <Banner kind="info" title="Use your phone’s camera">Point it at the code on the screen and open the link it shows. You come back here with the code filled in.</Banner>}
      <Card className="flex items-center gap-3">
        <span className="flex-none text-violet"><Icon name="user" size={24} /></span>
        <div><p className="m-0 font-semibold">Joining as {name}</p>{place && <p className="m-0 text-[14px] text-slate">{place}</p>}</div>
      </Card>
      <div className="mt-auto pt-4"><Button type="submit" full loading={busy} disabled={code.length !== 6}>Join</Button></div>
    </form>
  );
}
