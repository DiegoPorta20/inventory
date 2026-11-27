import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { ConflictError, NotFoundError } from '../../../shared/domain/errors.js';
import { DatabaseService } from '../../../shared/infrastructure/database/database.service.js';
import { isDuplicateEntry } from '../../../shared/infrastructure/database/mysql-errors.js';
import {
  productStock,
  products,
  warehouses,
} from '../../../shared/infrastructure/database/schema.js';
import { TenantContext } from '../../../shared/infrastructure/tenant/tenant-context.js';
import { WarehouseRepository } from '../application/ports/warehouse.repository.js';
import {
  DEFAULT_WAREHOUSE_NAME,
  type ProductWarehouseStock,
  type Warehouse,
  type WarehouseChanges,
  type WarehouseDraft,
  type WarehouseSummary,
} from '../domain/warehouse.js';

const DUPLICATE_MESSAGE = 'A warehouse with this name already exists';

@Injectable()
export class DrizzleWarehouseRepository extends WarehouseRepository {
  constructor(
    private readonly database: DatabaseService,
    private readonly tenant: TenantContext,
  ) {
    super();
  }

  private get inCompany() {
    return eq(warehouses.companyId, this.tenant.companyId);
  }

  async list(filters: { isActive?: boolean }): Promise<WarehouseSummary[]> {
    const conditions: SQL[] = [this.inCompany];
    if (filters.isActive !== undefined) conditions.push(eq(warehouses.isActive, filters.isActive));
    const rows = await this.database.db
      .select({
        warehouse: warehouses,
        productCount: sql<number>`COUNT(CASE WHEN ${productStock.quantity} > 0 THEN 1 END)`.mapWith(
          Number,
        ),
        units: sql<number>`COALESCE(SUM(${productStock.quantity}), 0)`.mapWith(Number),
      })
      .from(warehouses)
      .leftJoin(productStock, eq(productStock.warehouseId, warehouses.id))
      .where(and(...conditions))
      .groupBy(warehouses.id)
      .orderBy(sql`${warehouses.isDefault} DESC`, asc(warehouses.name));
    return rows.map((row) => ({
      ...row.warehouse,
      productCount: row.productCount,
      units: row.units,
    }));
  }

  async findById(id: number): Promise<Warehouse | null> {
    const [row] = await this.database.db
      .select()
      .from(warehouses)
      .where(and(eq(warehouses.id, id), this.inCompany))
      .limit(1);
    return row ?? null;
  }

  async ensureDefault(): Promise<Warehouse> {
    const existing = await this.findDefault();
    if (existing) return existing;

    // Companies created before warehouses existed may hold an active one that was never marked.
    const [first] = await this.database.db
      .select()
      .from(warehouses)
      .where(and(this.inCompany, eq(warehouses.isActive, true)))
      .orderBy(asc(warehouses.id))
      .limit(1);
    if (first) {
      await this.database.db
        .update(warehouses)
        .set({ isDefault: true })
        .where(and(eq(warehouses.id, first.id), this.inCompany));
      return { ...first, isDefault: true };
    }

    try {
      const [result] = await this.database.db.insert(warehouses).values({
        companyId: this.tenant.companyId,
        name: DEFAULT_WAREHOUSE_NAME,
        isDefault: true,
      });
      return this.requireById(result.insertId);
    } catch (error) {
      // Two requests raced to create it, or an inactive one already uses the name.
      if (!isDuplicateEntry(error)) throw error;
      const [existingByName] = await this.database.db
        .select()
        .from(warehouses)
        .where(and(this.inCompany, eq(warehouses.name, DEFAULT_WAREHOUSE_NAME)))
        .limit(1);
      if (!existingByName) throw error;
      await this.database.db
        .update(warehouses)
        .set({ isDefault: true, isActive: true })
        .where(and(eq(warehouses.id, existingByName.id), this.inCompany));
      return { ...existingByName, isDefault: true, isActive: true };
    }
  }

  async create(draft: WarehouseDraft): Promise<Warehouse> {
    try {
      const [result] = await this.database.db
        .insert(warehouses)
        .values({ ...draft, companyId: this.tenant.companyId });
      return this.requireById(result.insertId);
    } catch (error) {
      if (isDuplicateEntry(error)) throw new ConflictError(DUPLICATE_MESSAGE);
      throw error;
    }
  }

  async update(id: number, changes: WarehouseChanges): Promise<Warehouse> {
    const { isDefault, ...rest } = changes;
    const values = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
    try {
      if (isDefault) {
        await this.database.db
          .update(warehouses)
          .set({ isDefault: false })
          .where(and(this.inCompany, eq(warehouses.isDefault, true)));
        values['isDefault'] = true;
      }
      if (Object.keys(values).length > 0) {
        await this.database.db
          .update(warehouses)
          .set(values)
          .where(and(eq(warehouses.id, id), this.inCompany));
      }
    } catch (error) {
      if (isDuplicateEntry(error)) throw new ConflictError(DUPLICATE_MESSAGE);
      throw error;
    }
    return this.requireById(id);
  }

  async stockOfProduct(productId: number): Promise<ProductWarehouseStock[]> {
    const rows = await this.database.db
      .select({
        warehouseId: warehouses.id,
        warehouseName: warehouses.name,
        isDefault: warehouses.isDefault,
        isActive: warehouses.isActive,
        quantity: sql<number>`COALESCE(${productStock.quantity}, 0)`.mapWith(Number),
      })
      .from(warehouses)
      .leftJoin(
        productStock,
        and(eq(productStock.warehouseId, warehouses.id), eq(productStock.productId, productId)),
      )
      .where(this.inCompany)
      .orderBy(sql`${warehouses.isDefault} DESC`, asc(warehouses.name));
    return rows.filter((row) => row.isActive || row.quantity !== 0);
  }

  async lockQuantity(productId: number, warehouseId: number): Promise<number> {
    const [row] = await this.database.db
      .select({ quantity: productStock.quantity })
      .from(productStock)
      .where(and(eq(productStock.productId, productId), eq(productStock.warehouseId, warehouseId)))
      .limit(1)
      .for('update');
    return row?.quantity ?? 0;
  }

  async setQuantity(productId: number, warehouseId: number, quantity: number): Promise<void> {
    await this.database.db
      .insert(productStock)
      .values({ productId, warehouseId, quantity })
      .onDuplicateKeyUpdate({ set: { quantity } });
  }

  async totalQuantity(productId: number): Promise<number> {
    const [row] = await this.database.db
      .select({ total: sql<number>`COALESCE(SUM(${productStock.quantity}), 0)`.mapWith(Number) })
      .from(productStock)
      .where(eq(productStock.productId, productId));
    return row?.total ?? 0;
  }

  async reconcileAll(): Promise<void> {
    const drifted = await this.database.db
      .select({
        id: products.id,
        stock: products.stock,
        held: sql<number>`COALESCE(SUM(${productStock.quantity}), 0)`.mapWith(Number),
      })
      .from(products)
      .leftJoin(productStock, eq(productStock.productId, products.id))
      .where(eq(products.companyId, this.tenant.companyId))
      .groupBy(products.id, products.stock)
      .having(sql`${products.stock} <> COALESCE(SUM(${productStock.quantity}), 0)`);
    if (drifted.length === 0) return;

    const fallback = await this.ensureDefault();
    const current = await this.quantitiesIn(
      fallback.id,
      drifted.map((row) => row.id),
    );
    for (const row of drifted) {
      const next = (current.get(row.id) ?? 0) + (row.stock - row.held);
      await this.setQuantity(row.id, fallback.id, Math.max(0, next));
    }
  }

  async unitsIn(warehouseId: number): Promise<number> {
    const [row] = await this.database.db
      .select({ total: sql<number>`COALESCE(SUM(${productStock.quantity}), 0)`.mapWith(Number) })
      .from(productStock)
      .innerJoin(products, eq(products.id, productStock.productId))
      .where(
        and(
          eq(productStock.warehouseId, warehouseId),
          eq(products.companyId, this.tenant.companyId),
        ),
      );
    return row?.total ?? 0;
  }

  async quantitiesIn(warehouseId: number, productIds: number[]): Promise<Map<number, number>> {
    if (productIds.length === 0) return new Map();
    const rows = await this.database.db
      .select({ productId: productStock.productId, quantity: productStock.quantity })
      .from(productStock)
      .where(
        and(
          eq(productStock.warehouseId, warehouseId),
          inArray(productStock.productId, productIds),
        ),
      );
    return new Map(rows.map((row) => [row.productId, row.quantity]));
  }

  private findDefault(): Promise<Warehouse | null> {
    return this.database.db
      .select()
      .from(warehouses)
      .where(and(this.inCompany, eq(warehouses.isDefault, true), eq(warehouses.isActive, true)))
      .limit(1)
      .then((rows) => rows[0] ?? null);
  }

  private async requireById(id: number): Promise<Warehouse> {
    const warehouse = await this.findById(id);
    if (!warehouse) throw new NotFoundError('Warehouse', id);
    return warehouse;
  }
}
