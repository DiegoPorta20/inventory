import { Injectable } from '@nestjs/common';
import { BusinessRuleError, NotFoundError } from '../../../../shared/domain/errors.js';
import { AuditTrail } from '../../../audit/application/audit-trail.js';
import { ProductRepository } from '../ports/product.repository.js';

@Injectable()
export class DeleteProduct {
  constructor(
    private readonly products: ProductRepository,
    private readonly audit: AuditTrail,
  ) {}

  async execute(id: number): Promise<void> {
    const product = await this.products.findById(id);
    if (!product) throw new NotFoundError('Product', id);
    if (await this.products.hasHistory(id)) {
      throw new BusinessRuleError(
        'PRODUCT_HAS_HISTORY',
        'Product has stock history; deactivate it instead of deleting',
      );
    }
    await this.products.delete(id);
    this.audit.note({
      entityType: 'products',
      entityId: id,
      summary: `${product.code} · ${product.name}`,
    });
  }
}
