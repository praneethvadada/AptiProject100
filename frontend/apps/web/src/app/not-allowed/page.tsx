import type { Metadata } from 'next';
import { FlowShell } from '@/components/FlowShell';
import { Banner, ButtonLink } from '@/components/ui';

export const metadata: Metadata = { title: 'You cannot open this page' };

/** S5 Not allowed. */
export default function NotAllowed() {
  return (
    <FlowShell title="NEBRIQO">
      <h1 className="m-0 text-[22px] font-bold">You cannot open this page</h1>
      <Banner kind="info" title="It may belong to another batch or need a different role">If you think you should see it, ask whoever shared the link.</Banner>
      <ButtonLink href="/home" full>Go to my home</ButtonLink>
    </FlowShell>
  );
}
