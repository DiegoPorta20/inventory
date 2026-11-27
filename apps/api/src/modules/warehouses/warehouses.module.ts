import { Module } from '@nestjs/common';
import { ProductsModule } from '../products/products.module.js';
import { WarehouseRepository } from './application/ports/warehouse.repository.js';
import {
  CreateWarehouse,
  GetProductWarehouseStock,
  ListWarehouses,
  UpdateWarehouse,
} from './application/use-cases/warehouse-use-cases.js';
import { DrizzleWarehouseRepository } from './infrastructure/drizzle-warehouse.repository.js';
import { WarehousesController } from './presentation/warehouses.controller.js';

@Module({
  imports: [ProductsModule],
  controllers: [WarehousesController],
  providers: [
    ListWarehouses,
    CreateWarehouse,
    UpdateWarehouse,
    GetProductWarehouseStock,
    { provide: WarehouseRepository, useClass: DrizzleWarehouseRepository },
  ],
  exports: [WarehouseRepository],
})
export class WarehousesModule {}
