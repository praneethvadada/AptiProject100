// Live classes (R-22; LC-01, LC-02): what the live-classroom service sends the trainer.
import { svc } from '../../../lib/api';

export const live = svc('live-classroom');

export type Stage = 'lobby' | 'voting' | 'closed' | 'revealed' | 'ended';
export type SessionRow = { id: string; title: string; code: string | null; status: 'open' | 'ended'; batchName: string; trainerName: string; createdAt: string; endedAt: string | null; joined: number; questions: number };
export type BankTopic = { slug: string; name: string; questions: number };
export type BankQuestion = { id: string; level: number; stem: string; options: { key: string; text: string }[] };
export type Session = {
  id: string; title: string; batchName: string; trainerName: string; status: 'open' | 'ended'; stage: Stage; version: number; serverNow: string; createdAt: string; endedAt: string | null;
  code: string | null; joinUrl: string | null; qr: string | null; joined: number; connected: number; capacity: number;
  questions: { no: number; stem: string; level: number; state: 'waiting' | 'voting' | 'closed' | 'revealed'; answered: number }[];
  current: { no: number; stem: string; level: number; options: { key: string; text: string }[]; closesAt: string | null; answered: number; correctKey?: string; chart?: { key: string; count: number; percent: number }[] } | null;
};
export const TIMERS = [{ value: 0, label: 'No timer' }, { value: 30, label: '30 seconds' }, { value: 60, label: '1 minute' }, { value: 90, label: '90 seconds' }, { value: 120, label: '2 minutes' }, { value: 180, label: '3 minutes' }];
export const STATES = { waiting: 'Not shown yet', voting: 'Voting', closed: 'Voting closed', revealed: 'Result shown' } as const;
