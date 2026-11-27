import type {
  ProductWarehouseStock,
  Warehouse,
  WarehouseChanges,
  WarehouseDraft,
  WarehouseSummary,
} from '../../domain/warehouse.js';

export abstract class WarehouseRepository {
  abstract list(filters: { isActive?: boolean }): Promise<WarehouseSummary[]>;
  abstract findById(id: number): Promise<Warehouse | null>;
  /** The company's default warehouse; creates it the first time the company needs one. */
  abstract ensureDefault(): Promise<Warehouse>;
  abstract create(draft: WarehouseDraft): Promise<Warehouse>;
  abstract update(id: number, changes: WarehouseChanges): Promise<Warehouse>;

  /** Units in the warehouse, per product, for every active warehouse (zero rows included). */
  abstract stockOfProduct(productId: number): Promise<ProductWarehouseStock[]>;
  /** Units of the product held in the warehouse, locking the row until the transaction ends. */
  abstract lockQuantity(productId: number, warehouseId: number): Promise<number>;
  abstract setQuantity(productId: number, warehouseId: number, quantity: number): Promise<void>;
  /** Sum of the product's quantity over all warehouses. */
  abstract totalQuantity(productId: number): Promise<number>;
  /** Puts into the default warehouse any stock that only exists in `products.stock`. */
  abstract reconcileAll(): Promise<void>;
  abstract unitsIn(warehouseId: number): Promise<number>;
  /** Quantity per product in one warehouse, for the given products. */
  abstract quantitiesIn(warehouseId: number, productIds: number[]): Promise<Map<number, number>>;
}
