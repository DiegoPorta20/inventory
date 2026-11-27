import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60),
  JWT_REFRESH_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(7 * 24 * 60 * 60),
  COOKIE_SECURE: z.stringbool().default(false),
  RUN_MIGRATIONS: z.stringbool().default(false),
  WEB_DIST_DIR: z.string().optional(),
  /** Number of reverse proxies in front of the API (1 behind Caddy/nginx); needed for real client IPs. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** "json" writes one JSON object per line (for log collectors); "text" is human readable. */
  LOG_FORMAT: z.enum(['json', 'text']).optional(),
  /** Errors are sent to Sentry only when this is set. */
  SENTRY_DSN: z.string().url().optional(),
  SENTRY_ENVIRONMENT: z.string().optional(),
  /** Serves OpenAPI docs at /api/docs. Off in production unless enabled. */
  ENABLE_API_DOCS: z.stringbool().optional(),
  SEED_ADMIN_EMAIL: z.string().email().default('admin@inventory.local'),
  SEED_ADMIN_PASSWORD: z.string().min(8).default('ChangeMe123!'),
  SEED_ADMIN_NAME: z.string().min(1).default('Administrator'),
  SEED_COMPANY_ID: z.coerce.number().int().positive().default(1),
  CONFIG_SERVICE_URL: z.string().url(),
  CONFIG_SERVICE_KEY: z.string().min(32),
  INTERNAL_API_KEY: z.string().min(32),
});

export type Env = z.infer<typeof envSchema>;

export const ENV = Symbol('ENV');

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}

export function loadDotEnvFile(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
  ];
  const found = candidates.find((file) => existsSync(file));
  if (found) process.loadEnvFile(found);
}
