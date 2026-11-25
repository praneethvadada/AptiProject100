import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Everyone, Home, Institutions, Plans } from './pages/Public';
import { SignIn } from './pages/SignIn';
import { InstitutionSignIn, StudentSignup } from './pages/Institution';
import { JoinAbout, JoinGuardian, JoinVerify, JoinWaiting, JoinWay } from './pages/Join';
import { GuardianConsent } from './pages/Guardian';
import { AppEntry, StaffLogin } from './pages/Account';
import { useSession } from './lib/session';

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) { requestAnimationFrame(() => document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' })); return; }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

/** Public pages are for people who are not signed in: anyone signed in goes straight to their home. */
function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useSession();
  if (loading) return null;                       // tokens are being checked: show nothing rather than flash a public page
  if (user) return <Navigate to="/app" replace />;
  return <>{children}</>;
}
const guest = (el: ReactNode) => <GuestOnly>{el}</GuestOnly>;

export default function App() {
  return (
    <>
      <ScrollManager />
      <Routes>
        <Route path="/" element={guest(<Home />)} />
        <Route path="/everyone" element={guest(<Everyone />)} />
        <Route path="/plans" element={guest(<Plans />)} />
        <Route path="/institutions" element={guest(<Institutions />)} />
        <Route path="/signin" element={guest(<SignIn />)} />
        <Route path="/signin/college" element={guest(<InstitutionSignIn />)} />
        <Route path="/signup" element={<Navigate to="/join" replace />} />
        <Route path="/signup/college" element={guest(<StudentSignup />)} />
        <Route path="/staff-login" element={guest(<StaffLogin />)} />
        <Route path="/join" element={guest(<JoinWay />)} />
        <Route path="/join/verify" element={guest(<JoinVerify />)} />
        <Route path="/join/about" element={guest(<JoinAbout />)} />
        <Route path="/join/guardian" element={guest(<JoinGuardian />)} />
        <Route path="/join/waiting" element={<JoinWaiting />} />
        <Route path="/g/:token" element={<GuardianConsent />} />
        <Route path="/app/*" element={<AppEntry />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
