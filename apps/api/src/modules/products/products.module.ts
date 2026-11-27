import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module.js';
import { CostCentersModule } from '../cost-centers/cost-centers.module.js';
import { EquipmentModule } from '../equipment/equipment.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ProductRepository } from './application/ports/product.repository.js';
import { ProductLimit } from './application/product-limit.js';
import { ProductReferences } from './application/product-references.js';
import { BulkUpdateProducts } from './application/use-cases/bulk-update-products.js';
import { CreateProduct } from './application/use-cases/create-product.js';
import { DeleteProduct } from './application/use-cases/delete-product.js';
import {
  ExportPriceList,
  ExportProducts,
  GetProduct,
  LookupProduct,
  SearchProducts,
} from './application/use-cases/query-products.js';
import { UpdateProduct } from './application/use-cases/update-product.js';
import { DrizzleProductRepository } from './infrastructure/drizzle-product.repository.js';
import { ProductsController } from './presentation/products.controller.js';

@Module({
  imports: [CategoriesModule, EquipmentModule, CostCentersModule, SettingsModule],
  controllers: [ProductsController],
  providers: [
    ProductReferences,
    ProductLimit,
    SearchProducts,
    GetProduct,
    LookupProduct,
    ExportProducts,
    ExportPriceList,
    CreateProduct,
    UpdateProduct,
    DeleteProduct,
    BulkUpdateProducts,
    { provide: ProductRepository, useClass: DrizzleProductRepository },
  ],
  exports: [ProductRepository, ProductLimit],
})
export class ProductsModule {}
