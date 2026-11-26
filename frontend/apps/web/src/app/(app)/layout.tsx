import Link from 'next/link';
import { headers } from 'next/headers';
import { AppNav } from '@/components/AppNav';
import { CccLogo, Wordmark } from '@/components/Brand';
import { learnerContext } from '@/lib/server-api';

/** Learner frame: NEBRIQO with the institution's name, CCC logo top-right (BR-01), tabs on phones and a side menu on computers. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { me } = await learnerContext();
  // The roadmap map needs more room than a reading page: a map with details beside it.
  const wide = ((await headers()).get('x-pathname') ?? '').startsWith('/roadmap');
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="flex items-center justify-between gap-3 px-4 py-2 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Wordmark href="/home" size={18} />
            {me.institution && <span className="truncate text-[13px] text-slate">with {me.institution.name}</span>}
          </div>
          <div className="flex items-center gap-3">
            <Link href="/account" className="hidden min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink no-underline md:inline-flex">
              <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-lav text-[13px] font-bold text-violet">{initials(me.displayName)}</span>
              {me.displayName}
            </Link>
            <CccLogo size={34} />
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        <AppNav variant="side" />
        <main id="main" className={`mx-auto w-full min-w-0 ${wide ? 'max-w-6xl' : 'max-w-3xl'} flex-1 px-4 pb-24 pt-5 md:px-8 md:pb-10`}>{children}</main>
      </div>
      <AppNav variant="tabs" />
    </div>
  );
}

function initials(name: string | null) {
  return (name ?? '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}
