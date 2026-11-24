import Image from 'next/image';
import Link from 'next/link';
import { cls } from './ui';

/** NEBRIQO wordmark (text, so it stays sharp and readable by screen readers). */
export function Wordmark({ dark = false, size = 20, href }: { dark?: boolean; size?: number; href?: string }) {
  const w = <span className={cls('font-display font-bold tracking-[0.08em]', dark ? 'text-white' : 'text-ink')} style={{ fontSize: size }}>NEBRIQO</span>;
  return href ? <Link href={href} className="inline-flex min-h-11 items-center no-underline" aria-label="NEBRIQO home">{w}</Link> : w;
}

/** The CCC logo sits top-right on every screen (BR-01). */
export function CccLogo({ dark = false, size = 36 }: { dark?: boolean; size?: number }) {
  return <Image src={dark ? '/ccc-logo-light.png' : '/ccc-logo.png'} alt="CCC" width={size} height={size} priority />;
}

export function PoweredBy({ dark = false }: { dark?: boolean }) {
  return (
    <span className={cls('inline-flex items-center gap-2 text-[13px]', dark ? 'text-[#CBD5E1]' : 'text-slate')}>
      Powered by CCC
      <CccLogo dark={dark} size={28} />
    </span>
  );
}
