'use client';
import { useEffect, useState } from 'react';
import { lateAnswersText } from '@nebriqo/shared';
import { LATE_NOTE } from '@/lib/device';
import { Banner } from './ui';

/** Says again, with the result, which answers came too late to count (wireframe L15-S4). */
export function LateNote({ testId }: { testId: string }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    try { setText(lateAnswersText(JSON.parse(sessionStorage.getItem(`${LATE_NOTE}${testId}`) ?? '[]'))); } catch { /* ignore */ }
  }, [testId]);
  return text ? <Banner kind="info" title="Some answers came after the time ended">{text}</Banner> : null;
}
