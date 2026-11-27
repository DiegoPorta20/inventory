import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aCompany, createTestApp, type TestApp } from './support/harness.js';

describe('OpenAPI docs (e2e)', () => {
  let harness: TestApp;

  beforeAll(async () => {
    process.env['ENABLE_API_DOCS'] = 'true';
    harness = await createTestApp([aCompany(121, 'docs')]);
  });

  afterAll(async () => {
    delete process.env['ENABLE_API_DOCS'];
    await harness.close();
  });

  it('describes request bodies and query strings from the validation schemas', async () => {
    const { body } = await request(harness.app.getHttpServer()).get('/api/docs-json').expect(200);

    const create = body.paths['/api/stock-movements'].post;
    const schema = create.requestBody.content['application/json'].schema;
    expect(Object.keys(schema.properties)).toEqual(
      expect.arrayContaining(['productId', 'type', 'reason', 'quantity', 'warehouseId', 'clientRequestId']),
    );
    expect(schema.required).toEqual(expect.arrayContaining(['productId', 'type', 'quantity']));

    const list = body.paths['/api/products'].get;
    expect(list.parameters.map((p: { name: string }) => p.name)).toEqual(
      expect.arrayContaining(['search', 'page', 'pageSize']),
    );
    expect(body.paths['/api/stock-movements/transfer']).toBeDefined();
    expect(body.paths['/api/warehouses']).toBeDefined();
    expect(body.paths['/api/audit-logs']).toBeDefined();
  });

  it('serves the interactive page', async () => {
    const page = await request(harness.app.getHttpServer()).get('/api/docs').expect(200);
    expect(page.text).toContain('swagger');
  });
});
