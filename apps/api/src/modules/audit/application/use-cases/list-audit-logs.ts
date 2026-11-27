import { Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../../shared/application/page.js';
import type { AuditLogEntry } from '../../domain/audit-log.js';
import { AuditLogRepository, type AuditLogFilters } from '../ports/audit-log.repository.js';

@Injectable()
export class ListAuditLogs {
  constructor(private readonly logs: AuditLogRepository) {}

  execute(filters: AuditLogFilters, page: PageRequest): Promise<Page<AuditLogEntry>> {
    return this.logs.search(filters, page);
  }
}