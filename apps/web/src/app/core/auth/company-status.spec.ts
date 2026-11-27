import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { isCompanySuspended } from './company-status';

const failure = (status: number, message: string) =>
  new HttpErrorResponse({ status, error: { statusCode: status, code: 'HTTP_ERROR', message } });

describe('isCompanySuspended', () => {
  it('recognises the 401 the API sends for a suspended company', () => {
    expect(isCompanySuspended(failure(401, 'The company is not active'))).toBe(true);
  });

  it('recognises the 403 sent on sign-in', () => {
    expect(isCompanySuspended(failure(403, 'This company is suspended'))).toBe(true);
  });

  it('does not treat wrong credentials or expired sessions as suspension', () => {
    expect(isCompanySuspended(failure(401, 'Invalid company, email or password'))).toBe(false);
    expect(isCompanySuspended(failure(401, 'Session expired'))).toBe(false);
    expect(isCompanySuspended(failure(403, 'You do not have permission'))).toBe(false);
  });

  it('ignores errors that are not HTTP responses', () => {
    expect(isCompanySuspended(new Error('The company is not active'))).toBe(false);
    expect(isCompanySuspended(new HttpErrorResponse({ status: 401 }))).toBe(false);
  });
});
