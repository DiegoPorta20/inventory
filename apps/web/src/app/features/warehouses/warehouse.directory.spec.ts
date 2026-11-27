import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ClientConfig } from '../../core/config/client-config.models';
import { ClientConfigService } from '../../core/config/client-config.service';
import type { WarehouseSummary } from '../../shared/models/models';
import { WarehouseDirectory } from './warehouse.directory';

const warehouse = (overrides: Partial<WarehouseSummary>): WarehouseSummary => ({
  id: 1,
  name: 'Principal',
  code: null,
  address: null,
  isDefault: false,
  isActive: true,
  productCount: 0,
  units: 0,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  ...overrides,
});

describe('WarehouseDirectory', () => {
  const config = signal<ClientConfig | null>(null);
  let directory: WarehouseDirectory;
  let http: HttpTestingController;

  const signIn = (slug: string) =>
    config.set({ company: { slug, name: slug } } as unknown as ClientConfig);

  beforeEach(() => {
    config.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ClientConfigService, useValue: { config } },
      ],
    });
    directory = TestBed.inject(WarehouseDirectory);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('offers no choice for a single-warehouse company', () => {
    signIn('acme');
    directory.refresh();
    http.expectOne('/api/warehouses').flush([warehouse({ isDefault: true })]);

    expect(directory.canChoose()).toBe(false);
    expect(directory.hasSeveral()).toBe(false);
    expect(directory.defaultId()).toBe(1);
  });

  it('offers a choice only between active warehouses but keeps inactive ones for history', () => {
    signIn('acme');
    directory.refresh();
    http
      .expectOne('/api/warehouses')
      .flush([
        warehouse({ id: 1, isDefault: true }),
        warehouse({ id: 2, name: 'Anexo' }),
        warehouse({ id: 3, name: 'Cerrado', isActive: false }),
      ]);

    expect(directory.active().map((w) => w.id)).toEqual([1, 2]);
    expect(directory.canChoose()).toBe(true);
    expect(directory.all()).toHaveLength(3);
  });

  it('hides the list when the user belongs to another company', () => {
    signIn('acme');
    directory.refresh();
    http.expectOne('/api/warehouses').flush([warehouse({ id: 1 }), warehouse({ id: 2 })]);
    expect(directory.canChoose()).toBe(true);

    signIn('globex');
    expect(directory.all()).toEqual([]);
    expect(directory.canChoose()).toBe(false);
  });

  it('keeps the controls hidden when the user may not read the list', () => {
    signIn('acme');
    directory.refresh();
    http.expectOne('/api/warehouses').flush({}, { status: 403, statusText: 'Forbidden' });

    expect(directory.canChoose()).toBe(false);
    expect(directory.defaultId()).toBeNull();
  });

  it('does not call the API without a session', () => {
    directory.refresh();
    http.expectNone('/api/warehouses');
  });
});
