import { describe, expect, it } from 'vitest';
import type { UnitOfWork } from '../../../../shared/application/unit-of-work.js';
import { AuditTrail } from '../../../audit/application/audit-trail.js';
import { DuplicateClientRequestError, type StockMovement } from '../../domain/stock-movement.js';
import type { StockMovementRepository } from '../ports/stock-movement.repository.js';
import type { LedgerEntry, StockLedger } from '../stock-ledger.js';
import { TransferStock } from './transfer-stock.js';

const aMovement = (id: number, entry: LedgerEntry): StockMovement => ({
  id,
  productId: entry.productId,
  type: entry.type,
  reason: entry.reason,
  quantity: entry.delta,
  stockAfter: 10,
  warehouseId: entry.warehouseId ?? null,
  clientRequestId: entry.clientRequestId ?? null,
  unitPricePen: null,
  counterparty: null,
  referenceType: entry.referenceType ?? null,
  referenceId: entry.referenceId ?? null,
  note: null,
  userId: 1,
  occurredAt: new Date(),
  createdAt: new Date(),
});

function setup() {
  const stored: StockMovement[] = [];
  const ledger = {
    apply: async (entry: LedgerEntry) => {
      if (entry.clientRequestId && stored.some((m) => m.clientRequestId === entry.clientRequestId)) {
        throw new DuplicateClientRequestError();
      }
      const movement = aMovement(stored.length + 1, entry);
      stored.push(movement);
      return movement;
    },
  } as unknown as StockLedger;
  const movements = {
    findByClientRequestId: async (id: string) => stored.find((m) => m.clientRequestId === id) ?? null,
  } as unknown as StockMovementRepository;
  const uow = { run: <T>(work: () => Promise<T>) => work() } as unknown as UnitOfWork;
  return { stored, useCase: new TransferStock(ledger, movements, uow, new AuditTrail()) };
}

const input = { productId: 1, fromWarehouseId: 1, toWarehouseId: 2, quantity: 3 };

describe('TransferStock', () => {
  it('records an OUT in the origin and an IN in the destination, linked together', async () => {
    const { useCase } = setup();
    const result = await useCase.execute(input, 1);
    expect(result.out).toMatchObject({ type: 'OUT', quantity: -3, warehouseId: 1 });
    expect(result.in).toMatchObject({ type: 'IN', quantity: 3, warehouseId: 2, referenceId: result.out.id });
  });

  it('rejects a transfer to the same warehouse', async () => {
    const { useCase } = setup();
    await expect(useCase.execute({ ...input, toWarehouseId: 1 }, 1)).rejects.toMatchObject({
      code: 'SAME_WAREHOUSE',
    });
  });

  it('does not transfer twice when the client retries with the same request id', async () => {
    const { useCase, stored } = setup();
    const first = await useCase.execute({ ...input, clientRequestId: 'retry-0001-abcdef' }, 1);
    const second = await useCase.execute({ ...input, clientRequestId: 'retry-0001-abcdef' }, 1);
    expect(second.out.id).toBe(first.out.id);
    expect(second.in.id).toBe(first.in.id);
    expect(stored).toHaveLength(2);
  });
});