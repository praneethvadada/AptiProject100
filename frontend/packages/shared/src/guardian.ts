// Asking a parent or guardian, for learners under 18 (wireframes J4 to J6). What the API sends, and how it is said.

/** `GET /v1/guardian/request`: the learner's side. `none`: nothing has been sent yet. */
export type GuardianRequest = {
  state: 'not_needed' | 'none' | 'pending' | 'expired' | 'granted' | 'declined' | 'withdrawn';
  onboarded: boolean; days: number; guardianMobileMasked: string | null; requestedAt: string | null; expiresAt: string | null; respondedAt: string | null;
};

/** `GET /v1/guardian/consent/:token`: the guardian's side. */
export type GuardianConsentView = {
  status: 'pending' | 'expired' | 'granted' | 'declined' | 'withdrawn';
  learnerName: string; context: string; institution: string | null; guardianMobileMasked: string; days: number;
};

export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] || 'the learner';

/** What the guardian is told before agreeing. Only what the app really does. */
export function consentPoints(v: Pick<GuardianConsentView, 'learnerName' | 'institution'>): { title: string; text: string }[] {
  const n = firstNameOf(v.learnerName);
  return [
    { title: 'What we keep', text: `${n}’s answers, topic progress and test results.` },
    { title: 'Why', text: 'To build a learning plan and show progress.' },
    { title: 'Who sees it', text: v.institution ? `${n}, and the trainers and programme administrators at ${v.institution} while the place is active.` : `${n}, and the programme’s administrators.` },
    { title: 'How long', text: 'While the account is active. You can ask us to delete it.' },
    { title: 'Your choice', text: 'You can withdraw at any time by opening this link again.' },
  ];
}
