import Link from 'next/link';
import { CccLogo } from './Brand';
import { Icon } from './Icon';

/** The header and body of a live class page (wireframes L18, L19): the way back, where you are, the CCC logo (BR-01). */
export function LiveFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/home" aria-label="Back to home" className="inline-flex min-h-11 min-w-0 items-center gap-3 font-bold text-ink no-underline"><Icon name="back" size={22} /><span className="truncate text-[18px]">{title}</span></Link>
          <CccLogo size={34} />
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 pb-8 pt-4">{children}</main>
    </>
  );
}
