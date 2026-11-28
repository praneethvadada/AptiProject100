'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from './Icon';
import { cls } from './ui';

const ITEMS: { href: string; label: string; icon: IconName }[] = [
  { href: '/home', label: 'Home', icon: 'home' },
  { href: '/learn', label: 'Lessons', icon: 'book' },
  { href: '/roadmap', label: 'Roadmap', icon: 'map' },
  { href: '/review', label: 'Review', icon: 'refresh' },
  { href: '/tests', label: 'Tests', icon: 'clip' },
  { href: '/progress', label: 'Progress', icon: 'chart' },
  { href: '/account', label: 'Account', icon: 'user' },
];
// A phone has room for six short tabs: Account is reached from the picture at the top there.
const TABS = ITEMS.filter((i) => i.href !== '/account');

/** Bottom tabs on a phone, side menu on a computer. Same items, same order. */
export function AppNav({ variant }: { variant: 'tabs' | 'side' }) {
  const path = usePathname();
  const active = (h: string) => path === h || path.startsWith(h + '/');
  if (variant === 'tabs') {
    return (
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="m-0 grid list-none grid-cols-6 p-0">
          {TABS.map((i) => (
            <li key={i.href}>
              <Link href={i.href} aria-current={active(i.href) ? 'page' : undefined} className={cls('flex min-h-14 flex-col items-center justify-center gap-0.5 text-[12px] font-semibold no-underline', active(i.href) ? 'text-violet' : 'text-slate')}>
                <Icon name={i.icon} size={22} />{i.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    );
  }
  return (
    <nav aria-label="Main" className="hidden w-56 flex-none flex-col gap-1 border-r border-line bg-white p-3 md:flex">
      {ITEMS.map((i) => (
        <Link key={i.href} href={i.href} aria-current={active(i.href) ? 'page' : undefined} className={cls('flex min-h-11 items-center gap-3 rounded-[10px] px-3 font-semibold no-underline', active(i.href) ? 'bg-lav text-violet' : 'text-ink hover:bg-bg')}>
          <Icon name={i.icon} size={20} />{i.label}
        </Link>
      ))}
      <Link href="/help" className="mt-auto flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-slate no-underline hover:bg-bg"><Icon name="help" size={20} />Help</Link>
    </nav>
  );
}
