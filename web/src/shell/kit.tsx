import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError, authed } from '../lib/api';
import { Icon, Notice } from '../components/ui';

/** Shared pieces for every staff-console module (admin, content, coordinator, trainer). */

export const authedGet = (p: string) => authed('GET', p);
export const api = {
  get: (p: string) => authed('GET', p),
  post: (p: string, b?: unknown) => authed('POST', p, b ?? {}),
  patch: (p: string, b: unknown) => authed('PATCH', p, b),
  del: (p: string) => authed('DELETE', p),
};


export const ToastCtx = createContext<(m: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}><h2>{title}</h2>{children}</div>
    </div>
  );
}

export function Confirm({ title, text, label, danger, onConfirm, onClose }: { title: string; text: ReactNode; label: string; danger?: boolean; onConfirm: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  return (
    <Modal title={title} onClose={onClose}>
      <p>{text}</p>
      {err && <Notice tone="err">{err.message}</Notice>}
      <div className="foot">
        <button className="btn outline" onClick={onClose}>Cancel</button>
        <button className={`btn${danger ? ' danger' : ''}`} disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { await onConfirm(); } catch (e) { setErr(e as ApiError); setBusy(false); } }}>{busy ? 'Working…' : label}</button>
      </div>
    </Modal>
  );
}

export const PageHead = ({ title, crumbs, children }: { title: string; crumbs?: ReactNode; children?: ReactNode }) => (
  <div>{crumbs && <p className="crumbs">{crumbs}</p>}<div className="row-between" style={{ alignItems: 'center', flexWrap: 'wrap' }}><h1 className="page-h">{title}</h1><div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>{children}</div></div></div>
);
export const Loading = () => <div aria-busy="true"><div className="skeleton" /><div className="skeleton" /></div>;
export const Problem = ({ error, onRetry }: { error: unknown; onRetry?: () => void }) => <Notice tone="err" title="Could not load">{(error as ApiError)?.message} {onRetry && <button className="link-btn" onClick={onRetry}>Try again</button>}</Notice>;
export const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
export const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export function Pager({ page, limit, total, onPage }: { page: number; limit: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="pager"><span>{total === 0 ? 'No results' : `${(page - 1) * limit + 1}–${Math.min(page * limit, total)} of ${total}`}</span>
      <span><button className="btn outline small" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button> <button className="btn outline small" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button></span></div>
  );
}

/** Generic "name + optional code" dialog for colleges and branches. */

/** A page that is planned but not built yet: says what it will do, so the menu already shows the road ahead. */
export function ComingSoon({ title, text, ids }: { title: string; text: string; ids?: string }) {
  return (
    <div className="stack">
      <PageHead title={title} />
      <Notice tone="info" icon="clock" title="Planned">{text}{ids ? ` (${ids})` : ''}</Notice>
    </div>
  );
}

export const roleLabel = (r: string) => r.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** Home page for a role whose screens are still being built: greets the person and lists what is coming. */
export function RoleHome({ title, intro, planned }: { title: string; intro: string; planned: { title: string; text: string; ids?: string }[] }) {
  return (
    <div className="stack">
      <PageHead title={title} />
      <p className="subnote" style={{ fontSize: '1.1rem' }}>{intro}</p>
      <section className="cardx"><h2>Coming for your role</h2>
        {planned.map((p) => (
          <div key={p.title} className="role-card"><Icon name="clock" size={22} /><div><h3>{p.title}{p.ids ? <span className="subnote"> · {p.ids}</span> : null}</h3><p>{p.text}</p></div></div>
        ))}
      </section>
    </div>
  );
}
