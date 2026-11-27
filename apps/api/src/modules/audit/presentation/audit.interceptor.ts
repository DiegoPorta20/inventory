import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { mergeMap, type Observable } from 'rxjs';
import type { AuthenticatedUser } from '../../../shared/domain/auth.js';
import { AuditTrail } from '../application/audit-trail.js';
import { AuditLogRepository } from '../application/ports/audit-log.repository.js';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const API_PREFIX = /^\/?api/;

/**
 * Writes one audit row per successful write request of a signed-in user. Request bodies are never
 * stored (they carry passwords); use cases add what is worth keeping through `AuditTrail.note`.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly trail: AuditTrail,
    private readonly logs: AuditLogRepository,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    if (!WRITE_METHODS.has(request.method)) return next.handle();

    return next.handle().pipe(
      mergeMap(async (result: unknown) => {
        await this.write(request);
        return result;
      }),
    );
  }

  private async write(request: Request & { user?: AuthenticatedUser }): Promise<void> {
    const user = request.user;
    if (!user) return;
    try {
      const route = String(request.route?.path ?? request.path).replace(API_PREFIX, '');
      const [entityType] = route.split('/').filter(Boolean);
      const idParam = Number(request.params['id']);
      const note = this.trail.current();
      await this.logs.create({
        userId: user.id,
        userName: user.name,
        action: `${request.method} ${route}`.slice(0, 120),
        entityType: note.entityType ?? entityType ?? null,
        entityId: note.entityId ?? (Number.isInteger(idParam) && idParam > 0 ? idParam : null),
        summary: note.summary?.slice(0, 255) ?? null,
        changes: note.changes ?? null,
        ip: request.ip?.slice(0, 64) ?? null,
      });
    } catch (error) {
      // Auditing must never turn a successful change into an error for the user.
      this.logger.error(`Could not write the audit log: ${String(error)}`);
    }
  }
}