import { describe, expect, it } from 'vitest';
import { normalizeBarcode } from './product.js';

describe('normalizeBarcode', () => {
  it('removes spaces so a scanner and a keyboard give the same value', () => {
    expect(normalizeBarcode(' 775 000 000 0024 ')).toBe('7750000000024');
  });

  it('treats blank input as no barcode', () => {
    expect(normalizeBarcode('   ')).toBeNull();
    expect(normalizeBarcode(null)).toBeNull();
    expect(normalizeBarcode(undefined)).toBeNull();
  });
});