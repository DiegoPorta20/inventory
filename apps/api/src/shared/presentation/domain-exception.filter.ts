import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { DomainError } from '../domain/errors.js';
import { reportError } from '../infrastructure/monitoring/error-reporter.js';

const STATUS_BY_CODE: Record<string, number> = {
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  SERVICE_UNAVAILABLE: 503,
};

@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DomainExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request & { user?: { id: number; companyId: number } }>();

    if (exception instanceof DomainError) {
      const statusCode = STATUS_BY_CODE[exception.code] ?? 422;
      response.status(statusCode).json({
        statusCode,
        code: exception.code,
        message: exception.message,
        details: exception.details,
      });
      return;
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      response.status(statusCode).json({
        statusCode,
        code: statusCode === 429 ? 'TOO_MANY_REQUESTS' : 'HTTP_ERROR',
        message: exception.message,
      });
      return;
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    reportError(exception, {
      method: request.method,
      path: request.path,
      companyId: request.user?.companyId ?? null,
      userId: request.user?.id ?? null,
    });
    response.status(500).json({
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
  }
}
