import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { setupApp } from '../../src/app.setup.js';
import { loadEnv } from '../../src/config/env.js';
import { CompanyDirectory } from '../../src/modules/company-directory/application/ports/company-directory.js';
import type { CompanyProfile } from '../../src/modules/company-directory/domain/company-profile.js';
import { ensureAdmin } from '../../src/scripts/seed-data.js';
import { ALL_MODULES } from '../../src/shared/domain/permissions.js';
import { DatabaseService } from '../../src/shared/infrastructure/database/database.service.js';

export const PASSWORD = 'Passw0rd!test';

export function aCompany(
  id: number,
  slug: string,
  overrides: Partial<CompanyProfile> = {},
): CompanyProfile {
  return {
    id,
    slug,
    name: `Company ${slug}`,
    status: 'ACTIVE',
    config: {
      branding: {
        appName: slug,
        tagline: null,
        logoUrl: null,
        faviconUrl: null,
        primaryColor: '#273f85',
        accentColor: null,
        palette: { primary: {}, accent: {} },
      },
      modules: [...ALL_MODULES],
      permissions: { PERSONAL: [] },
      limits: { maxUsers: null, maxProducts: null },
    },
    subscription: { planName: null, isTrial: false, validUntil: null, graceUntil: null },
    ...overrides,
  };
}

/** Stands in for config_inventory; tests change `companies` to simulate plan changes. */
export class FakeCompanyDirectory extends CompanyDirectory {
  constructor(readonly companies: Map<number, CompanyProfile>) {
    super();
  }
  findBySlug = async (slug: string) =>
    [...this.companies.values()].find((company) => company.slug === slug) ?? null;
  findById = async (id: number) => this.companies.get(id) ?? null;
}

export interface TestApp {
  app: NestExpressApplication;
  directory: FakeCompanyDirectory;
  /** A supertest agent already signed in as the administrator of the company. */
  signIn(company: CompanyProfile): Promise<ReturnType<typeof request.agent>>;
  close(): Promise<void>;
}

export async function createTestApp(companies: CompanyProfile[]): Promise<TestApp> {
  const env = loadEnv();
  const directory = new FakeCompanyDirectory(new Map(companies.map((c) => [c.id, c])));
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CompanyDirectory)
    .useValue(directory)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  setupApp(app, env);
  await app.init();

  const { db } = app.get(DatabaseService);
  for (const company of companies) await ensureAdmin(db, env, company.id);

  return {
    app,
    directory,
    async signIn(company) {
      const agent = request.agent(app.getHttpServer());
      await agent
        .post('/api/auth/login')
        .send({ company: company.slug, email: env.SEED_ADMIN_EMAIL, password: PASSWORD })
        .expect(200);
      return agent;
    },
    close: () => app.close(),
  };
}
