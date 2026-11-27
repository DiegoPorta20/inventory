import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, like, lt, or, type SQL } from 'drizzle-orm';
import { offsetOf, toPage, type Page, type PageRequest } from '../../../shared/application/page.js';
import { startOfBusinessDay, startOfNextBusinessDay } from '../../../shared/domain/time.js';
import { DatabaseService } from '../../../shared/infrastructure/database/database.service.js';
import { auditLogs } from '../../../shared/infrastructure/database/schema.js';
import { TenantContext } from '../../../shared/infrastructure/tenant/tenant-context.js';
import {
  AuditLogRepository,
  type AuditLogFilters,
} from '../application/ports/audit-log.repository.js';
import type { AuditLogEntry, NewAuditLog } from '../domain/audit-log.js';

const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class DrizzleAuditLogRepository extends AuditLogRepository {
  constructor(
    private readonly database: DatabaseService,
    private readonly tenant: TenantContext,
  ) {
    super();
  }

  async create(entry: NewAuditLog): Promise<void> {
    await this.database.db.insert(auditLogs).values({ ...entry, companyId: this.tenant.companyId });
  }

  async search(filters: AuditLogFilters, page: PageRequest): Promise<Page<AuditLogEntry>> {
    const conditions: SQL[] = [eq(auditLogs.companyId, this.tenant.companyId)];
    if (filters.userId) conditions.push(eq(auditLogs.userId, filters.userId));
    if (filters.entityType) conditions.push(eq(auditLogs.entityType, filters.entityType));
    if (filters.entityId) conditions.push(eq(auditLogs.entityId, filters.entityId));
    if (filters.from) conditions.push(gte(auditLogs.createdAt, startOfBusinessDay(filters.from)));
    if (filters.to) conditions.push(lt(auditLogs.createdAt, startOfNextBusinessDay(filters.to)));
    for (const word of (filters.search ?? '').split(/\s+/).filter(Boolean)) {
      const term = `%${escapeLike(word)}%`;
      const match = or(
        like(auditLogs.summary, term),
        like(auditLogs.action, term),
        like(auditLogs.userName, term),
      );
      if (match) conditions.push(match);
    }
    const where = and(...conditions);

    const rows = await this.database.db
      .select()
      .from(auditLogs)
      .where(where)
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(page.pageSize)
      .offset(offsetOf(page));
    const [totals] = await this.database.db
      .select({ value: count() })
      .from(auditLogs)
      .where(where);
    return toPage(
      rows.map(({ companyId: _companyId, ...row }) => row),
      Number(totals?.value ?? 0),
      page,
    );
  }
}