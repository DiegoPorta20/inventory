import { Injectable } from '@nestjs/common';
import { UnitOfWork } from '../../../../shared/application/unit-of-work.js';
import { BusinessRuleError } from '../../../../shared/domain/errors.js';
import {
  DuplicateClientRequestError,
  type StockMovement,
} from '../../domain/stock-movement.js';
import { AuditTrail } from '../../../audit/application/audit-trail.js';
import { StockMovementRepository } from '../ports/stock-movement.repository.js';
import { StockLedger } from '../stock-ledger.js';

export interface TransferStockInput {
  productId: number;
  fromWarehouseId: number;
  toWarehouseId: number;
  quantity: number;
  note?: string | null;
  /** Sending the same value twice transfers once. */
  clientRequestId?: string;
}

export interface TransferResult {
  out: StockMovement;
  in: StockMovement;
}

const inRequestId = (requestId: string): string => `${requestId}:in`;

/** Moves units between two warehouses: an OUT and an IN movement, so the product total is unchanged. */
@Injectable()
export class TransferStock {
  constructor(
    private readonly ledger: StockLedger,
    private readonly movements: StockMovementRepository,
    private readonly uow: UnitOfWork,
    private readonly audit: AuditTrail,
  ) {}

  async execute(input: TransferStockInput, userId: number): Promise<TransferResult> {
    if (input.fromWarehouseId === input.toWarehouseId) {
      throw new BusinessRuleError(
        'SAME_WAREHOUSE',
        'The origin and destination warehouses must be different',
      );
    }
    const requestId = input.clientRequestId;
    if (requestId) {
      const previous = await this.previous(requestId);
      if (previous) return previous;
    }

    try {
      return await this.uow.run(async () => {
        const out = await this.ledger.apply({
          productId: input.productId,
          type: 'OUT',
          reason: 'TRANSFER_OUT',
          delta: -input.quantity,
          warehouseId: input.fromWarehouseId,
          clientRequestId: requestId ?? null,
          referenceType: 'TRANSFER',
          note: input.note ?? null,
          userId,
        });
        const received = await this.ledger.apply({
          productId: input.productId,
          type: 'IN',
          reason: 'TRANSFER_IN',
          delta: input.quantity,
          warehouseId: input.toWarehouseId,
          clientRequestId: requestId ? inRequestId(requestId) : null,
          referenceType: 'TRANSFER',
          referenceId: out.id,
          note: input.note ?? null,
          userId,
        });
        this.audit.note({
          entityType: 'products',
          entityId: input.productId,
          summary: `Transfer of ${input.quantity} (warehouse ${input.fromWarehouseId} to ${input.toWarehouseId})`,
        });
        return { out, in: received };
      });
    } catch (error) {
      if (error instanceof DuplicateClientRequestError && requestId) {
        const previous = await this.previous(requestId);
        if (previous) return previous;
      }
      throw error;
    }
  }

  private async previous(requestId: string): Promise<TransferResult | null> {
    const out = await this.movements.findByClientRequestId(requestId);
    const received = await this.movements.findByClientRequestId(inRequestId(requestId));
    return out && received ? { out, in: received } : null;
  }
}
