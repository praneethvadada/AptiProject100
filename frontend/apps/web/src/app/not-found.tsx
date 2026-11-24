import { FlowShell } from '@/components/FlowShell';
import { ButtonLink } from '@/components/ui';

export default function NotFound() {
  return (
    <FlowShell title="NEBRIQO">
      <h1 className="m-0 text-[22px] font-bold">We could not find that page</h1>
      <p className="m-0 text-[15px] text-slate">The link may be old or mistyped.</p>
      <ButtonLink href="/home" full>Go to my home</ButtonLink>
      <ButtonLink href="/" variant="ghost" full>NEBRIQO home page</ButtonLink>
    </FlowShell>
  );
}
