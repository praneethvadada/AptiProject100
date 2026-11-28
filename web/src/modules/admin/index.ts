import type { ConsoleModule } from '../../shell/registry';
import { AdminRoutes } from './AdminPages';

export const adminModule: ConsoleModule = {
  id: 'admin',
  title: 'Admin console',
  roles: ['admin'],
  menu: () => [
    { to: '/app', label: 'Overview', icon: 'home', end: true },
    { to: '/app/colleges', label: 'Colleges', icon: 'flag' },
    { to: '/app/batches', label: 'Batches', icon: 'users' },
    { to: '/app/join-codes', label: 'Join codes', icon: 'target' },
    { to: '/app/people', label: 'People', icon: 'user' },
    { to: '/app/enquiries', label: 'Enquiries', icon: 'tests' },
    { to: '/app/audit', label: 'Audit log', icon: 'square' },
    { to: '/app/roadmap', label: 'Roadmap', icon: 'star' },
    { to: '/app/settings', label: 'Mastery and speed', icon: 'chart' },
    { to: '/app/patterns', label: 'Company patterns', icon: 'shield' },
    { to: '/app/tests', label: 'Tests', icon: 'tests' },
    { to: '/app/results', label: 'Batch results', icon: 'chart' },
  ],
  Routes: AdminRoutes,
};
