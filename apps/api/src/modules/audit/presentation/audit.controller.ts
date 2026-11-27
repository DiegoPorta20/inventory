import { Controller, Get, Query } from '@nestjs/common';
import { Role } from '../../../shared/domain/auth.js';
import { RequireModule, Roles } from '../../../shared/presentation/decorators.js';
import { ZodValidationPipe } from '../../../shared/presentation/zod-validation.pipe.js';
import { ListAuditLogs } from '../application/use-cases/list-audit-logs.js';
import { listAuditLogsSchema, type ListAuditLogsQuery } from './audit.schemas.js';

@Controller('audit-logs')
@Roles(Role.ADMIN)
@RequireModule('audit')
export class AuditController {
  constructor(private readonly listAuditLogs: ListAuditLogs) {}

  @Get()
  list(@Query(new ZodValidationPipe(listAuditLogsSchema)) query: ListAuditLogsQuery) {
    const { page, pageSize, ...filters } = query;
    return this.listAuditLogs.execute(filters, { page, pageSize });
  }
}