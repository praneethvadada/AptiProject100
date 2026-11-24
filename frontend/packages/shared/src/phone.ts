/** Indian mobile numbers: 10 digits starting 6-9. Accepts spaces, dashes and a +91 or 0 prefix. */
export function normaliseMobile(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, '');
  const m = digits.match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  return m ? `+91${m[1]}` : null;
}

/** "+919848012345" -> "98480 •• 345" (what learners see on screen) */
export function maskMobile(e164: string): string {
  const d = e164.replace(/^\+91/, '');
  return `${d.slice(0, 5)} •• ${d.slice(7)}`;
}

export function normaliseEmail(input: string): string | null {
  const e = input.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
}

/** "ananya.rao@gmail.com" -> "an••••@gmail.com" */
export function maskEmail(email: string): string {
  const [user = '', domain = ''] = email.split('@');
  return `${user.slice(0, 2)}••••@${domain}`;
}

/** Join codes are shown and typed as NEB-VJA-27B. We forgive case and spaces; the server also matches codes typed without dashes. */
export function normaliseJoinCode(input: string): string {
  return input.toUpperCase().trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-');
}

/** Letters and digits only, used to match a code however it was typed. */
export function joinCodeKey(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
