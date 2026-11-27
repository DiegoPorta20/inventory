import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { findScannedProductId } from './scan-lookup';

describe('findScannedProductId', () => {
  it('resolves the product that matches the scanned code', async () => {
    const lookup = vi.fn(() => of({ id: 42 }));
    expect(await firstValueFrom(findScannedProductId(' 7501031311309 ', lookup))).toBe(42);
    expect(lookup).toHaveBeenCalledWith('7501031311309');
  });

  it('answers null on 404 so the list is filtered instead', async () => {
    const notFound = new HttpErrorResponse({ status: 404 });
    const lookup = () => throwError(() => notFound);
    expect(await firstValueFrom(findScannedProductId('nope', lookup))).toBeNull();
  });

  it('answers null on any other failure', async () => {
    const lookup = () => throwError(() => new HttpErrorResponse({ status: 0 }));
    expect(await firstValueFrom(findScannedProductId('x', lookup))).toBeNull();
  });

  it('does not call the API for an empty value', async () => {
    const lookup = vi.fn(() => of({ id: 1 }));
    expect(await firstValueFrom(findScannedProductId('   ', lookup))).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
  });
});
