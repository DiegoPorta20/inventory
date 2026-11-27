import { Dialog } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { CanDirective } from '../../../core/config/can.directive';
import { UNIT_LABELS } from '../../../shared/models/labels';
import type { ProductListItem, ProductWarehouseStock } from '../../../shared/models/models';
import { FORMAT_PIPES } from '../../../shared/pipes/format.pipes';
import { BadgeComponent } from '../../../shared/ui/badge.components';
import { IconComponent } from '../../../shared/ui/icon.component';
import { WarehousesApi } from '../warehouses.api';
import { openTransferStock } from './transfer-stock.dialog';

export type StockCardProduct = Pick<ProductListItem, 'id' | 'code' | 'name' | 'unit' | 'stock'>;

/** Stock of one product in each warehouse; renders nothing when the company has a single one. */
@Component({
  selector: 'app-product-warehouse-stock-card',
  imports: [CanDirective, FORMAT_PIPES, BadgeComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (rows().length > 1) {
      <section class="card mt-4 p-4" aria-labelledby="warehouse-stock-title">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="warehouse-stock-title" class="section-title">Stock por almacén</h2>
          <button
            *appCan="'movements.transfer'"
            type="button"
            class="btn btn-secondary btn-sm"
            (click)="transfer()"
          >
            <ui-icon name="swap" [size]="4" /> Transferir
          </button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">Almacén</th>
                <th scope="col" class="num">Cantidad</th>
              </tr>
            </thead>
            <tbody>
              @for (w of rows(); track w.warehouseId) {
                <tr>
                  <td>
                    <span class="font-medium text-slate-800">{{ w.warehouseName }}</span>
                    @if (w.isDefault) {
                      <ui-badge tone="brand">Predeterminado</ui-badge>
                    }
                  </td>
                  <td class="num font-medium">
                    {{ w.quantity | quantity }} {{ unitLabels[product().unit] }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
})
export class ProductWarehouseStockCard {
  private readonly api = inject(WarehousesApi);
  private readonly dialog = inject(Dialog);

  readonly product = input.required<StockCardProduct>();
  /** Emits after a transfer so the page can reload its own data. */
  readonly transferred = output<void>();

  protected readonly unitLabels = UNIT_LABELS;

  // The total is part of the params so the card reloads when the page reloads the product.
  protected readonly stock = rxResource<ProductWarehouseStock[], { id: number; total: number }>({
    params: () => ({ id: this.product().id, total: this.product().stock }),
    stream: ({ params }) => this.api.productStock(params.id),
  });

  protected readonly rows = computed(() =>
    this.stock.hasValue() ? this.stock.value().filter((w) => w.isActive || w.quantity > 0) : [],
  );

  protected async transfer(): Promise<void> {
    const { id, code, name, unit } = this.product();
    const done = await firstValueFrom(
      openTransferStock(this.dialog, { product: { id, code, name, unit } }).closed,
      {
        defaultValue: false,
      },
    );
    if (done) {
      this.stock.reload();
      this.transferred.emit();
    }
  }
}
