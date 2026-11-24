'use client';
import { Banner, Button } from '@/components/ui';

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <Banner kind="err" title="This page did not load">Your progress is safe. Check your connection and try again.</Banner>
      <Button onClick={reset} className="w-fit" icon="refresh">Try again</Button>
    </div>
  );
}
