import { learnerContext } from '@/lib/server-api';

/** The live class frame: no menus to wander off by during a class. Each page brings its own header. */
export default async function LiveLayout({ children }: { children: React.ReactNode }) {
  await learnerContext();
  return <div className="flex min-h-dvh flex-col">{children}</div>;
}
