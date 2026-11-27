import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../../shared/domain/errors.js';
import {
  normalizeBarcode,
  normalizeProductCode,
  normalizeProductName,
  type Product,
} from '../../domain/product.js';
import { AuditTrail } from '../../../audit/application/audit-trail.js';
import { diffFields } from '../../../audit/domain/audit-log.js';
import { ProductReferences } from '../product-references.js';
import { ProductRepository, type ProductChanges } from '../ports/product.repository.js';
import type { CreateProductInput } from './create-product.js';

export type UpdateProductInput = Partial<CreateProductInput>;

const AUDITED_FIELDS = [
  'code',
  'barcode',
  'name',
  'categoryId',
  'costCenterId',
  'unit',
  'minStock',
  'reorderQuantity',
  'location',
  'costPen',
  'pricePen',
  'wholesalePricePen',
  'wholesaleMinQty',
  'isConsignment',
  'isActive',
] as const;

@Injectable()
export class UpdateProduct {
  constructor(
    private readonly products: ProductRepository,
    private readonly references: ProductReferences,
    private readonly audit: AuditTrail,
  ) {}

  async execute(id: number, input: UpdateProductInput): Promise<Product> {
    const existing = await this.products.findById(id);
    if (!existing) throw new NotFoundError('Product', id);

    await this.references.assertCategory(input.categoryId);
    await this.references.assertCostCenter(input.costCenterId);
    await this.references.assertEquipment(input.equipmentIds);
    this.references.assertPricing({
      costPen: input.costPen,
      pricePen: input.pricePen,
      wholesalePricePen: input.wholesalePricePen,
    });

    const changes: ProductChanges = {
      name: input.name === undefined ? undefined : normalizeProductName(input.name),
      description: input.description,
      specification: input.specification,
      categoryId: input.categoryId,
      costCenterId: input.costCenterId,
      unit: input.unit,
      minStock: input.minStock,
      reorderQuantity: input.reorderQuantity,
      location: input.location,
      costPen: input.costPen,
      pricePen: input.pricePen,
      wholesalePricePen: input.wholesalePricePen,
      wholesaleMinQty: input.wholesaleMinQty,
      isConsignment: input.isConsignment,
      notes: input.notes,
      isActive: input.isActive,
    };

    if (input.barcode !== undefined) {
      const barcode = normalizeBarcode(input.barcode);
      const owner = barcode ? await this.products.findByBarcode(barcode) : null;
      if (owner && owner.id !== id) {
        throw new ConflictError(`Barcode ${barcode} already belongs to another product`);
      }
      changes.barcode = barcode;
    }

    if (input.code !== undefined) {
      const code = normalizeProductCode(input.code);
      const owner = await this.products.findByCode(code);
      if (owner && owner.id !== id) throw new ConflictError(`Product code ${code} already exists`);
      changes.code = code;
      changes.isInternalCode = false;
    }

    const updated = await this.products.update(
      id,
      changes,
      input.equipmentIds ? [...new Set(input.equipmentIds)] : undefined,
    );
    this.audit.note({
      entityType: 'products',
      entityId: id,
      summary: `${updated.code} · ${updated.name}`,
      changes: diffFields(existing, updated, AUDITED_FIELDS) ?? undefined,
    });
    return updated;
  }
}
