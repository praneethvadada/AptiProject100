import type { Metadata } from 'next';
import { SavedPractice } from '@/components/SavedPractice';
import { learnerContext } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Saved on this phone' };

/** What can be done with no connection. The service worker keeps this page and shows it when another cannot load (R-16). */
export default async function Offline() {
  await learnerContext();
  return <SavedPractice />;
}
