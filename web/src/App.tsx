import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Everyone, Home, Institutions, Plans } from './pages/Public';
import { SignIn } from './pages/SignIn';
import { InstitutionSignIn, StudentSignup } from './pages/Institution';
import { JoinAbout, JoinGuardian, JoinVerify, JoinWaiting, JoinWay } from './pages/Join';
import { GuardianConsent } from './pages/Guardian';
import { AppEntry, StaffLogin } from './pages/Account';

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) { requestAnimationFrame(() => document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' })); return; }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollManager />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/everyone" element={<Everyone />} />
        <Route path="/plans" element={<Plans />} />
        <Route path="/institutions" element={<Institutions />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signin/college" element={<InstitutionSignIn />} />
        <Route path="/signup" element={<Navigate to="/join" replace />} />
        <Route path="/signup/college" element={<StudentSignup />} />
        <Route path="/staff-login" element={<StaffLogin />} />
        <Route path="/join" element={<JoinWay />} />
        <Route path="/join/verify" element={<JoinVerify />} />
        <Route path="/join/about" element={<JoinAbout />} />
        <Route path="/join/guardian" element={<JoinGuardian />} />
        <Route path="/join/waiting" element={<JoinWaiting />} />
        <Route path="/g/:token" element={<GuardianConsent />} />
        <Route path="/app/*" element={<AppEntry />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
