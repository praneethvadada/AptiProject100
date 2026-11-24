import type { Metadata } from 'next';
import { LessonView } from '@/components/LessonView';

export const metadata: Metadata = { title: 'Lesson' };

export default async function LessonPage({ params, searchParams }: { params: Promise<{ topicId: string }>; searchParams: Promise<{ part?: string }> }) {
  const [{ topicId }, sp] = await Promise.all([params, searchParams]);
  const part = sp.part !== undefined ? Number(sp.part) : undefined;
  return <LessonView topicId={topicId} startPart={Number.isInteger(part) ? part : undefined} />;
}
