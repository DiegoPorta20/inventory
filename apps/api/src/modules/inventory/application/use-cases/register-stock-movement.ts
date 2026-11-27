import { Injectable } from '@nestjs/common';
import { BusinessRuleError } from '../../../../shared/domain/errors.js';
import {
  assertManualReason,
  DuplicateClientRequestError,
  signedDelta,
  type MovementReason,
  type MovementType,
  type StockMovement,
} from '../../domain/stock-movement.js';
import { AuditTrail } from '../../../audit/application/audit-trail.js';
import { StockMovementRepository } from '../ports/stock-movement.repository.js';
import { StockLedger } from '../stock-ledger.js';

export interface RegisterStockMovementInput {
  productId: number;
  type: MovementType;
  reason: MovementReason;
  quantity: number;
  warehouseId?: number;
  /** Chosen by the client; sending the same value twice registers the movement once. */
  clientRequestId?: string;
  unitPricePen?: number | null;
  counterparty?: string | null;
  note?: string | null;
  occurredAt?: Date;
}

@Injectable()
export class RegisterStockMovement {
  constructor(
    private readonly ledger: StockLedger,
    private readonly movements: StockMovementRepository,
    private readonly audit: AuditTrail,
  ) {}

  async execute(input: RegisterStockMovementInput, userId: number): Promise<StockMovement> {
    assertManualReason(input.type, input.reason);
    if (input.occurredAt && input.occurredAt.getTime() > Date.now() + 60_000) {
      throw new BusinessRuleError('FUTURE_MOVEMENT', 'Movement date cannot be in the future');
    }

    if (input.clientRequestId) {
      const previous = await this.movements.findByClientRequestId(input.clientRequestId);
      if (previous) return previous;
    }
    try {
      const movement = await this.ledger.apply({
        productId: input.productId,
        type: input.type,
        reason: input.reason,
        delta: signedDelta(input.type, input.quantity),
        warehouseId: input.warehouseId,
        clientRequestId: input.clientRequestId ?? null,
        unitPricePen: input.unitPricePen ?? null,
        counterparty: input.counterparty ?? null,
        note: input.note ?? null,
        occurredAt: input.occurredAt,
        userId,
      });
      this.audit.note({
        entityType: 'products',
        entityId: input.productId,
        summary: `${movement.type} ${Math.abs(movement.quantity)} (${movement.reason})`,
      });
      return movement;
    } catch (error) {
      // Two identical requests raced; the transaction of this one was rolled back.
      if (error instanceof DuplicateClientRequestError && input.clientRequestId) {
        const previous = await this.movements.findByClientRequestId(input.clientRequestId);
        if (previous) return previous;
      }
      throw error;
    }
  }
}
