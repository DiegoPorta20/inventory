import { MOVEMENT_REASON_LABELS, MOVEMENT_TYPE_LABELS } from '../../shared/models/labels';
import type { AuditLogEntry } from './audit.api';

type Describable = Pick<AuditLogEntry, 'action' | 'summary' | 'changes'>;

const CRUD_NOUNS: Record<string, string> = {
  products: 'un producto',
  categories: 'una categoría',
  'cost-centers': 'un centro de costo',
  suppliers: 'un proveedor',
  'equipment-models': 'un equipo',
  imports: 'una importación',
  warehouses: 'un almacén',
  users: 'un usuario',
};

const FIXED_ACTIONS: Record<string, string> = {
  'PATCH /products/bulk': 'Editó varios productos',
  'POST /products/import': 'Importó productos desde Excel',
  'POST /stock-movements': 'Registró un movimiento',
  'POST /stock-movements/transfer': 'Transfirió stock entre almacenes',
  'POST /imports/:id/status': 'Cambió el estado de una importación',
  'POST /imports/:id/receive': 'Recibió una importación',
  'POST /stock-counts': 'Creó un conteo físico',
  'PATCH /stock-counts/:id/items/:itemId': 'Registró una cantidad contada',
  'POST /stock-counts/:id/confirm-pending': 'Confirmó cantidades pendientes de un conteo',
  'POST /stock-counts/:id/complete': 'Completó un conteo físico',
  'POST /stock-counts/:id/cancel': 'Canceló un conteo físico',
  'POST /auth/change-password': 'Cambió su contraseña',
  'POST /auth/logout': 'Cerró sesión',
  'POST /internal/companies/:companyId/admins': 'Creó un administrador de la empresa',
};

const VERBS: Record<string, string> = { POST: 'Creó', PATCH: 'Editó', DELETE: 'Eliminó' };

const has = (changes: Describable['changes'], key: string): boolean =>
  changes !== null && Object.hasOwn(changes, key);

function describeUserUpdate(changes: Describable['changes']): string {
  const keys = Object.keys(changes ?? {});
  const reset = has(changes, 'password');
  const others = keys.filter((key) => key !== 'password');
  if (reset && others.length === 0) return 'Reinició la contraseña de un usuario';
  if (reset) return 'Editó un usuario y reinició su contraseña';
  if (others.length === 1 && others[0] === 'isActive') {
    const next = (changes?.['isActive'] as { to?: unknown } | undefined)?.to;
    if (next === true) return 'Activó un usuario';
    if (next === false) return 'Desactivó un usuario';
  }
  return 'Editó un usuario';
}

/** A short Spanish phrase for what the request did; the raw action when it is not known. */
export function describeAction(entry: Describable): string {
  const { action, changes } = entry;
  if (action === 'PUT /settings/pricing') {
    return has(changes, 'igvRate') ? 'Cambió el IGV' : 'Actualizó la configuración de precios';
  }
  if (action === 'PATCH /users/:id') return describeUserUpdate(changes);

  const fixed = FIXED_ACTIONS[action];
  if (fixed) return fixed;

  const match = /^(POST|PATCH|DELETE) \/([a-z-]+)(\/:id)?$/.exec(action);
  const noun = match?.[2] ? CRUD_NOUNS[match[2]] : undefined;
  const verb = match?.[1] ? VERBS[match[1]] : undefined;
  const isCreate = match?.[1] === 'POST' && !match[3];
  const isChange = match?.[1] !== 'POST' && Boolean(match?.[3]);
  if (noun && verb && (isCreate || isChange)) return `${verb} ${noun}`;

  return action;
}

const label = (table: Record<string, string>, key: string): string => table[key] ?? key;

/** The server's summary, translated when it follows a known English template. */
export function describeSummary(entry: Describable): string | null {
  const { summary } = entry;
  if (!summary) return null;

  const movement = /^(IN|OUT|ADJUSTMENT) (\d+(?:\.\d+)?) \((\w+)\)$/.exec(summary);
  if (movement?.[1] && movement[2] && movement[3]) {
    const type = label(MOVEMENT_TYPE_LABELS, movement[1]);
    return `${type} de ${movement[2]} · ${label(MOVEMENT_REASON_LABELS, movement[3])}`;
  }
  const transfer = /^Transfer of (\d+(?:\.\d+)?) \(warehouse (\d+) to (\d+)\)$/.exec(summary);
  if (transfer)
    return `Transferencia de ${transfer[1]} u. (almacén #${transfer[2]} → #${transfer[3]})`;

  const bulk = /^Bulk update of (\d+) products$/.exec(summary);
  if (bulk) return `${bulk[1]} productos`;

  if (summary === 'IGV rate changed') return null;
  if (summary === 'Password changed') return null;
  return summary;
}

/** Entity types that can appear in the log, for the filter. */
export const ENTITY_TYPE_LABELS: Record<string, string> = {
  products: 'Productos',
  'stock-movements': 'Movimientos',
  'stock-counts': 'Conteos',
  imports: 'Importaciones',
  categories: 'Categorías',
  'cost-centers': 'Centros de costo',
  suppliers: 'Proveedores',
  'equipment-models': 'Equipos',
  warehouses: 'Almacenes',
  users: 'Usuarios',
  settings: 'Configuración',
  auth: 'Sesión',
};

export const entityTypeLabel = (type: string | null): string =>
  type ? (ENTITY_TYPE_LABELS[type] ?? type) : '—';
