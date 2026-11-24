import Link from 'next/link';
import type { ReactNode } from 'react';
import { CccLogo, PoweredBy } from './Brand';
import { Icon } from './Icon';

/** Phone-first frame for sign-in and joining: back, title, CCC logo top-right, one column. */
export function FlowShell({ title, back, children }: { title: string; back?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-xl items-center gap-2 px-3 py-2">
          {back ? (
            <Link href={back} aria-label="Back" className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-ink"><Icon name="back" size={22} /></Link>
          ) : (
            <Link href="/" aria-label="NEBRIQO home" className="inline-flex h-11 items-center px-2 font-display text-base font-bold tracking-[0.08em] text-ink no-underline">NEBRIQO</Link>
          )}
          <p className="m-0 flex-1 text-base font-semibold">{back ? title : ''}</p>
          <CccLogo size={34} />
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-6">{children}</main>
      <footer className="flex justify-center pb-6"><PoweredBy /></footer>
    </div>
  );
}
