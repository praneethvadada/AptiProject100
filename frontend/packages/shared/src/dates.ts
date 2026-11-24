/** All dates on screen are in India time. */
export const IST = 'Asia/Kolkata';

export function formatDateIST(d: Date | string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone: IST, ...opts }).format(new Date(d));
}

export function formatTimeIST(d: Date | string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(d)).replace(/\s?(am|pm)$/i, (m) => ' ' + m.trim().toLowerCase());
}

/** Whole years between date of birth and the given day. */
export function ageOn(dob: Date, on: Date = new Date()): number {
  let age = on.getUTCFullYear() - dob.getUTCFullYear();
  const m = on.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

/** Monday 00:00 India time of the week containing `d`, as a UTC Date. Used for the free plan's weekly topic allowance. */
export function weekStartIST(d: Date = new Date()): Date {
  const ist = new Date(d.getTime() + 330 * 60_000);
  const day = (ist.getUTCDay() + 6) % 7; // Monday = 0
  const monday = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - day);
  return new Date(monday - 330 * 60_000);
}

export function daysBetween(a: Date, b: Date): number {
  return Math.ceil((b.getTime() - a.getTime()) / 86_400_000);
}
