import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface LogSink {
  log(message: string): void;
  warn(message: string): void;
}

type RequestWithUser = Request & { user?: { id: number; companyId: number } };

/**
 * Logs one line per request: id, method, path, status, duration, user and company. Cookies,
 * authorization, the query string and bodies are never read, because they carry session tokens,
 * passwords and personal data. The id is also sent back as `x-request-id` to correlate reports.
 */
export function requestLogger(sink: LogSink, now: () => number = Date.now) {
  return (request: RequestWithUser, response: Response, next: NextFunction): void => {
    const startedAt = now();
    const requestId = randomUUID();
    response.setHeader('x-request-id', requestId);
    response.on('finish', () => {
      const path = (request.originalUrl ?? request.url).split('?')[0];
      const status = response.statusCode;
      const who = request.user ? ` company=${request.user.companyId} user=${request.user.id}` : '';
      const line = `${requestId} ${request.method} ${path} ${status} ${now() - startedAt}ms${who}`;
      if (status >= 500) sink.warn(line);
      else sink.log(line);
    });
    next();
  };
}