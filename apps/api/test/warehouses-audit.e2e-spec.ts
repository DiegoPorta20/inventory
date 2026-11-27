import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aCompany, createTestApp, type TestApp } from './support/harness.js';

type Agent = Awaited<ReturnType<TestApp['signIn']>>;

const COMPANY = aCompany(111, 'gamma');

describe('Warehouses, transfers, barcode, limits and audit (e2e)', () => {
  let harness: TestApp;
  let api: Agent;
  let main: number;
  let annex: number;
  let productId: number;

  beforeAll(async () => {
    harness = await createTestApp([COMPANY]);
    api = await harness.signIn(COMPANY);
  });

  afterAll(async () => {
    await harness.close();
  });

  it('creates the default warehouse on demand and keeps names unique', async () => {
    const list = (await api.get('/api/warehouses').expect(200)).body as {
      id: number;
      name: string;
      isDefault: boolean;
    }[];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Principal', isDefault: true });
    main = list[0]!.id;

    annex = (await api.post('/api/warehouses').send({ name: 'Anexo', code: 'an 1' }).expect(201)).body.id;
    await api.post('/api/warehouses').send({ name: 'Anexo' }).expect(409);
  });

  it('keeps the product total equal to the sum of its warehouses', async () => {
    productId = (
      await api
        .post('/api/products')
        .send({ code: 'W-1', barcode: ' 7750000000024 ', name: 'Filtro', minStock: 2 })
        .expect(201)
    ).body.id;
    await api
      .post('/api/stock-movements')
      .send({ productId, type: 'IN', reason: 'INITIAL_LOAD', quantity: 10 })
      .expect(201);
    await api
      .post('/api/stock-movements')
      .send({ productId, type: 'IN', reason: 'OTHER', quantity: 5, warehouseId: annex })
      .expect(201);

    const stock = (await api.get(`/api/products/${productId}/warehouse-stock`).expect(200)).body as {
      warehouseId: number;
      quantity: number;
    }[];
    expect(stock.find((row) => row.warehouseId === main)?.quantity).toBe(10);
    expect(stock.find((row) => row.warehouseId === annex)?.quantity).toBe(5);
    expect((await api.get(`/api/products/${productId}`).expect(200)).body.stock).toBe(15);
  });

  it('refuses to take more from a warehouse than it holds, even if the total allows it', async () => {
    const response = await api
      .post('/api/stock-movements')
      .send({ productId, type: 'OUT', reason: 'SALE', quantity: 12, warehouseId: annex })
      .expect(422);
    expect(response.body.code).toBe('INSUFFICIENT_STOCK');
  });

  it('transfers between warehouses without changing the total, and records both legs', async () => {
    const transfer = await api
      .post('/api/stock-movements/transfer')
      .send({ productId, fromWarehouseId: main, toWarehouseId: annex, quantity: 4, note: 'Reposicion' })
      .expect(201);
    expect(transfer.body.out).toMatchObject({ type: 'OUT', reason: 'TRANSFER_OUT', quantity: -4 });
    expect(transfer.body.in).toMatchObject({
      type: 'IN',
      reason: 'TRANSFER_IN',
      quantity: 4,
      referenceType: 'TRANSFER',
      referenceId: transfer.body.out.id,
    });

    const stock = (await api.get(`/api/products/${productId}/warehouse-stock`).expect(200)).body as {
      warehouseId: number;
      quantity: number;
    }[];
    expect(stock.find((row) => row.warehouseId === main)?.quantity).toBe(6);
    expect(stock.find((row) => row.warehouseId === annex)?.quantity).toBe(9);
    expect((await api.get(`/api/products/${productId}`).expect(200)).body.stock).toBe(15);

    await api
      .post('/api/stock-movements/transfer')
      .send({ productId, fromWarehouseId: main, toWarehouseId: main, quantity: 1 })
      .expect(422);
    const tooMuch = await api
      .post('/api/stock-movements/transfer')
      .send({ productId, fromWarehouseId: main, toWarehouseId: annex, quantity: 99 })
      .expect(422);
    expect(tooMuch.body.code).toBe('INSUFFICIENT_STOCK');
    expect((await api.get(`/api/products/${productId}`).expect(200)).body.stock).toBe(15);
  });

  it('does not count transfers as business entries or exits', async () => {
    const { body } = await api.get('/api/dashboard/summary').expect(200);
    // 10 + 5 units entered; the 4-unit transfer moved them between warehouses and is not an exit.
    expect(body.dailyMovements).toEqual([expect.objectContaining({ inQty: 15, outQty: 0 })]);
  });

  it('registers a movement only once when the client retries with the same request id', async () => {
    const payload = {
      productId,
      type: 'OUT',
      reason: 'SALE',
      quantity: 1,
      warehouseId: main,
      clientRequestId: 'offline-0001-abcdef',
    };
    const first = await api.post('/api/stock-movements').send(payload).expect(201);
    const second = await api.post('/api/stock-movements').send(payload).expect(201);
    expect(second.body.id).toBe(first.body.id);
    expect((await api.get(`/api/products/${productId}`).expect(200)).body.stock).toBe(14);

    const transferPayload = {
      productId,
      fromWarehouseId: annex,
      toWarehouseId: main,
      quantity: 2,
      clientRequestId: 'offline-0002-abcdef',
    };
    const a = await api.post('/api/stock-movements/transfer').send(transferPayload).expect(201);
    const b = await api.post('/api/stock-movements/transfer').send(transferPayload).expect(201);
    expect(b.body.out.id).toBe(a.body.out.id);
    expect(b.body.in.id).toBe(a.body.in.id);
  });

  it('counts a single warehouse and adjusts only that warehouse', async () => {
    const count = (await api.post('/api/stock-counts').send({ name: 'Anexo mayo', warehouseId: annex }).expect(201)).body;
    expect(count.warehouseId).toBe(annex);
    const items = (await api.get(`/api/stock-counts/${count.id}/items`).expect(200)).body.items as {
      id: number;
      productId: number;
      systemQty: number;
    }[];
    const item = items.find((row) => row.productId === productId)!;
    expect(item.systemQty).toBe(7);

    await api.patch(`/api/stock-counts/${count.id}/items/${item.id}`).send({ countedQty: 5 }).expect(200);
    await api.post(`/api/stock-counts/${count.id}/complete`).send({}).expect(200);

    const stock = (await api.get(`/api/products/${productId}/warehouse-stock`).expect(200)).body as {
      warehouseId: number;
      quantity: number;
    }[];
    expect(stock.find((row) => row.warehouseId === annex)?.quantity).toBe(5);
    expect(stock.find((row) => row.warehouseId === main)?.quantity).toBe(7);
    expect((await api.get(`/api/products/${productId}`).expect(200)).body.stock).toBe(12);
  });

  it('protects a warehouse that still holds stock or is the default one', async () => {
    const holdsStock = await api.patch(`/api/warehouses/${annex}`).send({ isActive: false }).expect(422);
    expect(holdsStock.body.code).toBe('WAREHOUSE_HAS_STOCK');
    const isDefault = await api.patch(`/api/warehouses/${main}`).send({ isActive: false }).expect(422);
    expect(isDefault.body.code).toBe('DEFAULT_WAREHOUSE');

    const extra = (await api.post('/api/warehouses').send({ name: 'Vacio' }).expect(201)).body.id;
    await api.patch(`/api/warehouses/${extra}`).send({ isActive: false }).expect(200);
    await api
      .post('/api/stock-movements')
      .send({ productId, type: 'IN', reason: 'OTHER', quantity: 1, warehouseId: extra })
      .expect(422);
  });

  it('finds products by barcode or code and refuses duplicate barcodes', async () => {
    const byBarcode = await api.get('/api/products/lookup?code=7750000000024').expect(200);
    expect(byBarcode.body.id).toBe(productId);
    expect((await api.get('/api/products/lookup?code=w-1').expect(200)).body.id).toBe(productId);
    await api.get('/api/products/lookup?code=000').expect(404);

    await api.post('/api/products').send({ code: 'W-2', barcode: '7750000000024', name: 'Otro' }).expect(409);
    await api.patch(`/api/products/${productId}`).send({ barcode: 'bad barcode!' }).expect(400);
    const other = (await api.post('/api/products').send({ code: 'W-3', name: 'Sin barras' }).expect(201)).body.id;
    await api.patch(`/api/products/${other}`).send({ barcode: '7750000000024' }).expect(409);
  });

  it('enforces the plan limit of products', async () => {
    harness.directory.companies.set(COMPANY.id, {
      ...COMPANY,
      config: { ...COMPANY.config, limits: { maxUsers: null, maxProducts: 3 } },
    });
    const total = (await api.get('/api/products?pageSize=1').expect(200)).body.total as number;
    expect(total).toBe(2);
    await api.post('/api/products').send({ code: 'W-4', name: 'Tercero' }).expect(201);
    const over = await api.post('/api/products').send({ code: 'W-5', name: 'Cuarto' }).expect(422);
    expect(over.body.code).toBe('PRODUCT_LIMIT_REACHED');
    harness.directory.companies.set(COMPANY.id, COMPANY);
  });

  it('records who changed what, with before and after values, and never the password', async () => {
    await api.patch(`/api/products/${productId}`).send({ pricePen: 99.5, minStock: 7 }).expect(200);
    await api.put('/api/settings/pricing').send({ igvRate: 0.2 }).expect(200);
    await api.put('/api/settings/pricing').send({ igvRate: 0.18 }).expect(200);
    const staff = (
      await api
        .post('/api/users')
        .send({ email: 'staff@gamma.test', name: 'Staff', password: 'Sup3rSecret!', role: 'PERSONAL' })
        .expect(201)
    ).body.id;
    await api.patch(`/api/users/${staff}`).send({ password: 'An0therSecret!' }).expect(200);

    const logs = (await api.get(`/api/audit-logs?entityType=products&entityId=${productId}`).expect(200)).body
      .items as { action: string; changes: Record<string, { from: unknown; to: unknown }> | null; userName: string }[];
    const update = logs.find((entry) => entry.action === 'PATCH /products/:id');
    expect(update?.userName).toBe('Administrator');
    expect(update?.changes?.['pricePen']).toEqual({ from: null, to: 99.5 });
    expect(update?.changes?.['minStock']).toEqual({ from: 2, to: 7 });

    const everything = JSON.stringify((await api.get('/api/audit-logs?pageSize=100').expect(200)).body);
    expect(everything).not.toContain('Sup3rSecret');
    expect(everything).not.toContain('An0therSecret');
    expect(everything).toContain('igvRate');
    expect(everything).toContain('"password":"reset"');
  });

  it('keeps the audit log for administrators of companies that enabled the module', async () => {
    await api.post('/api/users').send({ email: 'p@gamma.test', name: 'P', password: 'Passw0rd!pers', role: 'PERSONAL' }).expect(201);
    const personal = request.agent(harness.app.getHttpServer());
    await personal
      .post('/api/auth/login')
      .send({ company: COMPANY.slug, email: 'p@gamma.test', password: 'Passw0rd!pers' })
      .expect(200);
    await personal.get('/api/audit-logs').expect(403);
    await personal.post('/api/warehouses').send({ name: 'Intruso' }).expect(403);
    await personal
      .post('/api/stock-movements/transfer')
      .send({ productId, fromWarehouseId: main, toWarehouseId: annex, quantity: 1 })
      .expect(403);
  });

  it('tells administrators when the subscription runs out', async () => {
    harness.directory.companies.set(COMPANY.id, {
      ...COMPANY,
      subscription: { planName: 'Pro', isTrial: false, validUntil: '2030-01-31', graceUntil: '2030-02-05' },
    });
    const config = (await api.get('/api/config').expect(200)).body;
    expect(config.subscription).toEqual({
      planName: 'Pro',
      isTrial: false,
      validUntil: '2030-01-31',
      graceUntil: '2030-02-05',
    });
    harness.directory.companies.set(COMPANY.id, { ...COMPANY, status: 'SUSPENDED' });
    await api.get('/api/products').expect(401);
    harness.directory.companies.set(COMPANY.id, COMPANY);
  });
});
