import Link from 'next/link';
import { CccLogo } from '@/components/Brand';
import { Icon } from '@/components/Icon';
import { learnerContext } from '@/lib/server-api';

/** The exam frame: no menus to wander off by, just the way back and the CCC logo (BR-01). */
export default async function TestLayout({ children }: { children: React.ReactNode }) {
  await learnerContext();
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/baseline" className="inline-flex min-h-11 items-center gap-3 font-bold text-ink no-underline"><Icon name="back" size={22} /><span className="text-[18px]">Test</span></Link>
          <CccLogo size={34} />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 pb-10 pt-4">{children}</main>
    </div>
  );
}
