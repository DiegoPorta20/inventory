import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditTrail } from './application/audit-trail.js';
import { AuditLogRepository } from './application/ports/audit-log.repository.js';
import { ListAuditLogs } from './application/use-cases/list-audit-logs.js';
import { DrizzleAuditLogRepository } from './infrastructure/drizzle-audit-log.repository.js';
import { AuditController } from './presentation/audit.controller.js';
import { AuditInterceptor } from './presentation/audit.interceptor.js';

/** Global so any use case can add detail to the audit entry through `AuditTrail`. */
@Global()
@Module({
  controllers: [AuditController],
  providers: [
    AuditTrail,
    ListAuditLogs,
    { provide: AuditLogRepository, useClass: DrizzleAuditLogRepository },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
  exports: [AuditTrail],
})
export class AuditModule {}