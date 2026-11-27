import { Injectable } from '@nestjs/common';
import { BusinessRuleError, NotFoundError } from '../../../../shared/domain/errors.js';
import { ProductRepository } from '../../../products/application/ports/product.repository.js';
import type {
  ProductWarehouseStock,
  Warehouse,
  WarehouseChanges,
  WarehouseSummary,
} from '../../domain/warehouse.js';
import { WarehouseRepository } from '../ports/warehouse.repository.js';

export interface CreateWarehouseInput {
  name: string;
  code?: string | null;
  address?: string | null;
}

export interface UpdateWarehouseInput {
  name?: string;
  code?: string | null;
  address?: string | null;
  isActive?: boolean;
  isDefault?: true;
}

const normalizeName = (name: string): string => name.replace(/\s+/g, ' ').trim();
const normalizeCode = (code: string | null | undefined): string | null =>
  code ? code.replace(/\s+/g, '').toUpperCase() : null;

@Injectable()
export class ListWarehouses {
  constructor(private readonly warehouses: WarehouseRepository) {}

  async execute(filters: { isActive?: boolean }): Promise<WarehouseSummary[]> {
    // Makes sure a company that never touched warehouses still sees its default one.
    await this.warehouses.ensureDefault();
    await this.warehouses.reconcileAll();
    return this.warehouses.list(filters);
  }
}

@Injectable()
export class CreateWarehouse {
  constructor(private readonly warehouses: WarehouseRepository) {}

  async execute(input: CreateWarehouseInput): Promise<Warehouse> {
    await this.warehouses.ensureDefault();
    return this.warehouses.create({
      name: normalizeName(input.name),
      code: normalizeCode(input.code),
      address: input.address?.trim() || null,
      isActive: true,
    });
  }
}

@Injectable()
export class UpdateWarehouse {
  constructor(private readonly warehouses: WarehouseRepository) {}

  async execute(id: number, input: UpdateWarehouseInput): Promise<Warehouse> {
    const current = await this.warehouses.findById(id);
    if (!current) throw new NotFoundError('Warehouse', id);

    const changes: WarehouseChanges = {};
    if (input.name !== undefined) changes.name = normalizeName(input.name);
    if (input.code !== undefined) changes.code = normalizeCode(input.code);
    if (input.address !== undefined) changes.address = input.address?.trim() || null;

    if (input.isActive !== undefined && input.isActive !== current.isActive) {
      if (!input.isActive) await this.assertCanDeactivate(current);
      changes.isActive = input.isActive;
    }
    if (input.isDefault) {
      if (!(changes.isActive ?? current.isActive)) {
        throw new BusinessRuleError(
          'WAREHOUSE_INACTIVE',
          'An inactive warehouse cannot be the default one',
        );
      }
      changes.isDefault = true;
    }
    return this.warehouses.update(id, changes);
  }

  private async assertCanDeactivate(warehouse: Warehouse): Promise<void> {
    if (warehouse.isDefault) {
      throw new BusinessRuleError(
        'DEFAULT_WAREHOUSE',
        'Choose another default warehouse before deactivating this one',
      );
    }
    const units = await this.warehouses.unitsIn(warehouse.id);
    if (units !== 0) {
      throw new BusinessRuleError(
        'WAREHOUSE_HAS_STOCK',
        'Move the stock out of this warehouse before deactivating it',
        { units },
      );
    }
  }
}

@Injectable()
export class GetProductWarehouseStock {
  constructor(
    private readonly products: ProductRepository,
    private readonly warehouses: WarehouseRepository,
  ) {}

  async execute(productId: number): Promise<ProductWarehouseStock[]> {
    if (!(await this.products.findById(productId))) throw new NotFoundError('Product', productId);
    await this.warehouses.ensureDefault();
    return this.warehouses.stockOfProduct(productId);
  }
}
