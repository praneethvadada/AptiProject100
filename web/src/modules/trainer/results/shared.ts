// Batch results (R-21; AS-07, AS-08): what the assessment service sends, and how it is said on screen.
import type { QContext } from '../tests/ContextBox';
import type { TestType } from '../tests/shared';

export type GroupTests = { batch: { id: string; name: string }; students: number | null;
  tests: { id: string; title: string; type: TestType; status: 'published' | 'archived'; taken: number; writing: number; lastFinishedAt: string | null }[] };

export type Student = { userId: string; name: string; rollNumber: string | null; status: 'finished' | 'running' | 'not_taken'; rank: number | null; attempts: number;
  topics: Record<string, [number, number]>;
  // Only once finished.
  marks?: number; outOf?: number; correct?: number; wrong?: number; unanswered?: number; percent?: number; minutes?: number; attempt?: number; timedOut?: boolean;
  leaves?: number; awaySeconds?: number; fullscreenExits?: number };
export type Topic = { slug: string; name: string; correct: number; total: number; percent: number };
export type Question = { id: string; stem: string; context: QContext | null; topic: string; level: number; correctKey: string; asked: number; answered: number; correct: number; percent: number;
  options: { key: string; text: string; count: number }[]; medianSeconds: number | null; flags: ('hard' | 'wrong_preferred')[] };
export type Report = { test: { id: string; title: string; type: TestType; negative: number }; batch: { id: string; name: string }; generatedAt: string;
  summary: { students: number; finished: number; running: number; notTaken: number; average: number | null; median: number | null; highest: number | null; lowest: number | null };
  students: Student[]; topics: Topic[]; questions: Question[] };

export const FLAGS = { hard: 'Few got it right', wrong_preferred: 'A wrong option was chosen more than the right one' } as const;

/** The three bands of the heat map. The figure is always written in the cell, so colour is never the only sign. */
export const BANDS = [{ from: 70, cls: 'high', label: '70% or more right' }, { from: 40, cls: 'mid', label: '40% to 69%' }, { from: 0, cls: 'low', label: 'Below 40%' }];
export const band = (percent: number) => BANDS.find((b) => percent >= b.from)!.cls;

export const away = (seconds: number) => (seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`);
export const fileName = (...parts: string[]) => `${parts.map((p) => p.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'results').join('-')}.xlsx`;
