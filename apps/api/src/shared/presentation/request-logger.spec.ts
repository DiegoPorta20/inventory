import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import { requestLogger } from './request-logger.js';

function run(request: Partial<Request> & { user?: { id: number; companyId: number } }, status: number) {
  const lines: string[] = [];
  const headers = new Map<string, string>();
  const response = Object.assign(new EventEmitter(), {
    statusCode: status,
    setHeader: (name: string, value: string) => headers.set(name, value),
  }) as unknown as Response;
  let clock = 1_000;
  requestLogger(
    { log: (line) => lines.push(line), warn: (line) => lines.push(`WARN ${line}`) },
    () => (clock += 25),
  )(request as Request, response, () => undefined);
  response.emit('finish');
  return { lines, headers };
}

describe('requestLogger', () => {
  it('logs method, path, status, duration, company and user, and sends a request id', () => {
    const { lines, headers } = run(
      { method: 'POST', originalUrl: '/api/products', user: { id: 4, companyId: 9 } },
      201,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/POST \/api\/products 201 25ms company=9 user=4$/);
    expect(lines[0]).toContain(headers.get('x-request-id'));
  });

  it('never logs the query string, cookies or headers', () => {
    const { lines } = run(
      {
        method: 'GET',
        originalUrl: '/api/products?search=secret-term',
        headers: { cookie: 'access_token=abc', authorization: 'Bearer abc' },
      },
      200,
    );
    expect(lines[0]).not.toMatch(/secret-term|access_token|Bearer/);
  });

  it('flags server errors as warnings', () => {
    expect(run({ method: 'GET', originalUrl: '/api/x' }, 500).lines[0]).toMatch(/^WARN /);
  });
});