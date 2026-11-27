import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { toHttpParams } from '../../core/http/api-utils';
import type {
  ProductWarehouseStock,
  StockMovement,
  WarehouseSummary,
} from '../../shared/models/models';

export interface WarehouseInput {
  name: string;
  code?: string | null;
  address?: string | null;
}

export type WarehousePatch = Partial<WarehouseInput> & { isActive?: boolean; isDefault?: true };

export interface TransferInput {
  productId: number;
  fromWarehouseId: number;
  toWarehouseId: number;
  quantity: number;
  note?: string | null;
  clientRequestId?: string;
}

export interface TransferResult {
  out: StockMovement;
  in: StockMovement;
}

@Injectable({ providedIn: 'root' })
export class WarehousesApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/warehouses';

  list(filters: { isActive?: boolean } = {}): Observable<WarehouseSummary[]> {
    return this.http.get<WarehouseSummary[]>(this.base, { params: toHttpParams({ ...filters }) });
  }

  create(input: WarehouseInput): Observable<WarehouseSummary> {
    return this.http.post<WarehouseSummary>(this.base, input);
  }

  update(id: number, patch: WarehousePatch): Observable<WarehouseSummary> {
    return this.http.patch<WarehouseSummary>(`${this.base}/${id}`, patch);
  }

  productStock(productId: number): Observable<ProductWarehouseStock[]> {
    return this.http.get<ProductWarehouseStock[]>(`/api/products/${productId}/warehouse-stock`);
  }

  transfer(input: TransferInput): Observable<TransferResult> {
    return this.http.post<TransferResult>('/api/stock-movements/transfer', input);
  }
}
