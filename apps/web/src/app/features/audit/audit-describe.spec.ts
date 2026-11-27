import { describe, expect, it } from 'vitest';
import { changeRows, formatChangeValue } from './audit-changes';
import { describeAction, describeSummary, entityTypeLabel } from './audit-describe';

const entry = (
  action: string,
  changes: Record<string, unknown> | null = null,
  summary: string | null = null,
) => ({ action, changes, summary });

describe('describeAction', () => {
  it.each([
    ['POST /products', 'Creó un producto'],
    ['PATCH /products/:id', 'Editó un producto'],
    ['DELETE /products/:id', 'Eliminó un producto'],
    ['PATCH /products/bulk', 'Editó varios productos'],
    ['POST /products/import', 'Importó productos desde Excel'],
    ['POST /stock-movements', 'Registró un movimiento'],
    ['POST /stock-movements/transfer', 'Transfirió stock entre almacenes'],
    ['POST /imports', 'Creó una importación'],
    ['POST /imports/:id/receive', 'Recibió una importación'],
    ['POST /categories', 'Creó una categoría'],
    ['DELETE /suppliers/:id', 'Eliminó un proveedor'],
    ['POST /warehouses', 'Creó un almacén'],
    ['PATCH /warehouses/:id', 'Editó un almacén'],
    ['POST /users', 'Creó un usuario'],
    ['POST /stock-counts/:id/complete', 'Completó un conteo físico'],
    ['POST /auth/change-password', 'Cambió su contraseña'],
  ])('describes %s', (action, text) => {
    expect(describeAction(entry(action))).toBe(text);
  });

  it('tells an IGV change apart from other pricing updates', () => {
    expect(
      describeAction(entry('PUT /settings/pricing', { igvRate: { from: 0.18, to: 0.1 } })),
    ).toBe('Cambió el IGV');
    expect(describeAction(entry('PUT /settings/pricing'))).toBe(
      'Actualizó la configuración de precios',
    );
  });

  it('describes user updates by what changed', () => {
    expect(describeAction(entry('PATCH /users/:id', { password: 'reset' }))).toBe(
      'Reinició la contraseña de un usuario',
    );
    expect(
      describeAction(
        entry('PATCH /users/:id', { name: { from: 'A', to: 'B' }, password: 'reset' }),
      ),
    ).toBe('Editó un usuario y reinició su contraseña');
    expect(describeAction(entry('PATCH /users/:id', { isActive: { from: true, to: false } }))).toBe(
      'Desactivó un usuario',
    );
    expect(describeAction(entry('PATCH /users/:id', { isActive: { from: false, to: true } }))).toBe(
      'Activó un usuario',
    );
    expect(
      describeAction(entry('PATCH /users/:id', { role: { from: 'PERSONAL', to: 'ADMIN' } })),
    ).toBe('Editó un usuario');
  });

  it('falls back to the raw action when it is unknown', () => {
    expect(describeAction(entry('POST /something/new'))).toBe('POST /something/new');
    expect(describeAction(entry('DELETE /products'))).toBe('DELETE /products');
  });
});

describe('describeSummary', () => {
  it('translates movement and transfer summaries', () => {
    expect(describeSummary(entry('POST /stock-movements', null, 'IN 5 (SALE)'))).toBe(
      'Entrada de 5 · Venta',
    );
    expect(
      describeSummary(
        entry('POST /stock-movements/transfer', null, 'Transfer of 3 (warehouse 1 to 2)'),
      ),
    ).toBe('Transferencia de 3 u. (almacén #1 → #2)');
  });

  it('keeps data summaries and drops system sentences', () => {
    expect(describeSummary(entry('POST /products', null, 'AB-1 — Filtro'))).toBe('AB-1 — Filtro');
    expect(describeSummary(entry('PUT /settings/pricing', null, 'IGV rate changed'))).toBeNull();
    expect(describeSummary(entry('POST /products', null, null))).toBeNull();
  });
});

describe('entityTypeLabel', () => {
  it('translates known types and keeps unknown ones', () => {
    expect(entityTypeLabel('products')).toBe('Productos');
    expect(entityTypeLabel('widgets')).toBe('widgets');
    expect(entityTypeLabel(null)).toBe('—');
  });
});

describe('formatChangeValue', () => {
  it('formats money in soles', () => {
    expect(formatChangeValue('pricePen', 99.5)).toBe('S/ 99.50');
    expect(formatChangeValue('costPen', 12.3456)).toBe('S/ 12.3456');
    expect(formatChangeValue('pricePen', null)).toBe('—');
  });

  it('formats booleans, units, roles and the IGV rate', () => {
    expect(formatChangeValue('isActive', true)).toBe('Sí');
    expect(formatChangeValue('isConsignment', false)).toBe('No');
    expect(formatChangeValue('unit', 'PCS')).toBe('Pzas.');
    expect(formatChangeValue('role', 'ADMIN')).not.toBe('ADMIN');
    expect(formatChangeValue('igvRate', 0.18)).toBe('18 %');
  });

  it('formats references, counts and password resets', () => {
    expect(formatChangeValue('categoryId', 4)).toBe('#4');
    expect(formatChangeValue('categoryId', null)).toBe('Sin categoría');
    expect(formatChangeValue('productIds', [1, 2, 3])).toBe('3 productos');
    expect(formatChangeValue('password', 'reset')).toBe('Reiniciada');
    expect(formatChangeValue('minStock', 1500)).toMatch(/^1\D?500$/);
  });
});

describe('changeRows', () => {
  it('builds before and after rows with Spanish field names', () => {
    const rows = changeRows({
      pricePen: { from: null, to: 99.5 },
      minStock: { from: 2, to: 7 },
      isActive: { from: true, to: false },
    });
    expect(rows).toEqual([
      { field: 'pricePen', label: 'Precio de venta (S/ sin IGV)', from: '—', to: 'S/ 99.50' },
      { field: 'minStock', label: 'Stock mínimo', from: '2', to: '7' },
      { field: 'isActive', label: 'Activo', from: 'Sí', to: 'No' },
    ]);
  });

  it('keeps single values that are not a before/after pair', () => {
    expect(changeRows({ password: 'reset' })).toEqual([
      { field: 'password', label: 'Contraseña', from: null, to: 'Reiniciada' },
    ]);
  });

  it('keeps unknown fields under their raw name', () => {
    expect(changeRows({ nickname: { from: 'a', to: 'b' } })[0]).toMatchObject({
      label: 'nickname',
      from: 'a',
      to: 'b',
    });
  });

  it('returns nothing when there are no changes', () => {
    expect(changeRows(null)).toEqual([]);
    expect(changeRows({})).toEqual([]);
  });
});
