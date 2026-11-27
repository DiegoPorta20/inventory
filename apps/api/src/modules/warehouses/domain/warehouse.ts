export const DEFAULT_WAREHOUSE_NAME = 'Principal';

export interface Warehouse {
  id: number;
  name: string;
  code: string | null;
  address: string | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface WarehouseSummary extends Warehouse {
  /** Products with stock held in this warehouse. */
  productCount: number;
  /** Total units held in this warehouse. */
  units: number;
}

export interface WarehouseDraft {
  name: string;
  code: string | null;
  address: string | null;
  isActive: boolean;
}

export type WarehouseChanges = Partial<WarehouseDraft> & { isDefault?: true };

/** How many units of one product a warehouse holds. */
export interface ProductWarehouseStock {
  warehouseId: number;
  warehouseName: string;
  isDefault: boolean;
  isActive: boolean;
  quantity: number;
}
