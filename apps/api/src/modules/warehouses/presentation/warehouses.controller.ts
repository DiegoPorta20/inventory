import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  RequireAnyPermission,
  RequirePermission,
} from '../../../shared/presentation/decorators.js';
import { ZodValidationPipe } from '../../../shared/presentation/zod-validation.pipe.js';
import {
  CreateWarehouse,
  GetProductWarehouseStock,
  ListWarehouses,
  UpdateWarehouse,
} from '../application/use-cases/warehouse-use-cases.js';
import {
  createWarehouseSchema,
  listWarehousesSchema,
  updateWarehouseSchema,
  type CreateWarehouseBody,
  type ListWarehousesQuery,
  type UpdateWarehouseBody,
} from './warehouses.schemas.js';

@Controller()
export class WarehousesController {
  constructor(
    private readonly listWarehouses: ListWarehouses,
    private readonly createWarehouse: CreateWarehouse,
    private readonly updateWarehouse: UpdateWarehouse,
    private readonly productStock: GetProductWarehouseStock,
  ) {}

  /** Several screens need the list to pick a warehouse, so any stock-related permission reads it. */
  @Get('warehouses')
  @RequireAnyPermission(
    'warehouses.view',
    'movements.view',
    'movements.create',
    'movements.transfer',
    'counts.create',
    'imports.receive',
    'products.view',
  )
  list(@Query(new ZodValidationPipe(listWarehousesSchema)) query: ListWarehousesQuery) {
    return this.listWarehouses.execute(query);
  }

  @Post('warehouses')
  @RequirePermission('warehouses.manage')
  create(@Body(new ZodValidationPipe(createWarehouseSchema)) body: CreateWarehouseBody) {
    return this.createWarehouse.execute(body);
  }

  @Patch('warehouses/:id')
  @RequirePermission('warehouses.manage')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateWarehouseSchema)) body: UpdateWarehouseBody,
  ) {
    return this.updateWarehouse.execute(id, body);
  }

  @Get('products/:id/warehouse-stock')
  @RequireAnyPermission('products.view', 'warehouses.view')
  stockOfProduct(@Param('id', ParseIntPipe) id: number) {
    return this.productStock.execute(id);
  }
}
