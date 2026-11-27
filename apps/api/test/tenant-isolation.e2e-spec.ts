import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLogs, warehouses } from '../src/shared/infrastructure/database/schema.js';
import { DatabaseService } from '../src/shared/infrastructure/database/database.service.js';
import { getTableColumns, getTableName, inArray, isTable } from 'drizzle-orm';
import * as schema from '../src/shared/infrastructure/database/schema.js';
import { aCompany, createTestApp, type TestApp } from './support/harness.js';

type Agent = Awaited<ReturnType<TestApp['signIn']>>;

const ALPHA = aCompany(101, 'alpha');
const BETA = aCompany(102, 'beta');

/** Tables that do not carry company_id because they hang from a table that does. */
const CHILD_TABLES = new Set(['import_order_items', 'product_equipment', 'product_stock', 'stock_count_items']);

describe('Tenant isolation (e2e)', () => {
  let harness: TestApp;
  let alpha: Agent;
  let beta: Agent;
  const ids: Record<string, number> = {};

  beforeAll(async () => {
    harness = await createTestApp([ALPHA, BETA]);
    alpha = await harness.signIn(ALPHA);
    beta = await harness.signIn(BETA);

    ids['category'] = (await alpha.post('/api/categories').send({ name: 'Motores' }).expect(201)).body.id;
    ids['supplier'] = (await alpha.post('/api/suppliers').send({ name: 'Proveedor Alfa' }).expect(201)).body.id;
    ids['equipment'] = (await alpha.post('/api/equipment-models').send({ name: 'Equipo Alfa' }).expect(201)).body.id;
    ids['costCenter'] = (await alpha.post('/api/cost-centers').send({ name: 'Centro Alfa' }).expect(201)).body.id;
    ids['warehouse'] = (await alpha.post('/api/warehouses').send({ name: 'Almacen Alfa' }).expect(201)).body.id;
    const product = await alpha
      .post('/api/products')
      .send({ code: 'SECRET-1', barcode: '7750000000017', name: 'Pieza secreta de Alfa', minStock: 5 })
      .expect(201);
    ids['product'] = product.body.id;
    await alpha
      .post('/api/stock-movements')
      .send({ productId: ids['product'], type: 'IN', reason: 'INITIAL_LOAD', quantity: 20 })
      .expect(201);
    ids['import'] = (
      await alpha
        .post('/api/imports')
        .send({ supplierId: ids['supplier'], items: [{ productId: ids['product'], quantityOrdered: 3 }] })
        .expect(201)
    ).body.id;
    ids['count'] = (await alpha.post('/api/stock-counts').send({ name: 'Conteo Alfa' }).expect(201)).body.id;
    ids['user'] = (
      await alpha
        .post('/api/users')
        .send({ email: 'staff@alpha.test', name: 'Staff', password: 'Passw0rd!staff', role: 'PERSONAL' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await harness.close();
  });

  it('shows another company nothing in any list', async () => {
    const lists = [
      '/api/products',
      '/api/categories',
      '/api/suppliers',
      '/api/equipment-models',
      '/api/cost-centers',
      '/api/stock-movements',
      '/api/imports',
      '/api/stock-counts',
      '/api/reorder/suggestions',
    ];
    for (const url of lists) {
      const body = (await beta.get(url).expect(200)).body as { items?: unknown[] } | unknown[];
      const items = Array.isArray(body) ? body : (body.items ?? []);
      // The company's own seed data may exist (e.g. default warehouse); only Alpha's rows are forbidden.
      expect(JSON.stringify(items), url).not.toMatch(/Alfa|SECRET-1|Motores|staff@alpha/);
    }

    const users = (await beta.get('/api/users').expect(200)).body as { email: string }[];
    expect(users.map((u) => u.email)).not.toContain('staff@alpha.test');
    const houses = (await beta.get('/api/warehouses').expect(200)).body as { name: string }[];
    expect(houses.map((w) => w.name)).toEqual(['Principal']);
  });

  it('answers 404 when another company asks for a record by id', async () => {
    const urls = [
      `/api/products/${ids['product']}`,
      `/api/products/${ids['product']}/warehouse-stock`,
      `/api/suppliers/${ids['supplier']}`,
      `/api/imports/${ids['import']}`,
      `/api/stock-counts/${ids['count']}`,
      `/api/stock-counts/${ids['count']}/items`,
    ];
    for (const url of urls) await beta.get(url).expect(404);
    await beta.get('/api/products/lookup?code=7750000000017').expect(404);
    await beta.get('/api/products/lookup?code=SECRET-1').expect(404);
  });

  it('refuses writes against another company\'s records', async () => {
    await beta.patch(`/api/products/${ids['product']}`).send({ name: 'Hackeado' }).expect(404);
    await beta.delete(`/api/products/${ids['product']}`).expect(404);
    await beta.patch('/api/products/bulk').send({ ids: [ids['product']], changes: { isActive: false } }).expect(200);
    await beta.patch(`/api/suppliers/${ids['supplier']}`).send({ name: 'Hackeado' }).expect(404);
    await beta.patch(`/api/categories/${ids['category']}`).send({ name: 'Hackeado' }).expect(404);
    await beta.patch(`/api/warehouses/${ids['warehouse']}`).send({ name: 'Hackeado' }).expect(404);
    await beta.patch(`/api/users/${ids['user']}`).send({ isActive: false }).expect(404);
    await beta.post(`/api/imports/${ids['import']}/receive`).send({}).expect(404);
    await beta.post(`/api/stock-counts/${ids['count']}/complete`).send({}).expect(404);
    await beta
      .post('/api/stock-movements')
      .send({ productId: ids['product'], type: 'OUT', reason: 'SALE', quantity: 1 })
      .expect(404);

    const stillThere = await alpha.get(`/api/products/${ids['product']}`).expect(200);
    expect(stillThere.body.name).toBe('Pieza secreta de Alfa');
    expect(stillThere.body.isActive).toBe(true);
    expect(stillThere.body.stock).toBe(20);
  });

  it('cannot move stock into or out of another company\'s warehouse', async () => {
    const betaProduct = (await beta.post('/api/products').send({ code: 'B-1', name: 'Pieza de Beta' }).expect(201)).body.id;
    await beta
      .post('/api/stock-movements')
      .send({ productId: betaProduct, type: 'IN', reason: 'INITIAL_LOAD', quantity: 4 })
      .expect(201);
    const betaWarehouses = (await beta.get('/api/warehouses').expect(200)).body as { id: number }[];

    await beta
      .post('/api/stock-movements')
      .send({ productId: betaProduct, type: 'IN', reason: 'OTHER', quantity: 1, warehouseId: ids['warehouse'] })
      .expect(404);
    await beta
      .post('/api/stock-movements/transfer')
      .send({ productId: betaProduct, fromWarehouseId: betaWarehouses[0]?.id, toWarehouseId: ids['warehouse'], quantity: 1 })
      .expect(404);
  });

  it('lets two companies use the same product code and barcode', async () => {
    const response = await beta
      .post('/api/products')
      .send({ code: 'SECRET-1', barcode: '7750000000017', name: 'Mismo codigo en Beta' })
      .expect(201);
    expect(response.body.id).not.toBe(ids['product']);
    const found = await beta.get('/api/products/lookup?code=7750000000017').expect(200);
    expect(found.body.name).toBe('Mismo codigo en Beta');
  });

  it('keeps the audit log of each company to itself', async () => {
    const alphaLog = (await alpha.get('/api/audit-logs').expect(200)).body.items as { summary: string | null }[];
    const betaLog = (await beta.get('/api/audit-logs').expect(200)).body.items as { summary: string | null }[];
    expect(alphaLog.some((entry) => entry.summary?.includes('SECRET-1'))).toBe(true);
    expect(betaLog.some((entry) => entry.summary?.includes('Pieza secreta'))).toBe(false);

    // Whatever company 102 wrote must never carry Alpha's data, and vice versa.
    const { db } = harness.app.get(DatabaseService);
    const rows = await db.select().from(auditLogs).where(inArray(auditLogs.companyId, [101, 102]));
    expect(rows.filter((row) => row.companyId === 102).some((row) => /Alfa|SECRET-1/.test(JSON.stringify(row)) && row.action !== 'POST /products')).toBe(false);
    const houses = await db.select().from(warehouses).where(inArray(warehouses.companyId, [101, 102]));
    expect(houses.filter((row) => row.companyId === 102).map((row) => row.name)).toEqual(['Principal']);  });

  it('keeps every tenant table scoped by company_id (guard against forgetting it in a new table)', () => {
    const missing: string[] = [];
    for (const value of Object.values(schema)) {
      if (!isTable(value)) continue;
      const name = getTableName(value);
      if (CHILD_TABLES.has(name)) continue;
      if (!('companyId' in getTableColumns(value))) missing.push(name);
    }
    expect(missing).toEqual([]);
  });
});
