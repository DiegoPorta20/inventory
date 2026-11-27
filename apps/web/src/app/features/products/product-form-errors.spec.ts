import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { BARCODE_PATTERN, productFieldErrors } from './product-form-errors';

const failure = (status: number, body: Record<string, unknown>) =>
  new HttpErrorResponse({ status, error: { statusCode: status, ...body } });

describe('productFieldErrors', () => {
  it('puts a duplicate barcode on the barcode field', () => {
    const errors = productFieldErrors(
      failure(409, {
        code: 'CONFLICT',
        message: 'Barcode 7501 already belongs to another product',
      }),
    );
    expect(errors).toEqual({ barcode: 'Este código de barras ya pertenece a otro producto.' });
  });

  it('puts a duplicate code on the code field', () => {
    const errors = productFieldErrors(
      failure(409, { code: 'CONFLICT', message: 'Product code AB-1 already exists' }),
    );
    expect(errors).toEqual({ code: 'Ya existe un producto con este código.' });
  });

  it('translates the invalid barcode validation error', () => {
    const errors = productFieldErrors(
      failure(400, {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: [
          { path: 'barcode', message: 'Barcode cannot contain spaces or special characters' },
        ],
      }),
    );
    expect(errors['barcode']).toBe(
      'El código de barras no puede tener espacios ni caracteres especiales.',
    );
  });

  it('keeps other validation errors untouched', () => {
    const errors = productFieldErrors(
      failure(400, {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: [{ path: 'name', message: 'Required' }],
      }),
    );
    expect(errors).toEqual({ name: 'Required' });
  });
});

describe('BARCODE_PATTERN', () => {
  it('accepts printable characters and rejects spaces', () => {
    expect(BARCODE_PATTERN.test('7501031311309')).toBe(true);
    expect(BARCODE_PATTERN.test('AB-12/3')).toBe(true);
    expect(BARCODE_PATTERN.test('AB 12')).toBe(false);
    expect(BARCODE_PATTERN.test('ñandú')).toBe(false);
  });
});
