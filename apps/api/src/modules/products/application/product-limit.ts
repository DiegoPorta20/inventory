import { Injectable } from '@nestjs/common';
import { BusinessRuleError } from '../../../shared/domain/errors.js';
import { TenantContext } from '../../../shared/infrastructure/tenant/tenant-context.js';
import { CompanyDirectory } from '../../company-directory/application/ports/company-directory.js';
import { ProductRepository } from './ports/product.repository.js';

/** Enforces the product limit config_inventory sets for the current company's plan. */
@Injectable()
export class ProductLimit {
  constructor(
    private readonly products: ProductRepository,
    private readonly directory: CompanyDirectory,
    private readonly tenant: TenantContext,
  ) {}

  /** Throws when adding `count` more products would exceed the company's limit. */
  async assertCanAdd(count = 1): Promise<void> {
    if (count <= 0) return;
    const company = await this.directory.findById(this.tenant.companyId, { fresh: true });
    const max = company?.config.limits.maxProducts ?? null;
    if (max === null) return;
    if ((await this.products.countAll()) + count > max) {
      throw new BusinessRuleError(
        'PRODUCT_LIMIT_REACHED',
        `The company reached its limit of ${max} products`,
        { maxProducts: max },
      );
    }
  }
}