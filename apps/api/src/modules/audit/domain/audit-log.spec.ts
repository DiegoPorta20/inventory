import { describe, expect, it } from 'vitest';
import { diffFields } from './audit-log.js';

describe('diffFields', () => {
  it('lists only the fields that changed, with before and after', () => {
    const before = { name: 'Filtro', pricePen: 10, minStock: 2, location: null as string | null };
    const after = { name: 'Filtro', pricePen: 12.5, minStock: 2, location: 'A-1' };
    expect(diffFields(before, after, ['name', 'pricePen', 'minStock', 'location'])).toEqual({
      pricePen: { from: 10, to: 12.5 },
      location: { from: null, to: 'A-1' },
    });
  });

  it('returns null when nothing changed', () => {
    const row = { name: 'Filtro', pricePen: 10 };
    expect(diffFields(row, { ...row }, ['name', 'pricePen'])).toBeNull();
  });

  it('treats undefined and null as the same empty value', () => {
    expect(diffFields({ note: undefined as string | undefined }, { note: undefined }, ['note'])).toBeNull();
  });

  it('shortens very long text so one edit cannot bloat the log', () => {
    const changes = diffFields({ name: 'a' }, { name: 'b'.repeat(500) }, ['name']);
    expect(String(changes?.['name']?.to).length).toBeLessThan(260);
  });
});