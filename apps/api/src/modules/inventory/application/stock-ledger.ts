import { Injectable } from '@nestjs/common';
import { UnitOfWork } from '../../../shared/application/unit-of-work.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/domain/errors.js';
import { ProductRepository } from '../../products/application/ports/product.repository.js';
import type { Product } from '../../products/domain/product.js';
import { InsufficientStockError, stockAfter } from '../../products/domain/stock-rules.js';
import { WarehouseRepository } from '../../warehouses/application/ports/warehouse.repository.js';
import type { Warehouse } from '../../warehouses/domain/warehouse.js';
import type {
  MovementReason,
  MovementType,
  ReferenceType,
  StockMovement,
} from '../domain/stock-movement.js';
import { StockMovementRepository } from './ports/stock-movement.repository.js';

export interface LedgerEntry {
  productId: number;
  type: MovementType;
  reason: MovementReason;
  delta: number;
  /** Warehouse the units enter or leave; the company's default one when omitted. */
  warehouseId?: number | null;
  clientRequestId?: string | null;
  unitPricePen?: number | null;
  counterparty?: string | null;
  referenceType?: ReferenceType | null;
  referenceId?: number | null;
  note?: string | null;
  userId?: number | null;
  occurredAt?: Date;
}

export type LedgerMeta = Omit<LedgerEntry, 'productId' | 'delta' | 'type'> & {
  type?: MovementType;
};

/**
 * Single entry point that changes product stock. Keeps three things consistent in one
 * transaction: the units per warehouse, the product's total (`products.stock`, the sum of its
 * warehouses) and the movement ledger.
 */
@Injectable()
export class StockLedger {
  constructor(
    private readonly products: ProductRepository,
    private readonly movements: StockMovementRepository,
    private readonly warehouses: WarehouseRepository,
    private readonly uow: UnitOfWork,
  ) {}

  apply(entry: LedgerEntry): Promise<StockMovement> {
    return this.uow.run(async () => {
      const product = await this.products.findByIdForUpdate(entry.productId);
      if (!product) throw new NotFoundError('Product', entry.productId);

      const warehouse = await this.resolveWarehouse(entry.warehouseId);
      await this.reconcile(product);

      const inWarehouse = await this.warehouses.lockQuantity(product.id, warehouse.id);
      if (inWarehouse + entry.delta < 0) throw new InsufficientStockError(inWarehouse, -entry.delta);
      const total = stockAfter(product, entry.delta);

      await this.warehouses.setQuantity(product.id, warehouse.id, inWarehouse + entry.delta);
      await this.products.setStock(product.id, total);
      return this.movements.create({
        ...entry,
        warehouseId: warehouse.id,
        quantity: entry.delta,
        stockAfter: total,
      });
    });
  }

  /** Sets a warehouse's stock to an absolute value using the live quantity as baseline. */
  setTo(productId: number, target: number, meta: LedgerMeta): Promise<StockMovement | null> {
    return this.uow.run(async () => {
      const product = await this.products.findByIdForUpdate(productId);
      if (!product) throw new NotFoundError('Product', productId);

      const warehouse = await this.resolveWarehouse(meta.warehouseId);
      await this.reconcile(product);
      const delta = target - (await this.warehouses.lockQuantity(product.id, warehouse.id));
      if (delta === 0) return null;
      return this.apply({
        ...meta,
        warehouseId: warehouse.id,
        productId,
        type: meta.type ?? 'ADJUSTMENT',
        delta,
      });
    });
  }

  private async resolveWarehouse(id: number | null | undefined): Promise<Warehouse> {
    if (!id) return this.warehouses.ensureDefault();
    const warehouse = await this.warehouses.findById(id);
    if (!warehouse) throw new NotFoundError('Warehouse', id);
    if (!warehouse.isActive) {
      throw new BusinessRuleError('WAREHOUSE_INACTIVE', 'This warehouse is no longer in use');
    }
    return warehouse;
  }

  /**
   * Stock written by scripts or older data may exist only in `products.stock`. Before the first
   * ledger write, any difference goes to the default warehouse so the warehouses add up.
   */
  private async reconcile(product: Product): Promise<void> {
    const held = await this.warehouses.totalQuantity(product.id);
    if (held === product.stock) return;
    const fallback = await this.warehouses.ensureDefault();
    const current = await this.warehouses.lockQuantity(product.id, fallback.id);
    await this.warehouses.setQuantity(
      product.id,
      fallback.id,
      Math.max(0, current + (product.stock - held)),
    );
  }
}
