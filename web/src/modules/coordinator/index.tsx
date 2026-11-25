import { Route, Routes } from 'react-router-dom';
import { RoleHome } from '../../shell/kit';
import { useSession } from '../../lib/session';
import type { ConsoleModule } from '../../shell/registry';

function Home() {
  const { user } = useSession();
  return (
    <RoleHome title={`Hello, ${user?.fullName.split(' ')[0]}`} intro="You follow progress, learning gain and readiness across batches and colleges. Your pages are being built."
      planned={[
        { title: 'Success-measure dashboard', text: 'Learning gain, mastery against plan, retention, speed, readiness per company, engagement and placement outcome.', ids: 'RP-04' },
        { title: 'Batch and college comparison', text: 'Compare batches and colleges side by side.', ids: 'RP-03' },
        { title: 'Exports', text: 'Download any report to Excel.', ids: 'RP-05' },
      ]} />
  );
}

export const coordinatorModule: ConsoleModule = {
  id: 'coordinator',
  title: 'Coordinator console',
  roles: ['programme_coordinator'],
  menu: () => [
    { to: '/app', label: 'Home', icon: 'home', end: true },
    { to: '/app/measures', label: 'Success measures', icon: 'chart', soon: true },
    { to: '/app/compare', label: 'Batches and colleges', icon: 'users', soon: true },
    { to: '/app/exports', label: 'Exports', icon: 'tests', soon: true },
  ],
  Routes: () => <Routes><Route index element={<Home />} /><Route path="*" element={<Home />} /></Routes>,
};
