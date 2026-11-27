import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import type { Access } from '../../../shared/domain/access.js';
import {
  CurrentAccess,
  RequireAnyPermission,
  RequirePermission,
} from '../../../shared/presentation/decorators.js';
import { assertMoneyWritable, visibilityOf } from '../../../shared/presentation/money-guard.js';
import { ZodValidationPipe } from '../../../shared/presentation/zod-validation.pipe.js';
import { XLSX_CONTENT_TYPE } from '../../../shared/presentation/http.js';
import { BulkUpdateProducts } from '../application/use-cases/bulk-update-products.js';
import { CreateProduct } from '../application/use-cases/create-product.js';
import { DeleteProduct } from '../application/use-cases/delete-product.js';
import {
  ExportPriceList,
  ExportProducts,
  GetProduct,
  LookupProduct,
  SearchProducts,
} from '../application/use-cases/query-products.js';
import { UpdateProduct } from '../application/use-cases/update-product.js';
import {
  bulkUpdateProductsSchema,
  createProductSchema,
  exportProductsSchema,
  listProductsSchema,
  updateProductSchema,
  type BulkUpdateProductsBody,
  type CreateProductBody,
  type ExportProductsQuery,
  type ListProductsQuery,
  type UpdateProductBody,
  lookupProductSchema,
  type LookupProductQuery,
} from './products.schemas.js';

@Controller('products')
export class ProductsController {
  constructor(
    private readonly searchProducts: SearchProducts,
    private readonly getProduct: GetProduct,
    private readonly lookupProduct: LookupProduct,
    private readonly createProduct: CreateProduct,
    private readonly updateProduct: UpdateProduct,
    private readonly deleteProduct: DeleteProduct,
    private readonly bulkUpdateProducts: BulkUpdateProducts,
    private readonly exportProducts: ExportProducts,
    private readonly exportPriceList: ExportPriceList,
  ) {}

  @Get()
  @RequireAnyPermission(
    'products.view',
    'movements.view',
    'movements.create',
    'imports.create',
    'imports.update',
  )
  list(@Query(new ZodValidationPipe(listProductsSchema)) query: ListProductsQuery) {
    const { page, pageSize, ...filters } = query;
    return this.searchProducts.execute(filters, { page, pageSize });
  }

  @Get('export')
  @RequirePermission('products.export')
  @Header('Content-Type', XLSX_CONTENT_TYPE)
  @Header('Content-Disposition', 'attachment; filename="inventario.xlsx"')
  async export(
    @CurrentAccess() access: Access,
    @Query(new ZodValidationPipe(exportProductsSchema)) query: ExportProductsQuery,
  ) {
    return new StreamableFile(await this.exportProducts.execute(query, visibilityOf(access)));
  }

  @Get('price-list/export')
  @RequirePermission('products.export', 'products.prices.view')
  @Header('Content-Type', XLSX_CONTENT_TYPE)
  @Header('Content-Disposition', 'attachment; filename="lista-de-precios.xlsx"')
  async priceList(@Query(new ZodValidationPipe(exportProductsSchema)) query: ExportProductsQuery) {
    return new StreamableFile(await this.exportPriceList.execute(query));
  }

  @Patch('bulk')
  @RequirePermission('products.update')
  bulkUpdate(@Body(new ZodValidationPipe(bulkUpdateProductsSchema)) body: BulkUpdateProductsBody) {
    return this.bulkUpdateProducts.execute(body.ids, body.changes);
  }

  /** Resolves a scanned barcode (or a typed code) to one product. Declared before :id. */
  @Get('lookup')
  @RequireAnyPermission(
    'products.view',
    'movements.view',
    'movements.create',
    'movements.transfer',
    'counts.record',
    'imports.receive',
  )
  lookup(@Query(new ZodValidationPipe(lookupProductSchema)) query: LookupProductQuery) {
    return this.lookupProduct.execute(query.code);
  }

  @Get(':id')
  @RequireAnyPermission(
    'products.view',
    'movements.view',
    'movements.create',
    'imports.create',
    'imports.update',
  )
  get(@Param('id', ParseIntPipe) id: number) {
    return this.getProduct.execute(id);
  }

  @Post()
  @RequirePermission('products.create')
  create(
    @CurrentAccess() access: Access,
    @Body(new ZodValidationPipe(createProductSchema)) body: CreateProductBody,
  ) {
    assertMoneyWritable(access, {
      costs: [body.costPen],
      prices: [body.pricePen, body.wholesalePricePen, body.wholesaleMinQty],
    });
    return this.createProduct.execute(body);
  }

  @Patch(':id')
  @RequirePermission('products.update')
  update(
    @CurrentAccess() access: Access,
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateProductSchema)) body: UpdateProductBody,
  ) {
    assertMoneyWritable(access, {
      costs: [body.costPen],
      prices: [body.pricePen, body.wholesalePricePen, body.wholesaleMinQty],
    });
    return this.updateProduct.execute(id, body);
  }

  @Delete(':id')
  @RequirePermission('products.delete')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.deleteProduct.execute(id);
  }
}
