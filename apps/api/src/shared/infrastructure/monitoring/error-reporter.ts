import * as Sentry from '@sentry/node';
import type { Env } from '../../../config/env.js';

let enabled = false;

/** Starts error reporting when `SENTRY_DSN` is set; otherwise reporting stays a no-op. */
export function initErrorReporting(env: Env): void {
  if (!env.SENTRY_DSN) return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
  });
  enabled = true;
}

/** Reports an unexpected (5xx) error with the request that caused it, never its body. */
export function reportError(error: unknown, context: Record<string, string | number | null>): void {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    scope.setContext('request', context);
    Sentry.captureException(error);
  });
}