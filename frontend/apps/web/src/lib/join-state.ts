'use client';
import type { JoinCodePreview, LearnerCategory } from '@nebriqo/shared';

/** What the learner has chosen so far while joining, kept in this tab only. */
export interface JoinState { path?: 'own' | 'code'; category?: LearnerCategory; code?: string; registrationNumber?: string; preview?: JoinCodePreview }
const KEY = 'nbq.join';

export function readJoin(): JoinState {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as JoinState; } catch { return {}; }
}
export function writeJoin(patch: Partial<JoinState>): JoinState {
  const next = { ...readJoin(), ...patch };
  try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: state lives in memory for this page only */ }
  return next;
}
export function clearJoin() { try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } }
