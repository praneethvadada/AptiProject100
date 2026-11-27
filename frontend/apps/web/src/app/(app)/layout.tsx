import Link from 'next/link';
import { AppNav } from '@/components/AppNav';
import { CccLogo, Wordmark } from '@/components/Brand';
import { OfflineProvider, SyncStatus } from '@/components/Offline';
import { learnerContext } from '@/lib/server-api';

/** Learner frame: NEBRIQO with the institution's name, CCC logo top-right (BR-01), tabs on phones and a side menu on computers. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { me } = await learnerContext();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="flex items-center justify-between gap-3 px-4 py-2 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Wordmark href="/home" size={18} />
            {me.institution && <span className="truncate text-[13px] text-slate">with {me.institution.name}</span>}
          </div>
          <div className="flex items-center gap-3">
            <Link href="/account" aria-label="Your account" className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-1 text-sm font-semibold text-ink no-underline md:px-2">
              <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-lav text-[13px] font-bold text-violet">{initials(me.displayName)}</span>
              <span className="hidden md:inline">{me.displayName}</span>
            </Link>
            <CccLogo size={34} />
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        <AppNav variant="side" />
        {/* Pages that need room (the roadmap map, progress with its table) mark themselves with data-wide. Decided by the page itself, so it holds after moving between pages. */}
        <main id="main" className="mx-auto w-full min-w-0 max-w-3xl flex-1 px-4 pb-24 pt-5 has-[[data-wide]]:max-w-6xl md:px-8 md:pb-10">
          <OfflineProvider userId={me.id}><SyncStatus />{children}</OfflineProvider>
        </main>
      </div>
      <AppNav variant="tabs" />
    </div>
  );
}

function initials(name: string | null) {
  return (name ?? '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}
