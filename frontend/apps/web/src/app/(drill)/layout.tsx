import Link from 'next/link';
import { CccLogo } from '@/components/Brand';
import { Icon } from '@/components/Icon';
import { OfflineProvider } from '@/components/Offline';
import { learnerContext } from '@/lib/server-api';

/** The drill frame (wireframe L11): the way back, the CCC logo (BR-01) and nothing to distract. */
export default async function DrillLayout({ children }: { children: React.ReactNode }) {
  const { me } = await learnerContext();
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3 px-4 py-2">
          <Link href="/drills" className="inline-flex min-h-11 items-center gap-3 font-bold text-ink no-underline"><Icon name="back" size={22} /><span className="text-[18px]">Drills</span></Link>
          <CccLogo size={34} />
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-6 pt-4"><OfflineProvider userId={me.id}>{children}</OfflineProvider></main>
    </div>
  );
}
