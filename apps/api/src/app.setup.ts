import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Logger } from '@nestjs/common';
import type { Env } from './config/env.js';
import { AuditTrail } from './modules/audit/application/audit-trail.js';
import { TenantContext } from './shared/infrastructure/tenant/tenant-context.js';
import { setupApiDocs } from './shared/presentation/api-docs.js';
import { requestLogger } from './shared/presentation/request-logger.js';

export const API_PREFIX = 'api';

export function setupApp(app: NestExpressApplication, env: Env): void {
  app.setGlobalPrefix(API_PREFIX);
  if (env.TRUST_PROXY > 0) app.set('trust proxy', env.TRUST_PROXY);
  app.use(cookieParser());
  // Opens the per-request store that the auth guard later fills with the company id.
  app.use(app.get(TenantContext).middleware());
  // Collects what use cases want recorded in the audit log for this request.
  app.use(app.get(AuditTrail).middleware());
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'style-src': ["'self'", "'unsafe-inline'"],
          'upgrade-insecure-requests': null,
        },
      },
    }),
  );
  app.enableShutdownHooks();
  if (env.NODE_ENV !== 'test') app.use(`/${API_PREFIX}`, requestLogger(new Logger('HTTP')));
  if (env.ENABLE_API_DOCS ?? env.NODE_ENV === 'development') setupApiDocs(app, API_PREFIX);
  serveWebApp(app, env);
}

function serveWebApp(app: NestExpressApplication, env: Env): void {
  const webDist =
    env.WEB_DIST_DIR ??
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist/browser');
  const indexFile = path.join(webDist, 'index.html');
  if (!existsSync(indexFile)) return;

  app.useStaticAssets(webDist, { index: false, maxAge: '1y', immutable: true });
  app.use((request: Request, response: Response, next: NextFunction) => {
    const isPage = request.method === 'GET' && !request.path.startsWith(`/${API_PREFIX}`);
    if (!isPage) return next();
    response.setHeader('Cache-Control', 'no-cache');
    response.sendFile(indexFile);
  });
}
