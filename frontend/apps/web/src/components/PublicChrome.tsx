'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from './Modal';
import { CccLogo, PoweredBy, Wordmark } from './Brand';
import { Icon } from './Icon';
import { ButtonLink } from './ui';
import { homeFor, whoAmI } from '@/lib/api';

const plansOn = process.env.NEXT_PUBLIC_FEATURE_PLANS === 'true';
const LINKS = [
  { href: '/#how', label: 'How it works' },
  { href: '/for-everyone', label: 'For everyone' },
  ...(plansOn ? [{ href: '/plans', label: 'Plans' }] : []),
  { href: '/institutions', label: 'Institutions' },
];

export function PublicHeader() {
  const [open, setOpen] = useState(false);
  const [home, setHome] = useState<string | null>(null);
  useEffect(() => { void whoAmI().then((me) => setHome(me ? homeFor(me) : null)); }, []);
  const closeRef = useRef<HTMLButtonElement>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => { if (open) closeRef.current?.focus(); }, [open]);

  return (
    <header className="on-dark bg-cosmos text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Wordmark dark href="/" />
        <nav aria-label="Site" className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center px-3 text-[15px] font-medium text-[#CBD5E1] no-underline hover:text-white">{l.label}</Link>)}
          {home ? <ButtonLink href={home} variant="on-dark" className="ml-2">Go to my home</ButtonLink> : (
            <>
              <Link href="/signin" className="inline-flex min-h-11 items-center px-3 text-[15px] font-medium text-white no-underline">Sign in</Link>
              <ButtonLink href="/join" variant="on-dark" className="ml-2">Start free</ButtonLink>
            </>
          )}
        </nav>
        <div className="flex items-center gap-3">
          <span className="hidden md:inline-flex"><PoweredBy dark /></span>
          <span className="md:hidden"><CccLogo dark size={32} /></span>
          <button ref={menuBtn} type="button" onClick={() => setOpen(true)} aria-label="Menu" aria-haspopup="dialog" aria-expanded={open} className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-white md:hidden">
            <Icon name="menu" size={24} />
          </button>
        </div>
      </div>
      {open && (
        <Modal label="Menu" onClose={close} className="on-dark bg-cosmos">
        <div className="flex h-full flex-col gap-4 px-5 py-4">
          <div className="flex items-center justify-between">
            <Wordmark dark />
            <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-white">
              <Icon name="x" size={26} />
            </button>
          </div>
          <nav aria-label="Site" className="flex flex-col">
            {[...LINKS, { href: '/for-everyone#guardians', label: 'Parents and guardians' }, ...(home ? [] : [{ href: '/signin', label: 'Sign in' }])].map((l) => (
              <Link key={l.href + l.label} href={l.href} onClick={() => setOpen(false)} className="flex min-h-[52px] items-center justify-between border-b border-[#2A3460] text-[17px] font-semibold text-white no-underline">
                {l.label}<Icon name="arrow" size={18} />
              </Link>
            ))}
          </nav>
          <div className="mt-auto flex flex-col items-center gap-3">
            {home ? <ButtonLink href={home} full>Go to my home</ButtonLink> : <ButtonLink href="/join" full>Start step 1: choose your goal</ButtonLink>}
            <PoweredBy dark />
          </div>
        </div>
        </Modal>
      )}
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="on-dark bg-cosmos text-[#CBD5E1]">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-6">
        <Wordmark dark size={16} />
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-1 text-sm">
          <Link href="/privacy" className="inline-flex min-h-11 items-center px-2 text-[#CBD5E1]">Privacy</Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center px-2 text-[#CBD5E1]">Terms</Link>
          <Link href="/help" className="inline-flex min-h-11 items-center px-2 text-[#CBD5E1]">Help</Link>
          <span className="px-2">© 2026 CCC</span>
        </nav>
        <PoweredBy dark />
      </div>
    </footer>
  );
}
