'use client';
/** Light mode (R-16; wireframe L1-S8): the choice is the phone's, and by default it follows the connection. */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { lightMode, type LightChoice } from '@nebriqo/shared';
import { LIGHT_KEY } from '@/lib/light';
import { Banner, Card, PillChoice } from './ui';

const CHANGED = 'nbq:light';
type Connection = EventTarget & { saveData?: boolean; effectiveType?: string };
const connection = () => (navigator as Navigator & { connection?: Connection }).connection ?? null;
function choiceNow(): LightChoice {
  try { const c = localStorage.getItem(LIGHT_KEY); return c === 'on' || c === 'off' ? c : 'auto'; } catch { return 'auto'; }
}
function apply() {
  const mode = lightMode(choiceNow(), connection());
  if (mode === 'off') document.documentElement.removeAttribute('data-light'); else document.documentElement.setAttribute('data-light', mode);
  window.dispatchEvent(new Event(CHANGED));
}

/** Follows the connection while the app is open. */
export function LightWatch() {
  useEffect(() => {
    apply();
    const c = connection();
    c?.addEventListener('change', apply);
    window.addEventListener('storage', apply);
    return () => { c?.removeEventListener('change', apply); window.removeEventListener('storage', apply); };
  }, []);
  return null;
}

/** The note on Home when the app switched by itself. */
export function LightNotice() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const update = () => setSlow(document.documentElement.getAttribute('data-light') === 'slow');
    update();
    window.addEventListener(CHANGED, update);
    return () => window.removeEventListener(CHANGED, update);
  }, []);
  if (!slow) return null;
  return <Banner kind="info" title="Light mode is on">We switched to a lighter view because your connection is slow. Turn it off in <Link href="/account" className="font-semibold text-violet">Account</Link>.</Banner>;
}

export function LightSetting() {
  const [choice, setChoice] = useState<LightChoice | ''>('');
  const [on, setOn] = useState(false);
  const read = useCallback(() => { setChoice(choiceNow()); setOn(document.documentElement.hasAttribute('data-light')); }, []);
  useEffect(() => { read(); window.addEventListener(CHANGED, read); return () => window.removeEventListener(CHANGED, read); }, [read]);
  return (
    <Card className="flex flex-col gap-2">
      <PillChoice<LightChoice> name="light" legend="Light mode" value={choice}
        options={[{ value: 'auto', label: 'Automatic' }, { value: 'on', label: 'Always on' }, { value: 'off', label: 'Off' }]}
        onChange={(v) => { try { localStorage.setItem(LIGHT_KEY, v); } catch { /* storage blocked: nothing to remember */ } apply(); }} />
      <p className="m-0 text-[13px] text-slate" role="status">
        Uses less data: plainer pages, and lesson pictures load only when you ask. {on ? 'It is on now.' : 'It is off now.'} Automatic turns it on when your phone reports a slow or data-saving connection; some phones, iPhones among them, do not report this.
      </p>
    </Card>
  );
}
