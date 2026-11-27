import { HttpErrorResponse } from '@angular/common/http';

export const SUSPENDED_MESSAGE =
  'Tu empresa está suspendida. Comunícate con el administrador del servicio.';

/**
 * The API reports a suspended company as 401 "The company is not active" on any request and as
 * 403 "This company is suspended" on sign-in. Neither carries a dedicated error code.
 */
export function isCompanySuspended(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse)) return false;
  const body: unknown = error.error;
  const message =
    typeof body === 'object' && body !== null && 'message' in body
      ? String((body as { message: unknown }).message)
      : '';
  if (error.status === 401) return /company is not active/i.test(message);
  if (error.status === 403) return /company is suspended/i.test(message);
  return false;
}
