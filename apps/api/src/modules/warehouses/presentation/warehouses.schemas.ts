import { z } from 'zod';
import { optionalText, queryBoolean } from '../../../shared/presentation/schema-helpers.js';

const warehouseShape = {
  name: z.string().trim().min(1).max(120),
  code: optionalText(20),
  address: optionalText(255),
};

export const createWarehouseSchema = z.strictObject(warehouseShape);

export const updateWarehouseSchema = z
  .strictObject({
    ...warehouseShape,
    isActive: z.boolean(),
    isDefault: z.literal(true),
  })
  .partial();

export const listWarehousesSchema = z.object({ isActive: queryBoolean.optional() });

export type CreateWarehouseBody = z.infer<typeof createWarehouseSchema>;
export type UpdateWarehouseBody = z.infer<typeof updateWarehouseSchema>;
export type ListWarehousesQuery = z.infer<typeof listWarehousesSchema>;
