export interface AuditLogEntry {
  id: number;
  userId: number | null;
  userName: string | null;
  /** Route that changed something, e.g. `PATCH /products/:id`. */
  action: string;
  entityType: string | null;
  entityId: number | null;
  summary: string | null;
  changes: Record<string, unknown> | null;
  ip: string | null;
  createdAt: Date;
}

export type NewAuditLog = Omit<AuditLogEntry, 'id' | 'createdAt'>;

/** What a use case adds to the entry the audit interceptor writes for the current request. */
export interface AuditNote {
  entityType?: string;
  entityId?: number | null;
  summary?: string;
  changes?: Record<string, unknown>;
}

export interface FieldChange {
  from: unknown;
  to: unknown;
}

const MAX_TEXT = 200;

const comparable = (value: unknown): unknown =>
  value instanceof Date ? value.toISOString() : value === undefined ? null : value;

const shorten = (value: unknown): unknown =>
  typeof value === 'string' && value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}…` : value;

/** Fields whose value differs between `before` and `after`; null when nothing changed. */
export function diffFields<T extends object>(
  before: T,
  after: T,
  fields: readonly (keyof T & string)[],
): Record<string, FieldChange> | null {
  const changes: Record<string, FieldChange> = {};
  for (const field of fields) {
    const from = comparable(before[field]);
    const to = comparable(after[field]);
    if (from !== to) changes[field] = { from: shorten(from), to: shorten(to) };
  }
  return Object.keys(changes).length > 0 ? changes : null;
}