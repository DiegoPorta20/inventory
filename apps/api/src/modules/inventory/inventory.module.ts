import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module.js';
import { ProductsModule } from '../products/products.module.js';
import { WarehousesModule } from '../warehouses/warehouses.module.js';
import { StockCountRepository } from './application/ports/stock-count.repository.js';
import { StockMovementRepository } from './application/ports/stock-movement.repository.js';
import { StockLedger } from './application/stock-ledger.js';
import { RegisterStockMovement } from './application/use-cases/register-stock-movement.js';
import { TransferStock } from './application/use-cases/transfer-stock.js';
import {
  ExportStockMovements,
  SearchStockMovements,
} from './application/use-cases/search-stock-movements.js';
import {
  CancelStockCount,
  CompleteStockCount,
  ConfirmPendingCountItems,
  CreateStockCount,
  GetStockCount,
  ListStockCountItems,
  ListStockCounts,
  RecordCountedQuantity,
} from './application/use-cases/stock-count-use-cases.js';
import { DrizzleStockCountRepository } from './infrastructure/drizzle-stock-count.repository.js';
import { DrizzleStockMovementRepository } from './infrastructure/drizzle-stock-movement.repository.js';
import { StockCountsController } from './presentation/stock-counts.controller.js';
import { StockMovementsController } from './presentation/stock-movements.controller.js';

@Module({
  imports: [ProductsModule, CategoriesModule, WarehousesModule],
  controllers: [StockMovementsController, StockCountsController],
  providers: [
    StockLedger,
    RegisterStockMovement,
    TransferStock,
    SearchStockMovements,
    ExportStockMovements,
    CreateStockCount,
    ListStockCounts,
    GetStockCount,
    ListStockCountItems,
    RecordCountedQuantity,
    ConfirmPendingCountItems,
    CompleteStockCount,
    CancelStockCount,
    { provide: StockMovementRepository, useClass: DrizzleStockMovementRepository },
    { provide: StockCountRepository, useClass: DrizzleStockCountRepository },
  ],
  exports: [StockLedger],
})
export class InventoryModule {}
