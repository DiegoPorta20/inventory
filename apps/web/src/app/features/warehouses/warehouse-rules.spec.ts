import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { errorMessage } from '../../core/http/api-utils';
import {
  RequestIdTracker,
  countWarehouseName,
  defaultWarehouseId,
  isInconclusive,
  movementDelta,
  movementErrorMessage,
  newClientRequestId,
  validateTransfer,
  warehouseErrorMessage,
  type TransferDraft,
} from './warehouse-rules';

const apiFailure = (status: number, code: string) =>
  new HttpErrorResponse({ status, error: { statusCode: status, code, message: 'x' } });

describe('newClientRequestId', () => {
  const ACCEPTED_BY_API = /^[A-Za-z0-9_-]{8,50}$/;

  it('produces ids the API accepts', () => {
    for (let i = 0; i < 20; i++) expect(newClientRequestId()).toMatch(ACCEPTED_BY_API);
  });

  it('strips dashes and caps the length at 50', () => {
    expect(newClientRequestId(() => 'aaaa-bbbb-cccc')).toBe('aaaabbbbcccc');
    expect(newClientRequestId(() => 'x'.repeat(80))).toHaveLength(50);
  });

  it('is different on every call', () => {
    expect(newClientRequestId()).not.toBe(newClientRequestId());
  });
});

describe('RequestIdTracker', () => {
  const sequence = () => {
    let n = 0;
    return () => `request-${++n}-padding`;
  };

  it('keeps the id while the outcome of the request is unknown', () => {
    const tracker = new RequestIdTracker(sequence());
    const first = tracker.current;
    tracker.failed(new HttpErrorResponse({ status: 0 }));
    tracker.failed(new HttpErrorResponse({ status: 503 }));
    expect(tracker.current).toBe(first);
  });

  it('issues a new id once the server rejected the request', () => {
    const tracker = new RequestIdTracker(sequence());
    const first = tracker.current;
    tracker.failed(apiFailure(422, 'INSUFFICIENT_STOCK'));
    expect(tracker.current).not.toBe(first);
  });

  it('classifies only connection and server failures as inconclusive', () => {
    expect(isInconclusive(new HttpErrorResponse({ status: 0 }))).toBe(true);
    expect(isInconclusive(new HttpErrorResponse({ status: 500 }))).toBe(true);
    expect(isInconclusive(new HttpErrorResponse({ status: 409 }))).toBe(false);
    expect(isInconclusive(new Error('boom'))).toBe(false);
  });
});

describe('defaultWarehouseId', () => {
  it('prefers the active default warehouse', () => {
    expect(
      defaultWarehouseId([
        { id: 1, isDefault: false, isActive: true },
        { id: 2, isDefault: true, isActive: true },
      ]),
    ).toBe(2);
  });

  it('skips inactive warehouses and handles an empty list', () => {
    expect(
      defaultWarehouseId([
        { id: 1, isDefault: true, isActive: false },
        { id: 3, isDefault: false, isActive: true },
      ]),
    ).toBe(3);
    expect(defaultWarehouseId([])).toBeNull();
  });
});

describe('movementDelta', () => {
  it('subtracts outputs and keeps the sign of entries and adjustments', () => {
    expect(movementDelta('OUT', 5)).toBe(-5);
    expect(movementDelta('IN', 5)).toBe(5);
    expect(movementDelta('ADJUSTMENT', -3)).toBe(-3);
  });
});

describe('validateTransfer', () => {
  const valid: TransferDraft = {
    productId: 10,
    fromWarehouseId: 1,
    toWarehouseId: 2,
    quantity: 4,
    available: 10,
  };

  it('accepts a complete transfer within the available units', () => {
    expect(validateTransfer(valid)).toEqual({});
    expect(validateTransfer({ ...valid, quantity: 10 })).toEqual({});
  });

  it('rejects the same warehouse as origin and destination', () => {
    expect(validateTransfer({ ...valid, toWarehouseId: 1 }).to).toBe(
      'El destino debe ser distinto del origen.',
    );
  });

  it('rejects a quantity above what the origin holds', () => {
    expect(validateTransfer({ ...valid, quantity: 11 }).quantity).toContain('solo tiene 10');
  });

  it('does not compare against the origin while its quantity is unknown', () => {
    expect(validateTransfer({ ...valid, available: null, quantity: 999 })).toEqual({});
  });

  it.each([null, 0, -2, 1.5])('rejects the invalid quantity %s', (quantity) => {
    expect(validateTransfer({ ...valid, quantity }).quantity).toBe(
      'Ingresa una cantidad entera mayor que cero.',
    );
  });

  it('asks for the missing product and warehouses', () => {
    const errors = validateTransfer({
      productId: null,
      fromWarehouseId: null,
      toWarehouseId: null,
      quantity: 1,
      available: null,
    });
    expect(Object.keys(errors).sort()).toEqual(['from', 'product', 'to']);
  });
});

describe('error messages', () => {
  it('translates the warehouse error codes', () => {
    expect(errorMessage(apiFailure(422, 'WAREHOUSE_HAS_STOCK'))).toContain('aún tiene stock');
    expect(errorMessage(apiFailure(422, 'DEFAULT_WAREHOUSE'))).toContain('predeterminado');
    expect(errorMessage(apiFailure(422, 'WAREHOUSE_INACTIVE'))).toContain('desactivado');
    expect(errorMessage(apiFailure(422, 'SAME_WAREHOUSE'))).toContain('distintos');
  });

  it('names the chosen warehouse on insufficient stock only when there are several', () => {
    const error = apiFailure(422, 'INSUFFICIENT_STOCK');
    expect(movementErrorMessage(error, true)).toBe(
      'El almacén elegido no tiene stock suficiente para esta salida.',
    );
    expect(movementErrorMessage(error, false)).toBe(errorMessage(error));
  });

  it('leaves other movement errors untouched', () => {
    const error = apiFailure(422, 'INVALID_MOVEMENT_REASON');
    expect(movementErrorMessage(error, true)).toBe(errorMessage(error));
  });

  it('explains a duplicate warehouse name', () => {
    expect(warehouseErrorMessage(apiFailure(409, 'CONFLICT'))).toBe(
      'Ya existe un almacén con ese nombre.',
    );
    expect(warehouseErrorMessage(apiFailure(422, 'DEFAULT_WAREHOUSE'))).toBe(
      errorMessage(apiFailure(422, 'DEFAULT_WAREHOUSE')),
    );
  });
});

describe('countWarehouseName', () => {
  it('falls back to the default warehouse for counts made before warehouses existed', () => {
    expect(countWarehouseName('Anexo', 'Principal')).toBe('Anexo');
    expect(countWarehouseName(null, 'Central')).toBe('Central');
    expect(countWarehouseName(undefined, null)).toBe('Principal');
  });
});
