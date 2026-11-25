import { Route, Routes } from 'react-router-dom';
import { RoleHome } from '../../shell/kit';
import { useSession } from '../../lib/session';
import type { ConsoleModule } from '../../shell/registry';

const AUTHOR = [
  { title: 'Source library', text: 'Upload books, handouts and question banks; record who owns them and whether students may see them.', ids: 'EX-01, EX-02' },
  { title: 'Item editor', text: 'Write concept notes, formula cards, solved examples and questions; tie every wrong option to a named mistake.', ids: 'LN, PC, MC' },
  { title: 'Misconception library', text: 'The named mistakes behind wrong answers, each with a short remedial lesson.', ids: 'MC-01' },
  { title: 'Question templates and Excel import', text: 'Generate numeric questions from templates and import question banks from Excel.', ids: 'AI-01, EX-10' },
];
const REVIEWER = [
  { title: 'Review queue', text: 'Each item beside its source page; approve, edit, send back or reject. You cannot approve your own work.', ids: 'RA-01, RA-02' },
  { title: 'Question statistics and flags', text: 'See how questions behave with real students and which ones need a second look.', ids: 'IQ-01..04' },
];

function Home() {
  const { user } = useSession();
  const reviewer = user?.role === 'content_reviewer';
  return <RoleHome title={`Hello, ${user?.fullName.split(' ')[0]}`} intro={reviewer ? 'You approve content written by others. Your pages are being built.' : 'You write and prepare content for the roadmap. Your pages are being built.'} planned={reviewer ? REVIEWER : AUTHOR} />;
}

export const contentModule: ConsoleModule = {
  id: 'content',
  title: 'Content studio',
  roles: ['content_author', 'content_reviewer'],
  menu: (role) => role === 'content_reviewer'
    ? [{ to: '/app', label: 'Home', icon: 'home', end: true }, { to: '/app/review', label: 'Review queue', icon: 'tests', soon: true }, { to: '/app/statistics', label: 'Question statistics', icon: 'chart', soon: true }]
    : [{ to: '/app', label: 'Home', icon: 'home', end: true }, { to: '/app/sources', label: 'Source library', icon: 'square', soon: true }, { to: '/app/items', label: 'Item editor', icon: 'tests', soon: true }, { to: '/app/misconceptions', label: 'Misconceptions', icon: 'alert', soon: true }],
  Routes: () => <Routes><Route index element={<Home />} /><Route path="*" element={<Home />} /></Routes>,
};
