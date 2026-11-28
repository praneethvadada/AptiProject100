'use client';
import { usePathname, useRouter } from 'next/navigation';
import { LEAVE_EVENT } from '@/lib/device';
import { Icon } from './Icon';

/** The way back from a test. A running test asks first (wireframe L15-S5); otherwise it just goes. */
export function ExamBack() {
  const router = useRouter();
  const href = usePathname().startsWith('/tests') ? '/tests' : '/baseline';
  return (
    <button type="button" onClick={() => { if (window.dispatchEvent(new Event(LEAVE_EVENT, { cancelable: true }))) router.push(href); }} className="inline-flex min-h-11 items-center gap-3 font-bold text-ink">
      <Icon name="back" size={22} /><span className="text-[18px]">Test</span>
    </button>
  );
}
