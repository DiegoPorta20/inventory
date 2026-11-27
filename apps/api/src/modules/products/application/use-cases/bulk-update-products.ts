import { Injectable } from '@nestjs/common';
import { ValidationError } from '../../../../shared/domain/errors.js';
import { AuditTrail } from '../../../audit/application/audit-trail.js';
import { ProductReferences } from '../product-references.js';
import { ProductRepository, type BulkProductChanges } from '../ports/product.repository.js';

@Injectable()
export class BulkUpdateProducts {
  constructor(
    private readonly products: ProductRepository,
    private readonly references: ProductReferences,
    private readonly audit: AuditTrail,
  ) {}

  async execute(ids: number[], changes: BulkProductChanges): Promise<{ updated: number }> {
    if (Object.values(changes).every((value) => value === undefined)) {
      throw new ValidationError('No changes provided');
    }
    await this.references.assertCategory(changes.categoryId);
    await this.references.assertCostCenter(changes.costCenterId);
    const updated = await this.products.bulkUpdate([...new Set(ids)], changes);
    this.audit.note({
      entityType: 'products',
      summary: `Bulk update of ${updated} products`,
      changes: { productIds: ids.slice(0, 200), ...changes },
    });
    return { updated };
  }
}
