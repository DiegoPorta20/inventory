import type { Page, PageRequest } from '../../../../shared/application/page.js';
import type { AuditLogEntry, NewAuditLog } from '../../domain/audit-log.js';

export interface AuditLogFilters {
  userId?: number;
  entityType?: string;
  entityId?: number;
  from?: string;
  to?: string;
  search?: string;
}

export abstract class AuditLogRepository {
  abstract create(entry: NewAuditLog): Promise<void>;
  abstract search(filters: AuditLogFilters, page: PageRequest): Promise<Page<AuditLogEntry>>;
}