'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { cls } from './ui';

/**
 * A real modal dialog (native <dialog> with showModal): focus stays inside, the page behind cannot be reached
 * by keyboard or screen reader, Escape closes it, and focus returns to the button that opened it.
 */
export function Modal({ label, labelledBy, onClose, children, className, sheet = false }: { label?: string; labelledBy?: string; onClose: () => void; children: ReactNode; className?: string; sheet?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    const onCancel = (e: Event) => { e.preventDefault(); onClose(); };
    d.addEventListener('cancel', onCancel);
    document.body.style.overflow = 'hidden';
    return () => { d.removeEventListener('cancel', onCancel); document.body.style.overflow = ''; if (d.open) d.close(); opener?.focus?.(); };
  }, [onClose]);
  return (
    <dialog ref={ref} aria-label={label} aria-labelledby={labelledBy}
      onClick={(e) => { if (sheet && e.target === e.currentTarget) onClose(); }}
      className={cls('backdrop:bg-cosmos/40', sheet ? 'm-0 mt-auto w-full max-w-none bg-transparent p-0 md:m-auto md:max-w-md' : 'm-0 h-dvh max-h-none w-full max-w-none p-0', className)}>
      {children}
    </dialog>
  );
}
