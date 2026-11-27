/**
 * Every API error has one shape. `message` is written for the learner and can be shown as it is.
 * `error` is a stable code the web app uses to pick the right screen state.
 */
export interface ApiError {
  error: ErrorCode;
  message: string;
  request_id?: string;
  details?: Record<string, unknown>;
}

export const ERROR_CODES = [
  'validation_failed',
  'unauthenticated',
  'session_expired',
  'forbidden',
  'not_found',
  'rate_limited',
  'otp_resend_too_soon',
  'otp_limit_reached',
  'otp_wrong_code',
  'otp_expired',
  'otp_locked',
  'account_deactivated',
  'join_code_not_found',
  'join_code_ended',
  'seat_pool_full',
  'already_joined',
  'not_eligible',
  'weekly_topic_limit',
  'lesson_in_preparation',
  'guardian_consent_required',
  'consent_withdrawn',
  // asking a guardian
  'consent_link_not_found',
  'consent_not_pending',
  'consent_expired',
  'consent_already_answered',
  'consent_already_given',
  'consent_not_given',
  'adult_confirmation_required',
  'code_required',
  'guardian_wait',
  'guardian_limit',
  'google_not_configured',
  'idempotency_conflict',
  // practice (R-11)
  'topic_not_found',
  'topic_locked',
  'no_questions',
  'session_not_found',
  'session_completed',
  'already_answered',
  'not_in_session',
  'not_an_option',
  'nothing_answered',
  'not_finished',
  'progress_unavailable',
  // review, mistake book and remedial lessons (R-12, R-13)
  'nothing_due',
  'remedial_not_found',
  // baseline test (R-06)
  'test_not_started',
  'test_not_ready',
  'other_device',
  'part_not_ready',
  'part_not_found',
  // live classroom (R-22)
  'code_not_found',
  'session_full',
  'session_ended',
  'other_batch',
  'students_only',
  'not_joined',
  'voting_closed',
  'not_an_option',
  // tests made by staff (R-18)
  'test_not_found',
  'not_open_yet',
  'window_closed',
  'not_enough_questions',
  'solutions_not_open',
  'no_attempts_left',
  // placement and plan (R-07)
  'baseline_not_finished',
  'upstream_unavailable',
  // speed drills (R-14)
  'drill_not_found',
  // reporting a problem (RA-04)
  'report_failed',
  'internal_error',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
