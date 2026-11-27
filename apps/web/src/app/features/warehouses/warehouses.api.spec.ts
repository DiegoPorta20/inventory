import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WarehousesApi } from './warehouses.api';

describe('WarehousesApi', () => {
  let api: WarehousesApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(WarehousesApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists every warehouse unless filtered by state', () => {
    api.list().subscribe();
    const all = http.expectOne('/api/warehouses');
    expect(all.request.params.keys()).toEqual([]);
    all.flush([]);

    api.list({ isActive: false }).subscribe();
    const inactive = http.expectOne((r) => r.url === '/api/warehouses');
    expect(inactive.request.params.get('isActive')).toBe('false');
    inactive.flush([]);
  });

  it('creates and patches warehouses', () => {
    api.create({ name: 'Anexo', code: null }).subscribe();
    const create = http.expectOne('/api/warehouses');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ name: 'Anexo', code: null });
    create.flush({});

    api.update(7, { isDefault: true }).subscribe();
    const patch = http.expectOne('/api/warehouses/7');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ isDefault: true });
    patch.flush({});
  });

  it('reads the stock of a product per warehouse', () => {
    api.productStock(12).subscribe();
    http.expectOne('/api/products/12/warehouse-stock').flush([]);
  });

  it('sends the transfer with its request id', () => {
    const body = {
      productId: 3,
      fromWarehouseId: 1,
      toWarehouseId: 2,
      quantity: 5,
      note: null,
      clientRequestId: 'abcdef1234567890',
    };
    api.transfer(body).subscribe();
    const request = http.expectOne('/api/stock-movements/transfer');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush({});
  });
});
