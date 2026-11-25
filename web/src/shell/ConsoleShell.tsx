import { useCallback, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { Icon, Logo } from '../components/ui';
import { useSession } from '../lib/session';
import { ProfileView } from '../pages/Profile';
import { PageHead, ToastCtx } from './kit';
import type { ConsoleModule } from './registry';

/** Frame for every staff role: logo, role-based menu, profile, toast, and the footer line (BR-01). */
export function ConsoleShell({ module: mod }: { module: ConsoleModule }) {
  const { user, signOut } = useSession();
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number>();
  const say = useCallback((m: string) => { setToast(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 3500); }, []);
  const items = mod.menu(user!.role);
  const live = items.filter((i) => !i.soon);
  const cls = ({ isActive }: { isActive: boolean }) => (isActive ? 'active' : '');
  const initials = (user?.fullName ?? '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <ToastCtx.Provider value={say}>
      <div className="app-root">
        <header className="app-top">
          <Logo to="/app" /><span className="with">{mod.title}</span>
          <button className="who" aria-label="Account menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}><span className="name">{user?.fullName}</span><span className="avatar">{initials}</span></button>
          <img className="ccc-top" src="/ccc-logo.png" alt="CCC" width={40} height={40} />
          {menu && <div className="menu-pop"><p>{user?.fullName}<br />{user?.email}</p><Link to="/app/profile" onClick={() => setMenu(false)}>Profile</Link><button onClick={() => void signOut()}>Sign out</button></div>}
        </header>
        <div className="app-body">
          <nav className="side" aria-label="Menu">
            {items.map((n) => n.soon
              ? <span key={n.to} className="menu-soon" aria-disabled="true"><Icon name={n.icon} />{n.label}<i className="soon-badge">Soon</i></span>
              : <NavLink key={n.to} to={n.to} end={n.end} className={cls}><Icon name={n.icon} />{n.label}</NavLink>)}
          </nav>
          <main className="app-main wide">
            <Routes>
              <Route path="profile" element={<div className="stack"><PageHead title="Profile" /><ProfileView /></div>} />
              <Route path="*" element={<mod.Routes />} />
            </Routes>
            <footer className="console-foot">Powered by CCC · © 2026 CCC. All rights reserved.</footer>
          </main>
        </div>
        <nav className="tabs-bar" aria-label="Menu" style={{ gridTemplateColumns: `repeat(${Math.min(live.length, 5)}, 1fr)` }}>
          {live.slice(0, 5).map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={cls}><Icon name={n.icon} size={26} />{n.label}</NavLink>)}
        </nav>
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>
    </ToastCtx.Provider>
  );
}
