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
  'google_not_configured',
  'idempotency_conflict',
  'internal_error',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
