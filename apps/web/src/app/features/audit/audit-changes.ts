import { ROLE_LABELS, UNIT_LABELS } from '../../shared/models/labels';
import { formatPen } from '../../shared/pipes/format.pipes';

export interface ChangeRow {
  field: string;
  label: string;
  /** Null when the log stored only the new value (no before/after pair). */
  from: string | null;
  to: string;
}

const FIELD_LABELS: Record<string, string> = {
  code: 'Código',
  barcode: 'Código de barras',
  name: 'Nombre',
  categoryId: 'Categoría',
  costCenterId: 'Centro de costo',
  unit: 'Unidad',
  minStock: 'Stock mínimo',
  reorderQuantity: 'Cantidad de reposición',
  location: 'Ubicación',
  costPen: 'Costo (S/ sin IGV)',
  pricePen: 'Precio de venta (S/ sin IGV)',
  wholesalePricePen: 'Precio por mayor (S/ sin IGV)',
  wholesaleMinQty: 'Cantidad mínima por mayor',
  isConsignment: 'Consignación',
  isActive: 'Activo',
  igvRate: 'IGV',
  role: 'Rol',
  password: 'Contraseña',
  productIds: 'Productos afectados',
};

const MONEY_FIELDS = new Set(['costPen', 'pricePen', 'wholesalePricePen']);
const REFERENCE_FIELDS: Record<string, string> = {
  categoryId: 'Sin categoría',
  costCenterId: 'Sin centro de costo',
};

export const fieldLabel = (field: string): string => FIELD_LABELS[field] ?? field;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isDiff = (value: unknown): value is { from: unknown; to: unknown } =>
  isRecord(value) && 'from' in value && 'to' in value;

/** One human-readable value for a field of the audit log (money in soles, booleans as Sí/No). */
export function formatChangeValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return REFERENCE_FIELDS[field] ?? '—';
  }
  if (field === 'password') return value === 'reset' ? 'Reiniciada' : '••••••';
  if (field === 'productIds' && Array.isArray(value)) {
    return value.length === 1 ? '1 producto' : `${value.length} productos`;
  }
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (typeof value === 'number') {
    if (MONEY_FIELDS.has(field)) return formatPen(value, true);
    if (field === 'igvRate') return `${Number((value * 100).toFixed(2))} %`;
    if (field in REFERENCE_FIELDS) return `#${value}`;
    return new Intl.NumberFormat('es-PE', { maximumFractionDigits: 4 }).format(value);
  }
  if (typeof value === 'string') {
    if (field === 'unit') return (UNIT_LABELS as Record<string, string>)[value] ?? value;
    if (field === 'role') return ROLE_LABELS[value] ?? value;
    return value;
  }
  return JSON.stringify(value);
}

/** Rows for the expanded audit entry; empty when the entry has no field-level data. */
export function changeRows(changes: Record<string, unknown> | null): ChangeRow[] {
  if (!changes) return [];
  return Object.entries(changes).map(([field, value]) =>
    isDiff(value)
      ? {
          field,
          label: fieldLabel(field),
          from: formatChangeValue(field, value.from),
          to: formatChangeValue(field, value.to),
        }
      : { field, label: fieldLabel(field), from: null, to: formatChangeValue(field, value) },
  );
}
