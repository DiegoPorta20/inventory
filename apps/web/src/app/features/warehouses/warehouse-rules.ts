import { HttpErrorResponse } from '@angular/common/http';
import { apiError, errorMessage } from '../../core/http/api-utils';
import type { MovementType, WarehouseSummary } from '../../shared/models/models';

type WarehouseRef = Pick<WarehouseSummary, 'id' | 'isDefault' | 'isActive'>;

/** The API accepts 8-50 characters of letters, digits, "-" and "_". */
export function newClientRequestId(uuid: () => string = () => crypto.randomUUID()): string {
  return uuid().replace(/-/g, '').slice(0, 50);
}

/** A failure that says nothing about whether the server registered the request. */
export function isInconclusive(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500);
}

/**
 * Keeps one request id while a submit may have reached the server, so retrying it cannot register
 * twice, and issues a new one once the server has answered with a definitive error.
 */
export class RequestIdTracker {
  private id: string;

  constructor(private readonly generate: () => string = newClientRequestId) {
    this.id = generate();
  }

  get current(): string {
    return this.id;
  }

  failed(error: unknown): void {
    if (!isInconclusive(error)) this.id = this.generate();
  }
}

/** The default warehouse if it is active, otherwise the first active one. */
export function defaultWarehouseId(warehouses: readonly WarehouseRef[]): number | null {
  const active = warehouses.filter((w) => w.isActive);
  return (active.find((w) => w.isDefault) ?? active[0])?.id ?? null;
}

/** Change of the warehouse quantity produced by a movement. */
export function movementDelta(type: MovementType, quantity: number): number {
  return type === 'OUT' ? -quantity : quantity;
}

export interface TransferDraft {
  productId: number | null;
  fromWarehouseId: number | null;
  toWarehouseId: number | null;
  quantity: number | null;
  /** Units the origin holds; null while unknown. */
  available: number | null;
}

export type TransferField = 'product' | 'from' | 'to' | 'quantity';

export function validateTransfer(draft: TransferDraft): Partial<Record<TransferField, string>> {
  const errors: Partial<Record<TransferField, string>> = {};
  if (!draft.productId) errors.product = 'Selecciona un producto.';
  if (!draft.fromWarehouseId) errors.from = 'Elige el almacén de origen.';
  if (!draft.toWarehouseId) {
    errors.to = 'Elige el almacén de destino.';
  } else if (draft.toWarehouseId === draft.fromWarehouseId) {
    errors.to = 'El destino debe ser distinto del origen.';
  }

  const quantity = Number(draft.quantity);
  if (!draft.quantity || !Number.isInteger(quantity) || quantity < 1) {
    errors.quantity = 'Ingresa una cantidad entera mayor que cero.';
  } else if (draft.available !== null && quantity > draft.available) {
    errors.quantity = `El origen solo tiene ${draft.available.toLocaleString('es-PE')} disponibles.`;
  }
  return errors;
}

/** Counts made before warehouses existed carry no warehouse: they belong to the default one. */
export function countWarehouseName(
  name: string | null | undefined,
  defaultName: string | null,
): string {
  return name ?? defaultName ?? 'Principal';
}

/** Message for a failed movement; names the chosen warehouse once the company has several. */
export function movementErrorMessage(error: unknown, severalWarehouses: boolean): string {
  if (severalWarehouses && apiError(error)?.code === 'INSUFFICIENT_STOCK') {
    return 'El almacén elegido no tiene stock suficiente para esta salida.';
  }
  return errorMessage(error);
}

/** Message for a failed warehouse create/update. */
export function warehouseErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === 409) {
    return 'Ya existe un almacén con ese nombre.';
  }
  return errorMessage(error);
}
