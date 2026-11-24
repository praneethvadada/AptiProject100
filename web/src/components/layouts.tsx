import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Notice } from './ui';
import { CccBadge, Constellation, Icon, Logo } from './ui';

/** Top bar + footer for the public marketing pages (desktop first, collapses to a menu on phones). */
export function PublicLayout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <header className={`pub-nav${open ? ' open' : ''}`}>
        <div className="in">
          <Logo />
          <nav aria-label="Main">
            <NavLink to="/#how" onClick={close}>How it works</NavLink>
            <NavLink to="/everyone" onClick={close}>For everyone</NavLink>
            <NavLink to="/plans" onClick={close}>Plans</NavLink>
            <NavLink to="/institutions" onClick={close}>Institutions</NavLink>
            <div className="menu-extra"><Link to="/signin" onClick={close}>Sign in</Link></div>
          </nav>
          <div className="right">
            <Link to="/signin" className="signin">Sign in</Link>
            <Link to="/signup" className="btn">Sign up</Link>
            <span className="ccc"><CccBadge /> Powered by CCC</span>
          </div>
          <button className="burger" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <Icon name={open ? 'close' : 'menu'} />
          </button>
        </div>
      </header>
      <main>{children}</main>
      <footer className="pub-foot">
        <div className="in">
          <Logo />
          <span><a href="#privacy">Privacy</a> · <a href="#terms">Terms</a> · <a href="#help">Help</a> · © 2026 CCC</span>
          <span className="ccc"><CccBadge /> Powered by CCC</span>
        </div>
      </footer>
    </>
  );
}

/** Sign in / join / guardian pages. Phone: simple header + content. Desktop: brand panel beside a roomy form card. */
export function FlowLayout({ title, back, brand, children }: { title?: string; back?: string | boolean; brand?: boolean; children: ReactNode }) {
  const nav = useNavigate();
  const hasBack = back !== undefined && back !== false;
  const { pathname } = useLocation();
  const demo = pathname.startsWith('/join') || pathname.startsWith('/demo/') || pathname.startsWith('/g/');
  return (
    <div className="auth-page">
      <aside className="auth-brand">
        <Logo />
        <div>
          <h2>Where Intelligence Takes Shape.</h2>
          <p>Aptitude, learnt in the right order. Start with a free baseline test, get a roadmap built around what you already know, and practise until you are test-ready.</p>
          <Constellation />
        </div>
        <span className="ccc"><CccBadge /> Powered by CCC</span>
      </aside>
      <div className="auth-side">
        <div className="auth-bar">
          {hasBack && <button className="back" aria-label="Back" onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}><Icon name="back" /></button>}
          {brand && <span className="logo-m"><Logo /></span>}
          {title && <span className="title">{title}</span>}
          <span className="grow-bar" />
          <span className="bar-ccc"><CccBadge size={34} /></span>
        </div>
        <div className="auth-card"><div className="flow-main">{demo && <Notice tone="warn" icon="info" title="Preview">This is a demo of individual sign-up, planned for a later phase. Institution students sign up with their college and roll number.</Notice>}{children}</div></div>
      </div>
    </div>
  );
}
