import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { errorMessage } from './api-utils';
import { planLimitMessage, productUsageLabel } from './plan-limits';

const limitError = (code: string, details: Record<string, unknown>) =>
  new HttpErrorResponse({
    status: 422,
    error: { statusCode: 422, code, message: 'The company reached its limit', details },
  });

describe('planLimitMessage', () => {
  it('mentions the product limit from the error details', () => {
    const text = planLimitMessage('PRODUCT_LIMIT_REACHED', { maxProducts: 500 });
    expect(text).toContain('Tu plan permite hasta 500 productos');
  });

  it('uses the singular for one product', () => {
    expect(planLimitMessage('PRODUCT_LIMIT_REACHED', { maxProducts: 1 })).toContain(
      'hasta 1 producto.',
    );
  });

  it('mentions the user limit from the error details', () => {
    const text = planLimitMessage('USER_LIMIT_REACHED', { maxUsers: 3 });
    expect(text).toContain('Tu plan permite hasta 3 usuarios activos');
  });

  it('still answers when the details are missing', () => {
    expect(planLimitMessage('PRODUCT_LIMIT_REACHED', undefined)).toContain('Tu plan permite');
    expect(planLimitMessage('USER_LIMIT_REACHED', [])).toContain('Tu plan permite');
  });

  it('ignores other codes', () => {
    expect(planLimitMessage('CONFLICT', {})).toBeNull();
    expect(planLimitMessage(undefined, {})).toBeNull();
  });
});

describe('errorMessage with plan limits', () => {
  it('maps PRODUCT_LIMIT_REACHED instead of showing the English API message', () => {
    const text = errorMessage(limitError('PRODUCT_LIMIT_REACHED', { maxProducts: 500 }));
    expect(text).toContain('hasta 500 productos');
    expect(text).not.toContain('The company');
  });

  it('maps USER_LIMIT_REACHED', () => {
    expect(errorMessage(limitError('USER_LIMIT_REACHED', { maxUsers: 5 }))).toContain(
      'hasta 5 usuarios activos',
    );
  });
});

describe('productUsageLabel', () => {
  it('formats usage against the limit', () => {
    expect(productUsageLabel(120, 500)).toBe('120 de 500 productos');
  });
});
