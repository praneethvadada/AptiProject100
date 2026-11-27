'use client';
import { newKey } from './api';

/** Fired by the exam frame's back button; the exam screen asks before leaving. */
export const LEAVE_EVENT = 'nbq:leave-test';
/** Session storage: question numbers answered too late, said again with the result. */
export const LATE_NOTE = 'nbq.test.late.';

/** One id for this tab: it survives a refresh, and a second tab or phone counts as another device. */
export function deviceId() {
  try {
    let id = sessionStorage.getItem('nbq.test.device');
    if (!id) { id = newKey(); sessionStorage.setItem('nbq.test.device', id); }
    return id;
  } catch { return newKey(); }
}
