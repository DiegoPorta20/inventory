import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { startWith } from 'rxjs';
import { errorMessage } from '../../../core/http/api-utils';
import { UNIT_LABELS } from '../../../shared/models/labels';
import type { ProductListItem, ProductWarehouseStock } from '../../../shared/models/models';
import { FORMAT_PIPES } from '../../../shared/pipes/format.pipes';
import { DialogFrameComponent } from '../../../shared/ui/dialog-frame.component';
import { FieldComponent } from '../../../shared/ui/layout.components';
import { ProductPickerComponent } from '../../../shared/ui/product-picker.component';
import { ToastService } from '../../../shared/ui/toast.service';
import { RequestIdTracker, validateTransfer } from '../warehouse-rules';
import { WarehousesApi } from '../warehouses.api';

type TransferProduct = Pick<ProductListItem, 'id' | 'code' | 'name' | 'unit'>;

export interface TransferStockData {
  product?: TransferProduct;
}

/** Opens the transfer dialog; resolves to true when the units were moved. */
export function openTransferStock(dialog: Dialog, data: TransferStockData = {}) {
  return dialog.open<boolean, TransferStockData>(TransferStockDialog, {
    data,
    ariaModal: true,
    autoFocus: 'first-tabbable',
  });
}

@Component({
  selector: 'app-transfer-stock-dialog',
  imports: [
    ReactiveFormsModule,
    DialogFrameComponent,
    FieldComponent,
    ProductPickerComponent,
    FORMAT_PIPES,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog-frame
      title="Transferir stock"
      subtitle="Mueve unidades de un almacén a otro. El stock total no cambia."
      width="34rem"
    >
      <form
        id="transfer-form"
        class="space-y-4"
        [formGroup]="form"
        (ngSubmit)="submit()"
        novalidate
      >
        @if (product(); as p) {
          <div
            class="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-slate-800">{{ p.name }}</p>
              <p class="text-xs text-slate-500">{{ p.code }}</p>
            </div>
            @if (!data.product) {
              <button type="button" class="btn btn-ghost btn-sm" (click)="product.set(null)">
                Cambiar
              </button>
            }
          </div>
        } @else {
          <ui-field
            label="Producto"
            for="transfer-product"
            [required]="true"
            [error]="errors()['product']"
          >
            <app-product-picker inputId="transfer-product" (selected)="product.set($event)" />
          </ui-field>
        }

        @if (product() && stock.isLoading()) {
          <p class="text-sm text-slate-500" role="status">Cargando stock por almacén…</p>
        } @else if (product() && stock.error()) {
          <p
            class="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
            role="alert"
          >
            No se pudo cargar el stock por almacén.
            <button type="button" class="underline" (click)="stock.reload()">Reintentar</button>
          </p>
        } @else if (product() && options().length < 2) {
          <p class="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600" role="status">
            Se necesitan al menos dos almacenes activos para transferir.
          </p>
        }

        <div class="grid gap-4 sm:grid-cols-2">
          <ui-field label="Origen" for="transfer-from" [required]="true" [error]="errors()['from']">
            <select id="transfer-from" class="input" formControlName="fromWarehouseId">
              <option [ngValue]="null" disabled>Selecciona…</option>
              @for (w of options(); track w.warehouseId) {
                <option [ngValue]="w.warehouseId">
                  {{ w.warehouseName }} ({{ w.quantity | quantity }})
                </option>
              }
            </select>
          </ui-field>
          <ui-field label="Destino" for="transfer-to" [required]="true" [error]="errors()['to']">
            <select id="transfer-to" class="input" formControlName="toWarehouseId">
              <option [ngValue]="null" disabled>Selecciona…</option>
              @for (w of destinations(); track w.warehouseId) {
                <option [ngValue]="w.warehouseId">
                  {{ w.warehouseName }} ({{ w.quantity | quantity }})
                </option>
              }
            </select>
          </ui-field>
        </div>

        <ui-field
          label="Cantidad"
          for="transfer-qty"
          [required]="true"
          [error]="errors()['quantity']"
        >
          <input
            id="transfer-qty"
            class="input"
            type="number"
            min="1"
            step="1"
            inputmode="numeric"
            formControlName="quantity"
          />
        </ui-field>

        @if (available() !== null && product(); as p) {
          <p
            class="rounded-lg px-3 py-2 text-sm"
            [class]="exceeds() ? 'bg-rose-50 text-rose-700' : 'bg-slate-50 text-slate-600'"
            aria-live="polite"
          >
            Disponible en el origen:
            <strong class="tabular-nums">{{ available() | quantity }}</strong>
            {{ unitLabels[p.unit] }}
            @if (exceeds()) {
              · Stock insuficiente
            }
          </p>
        }

        <ui-field label="Nota" for="transfer-note">
          <textarea
            id="transfer-note"
            class="input"
            rows="2"
            formControlName="note"
            maxlength="500"
          ></textarea>
        </ui-field>

        @if (serverError()) {
          <p
            class="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
            role="alert"
          >
            {{ serverError() }}
          </p>
        }
      </form>

      <ng-container dialog-actions>
        <button type="button" class="btn btn-secondary" (click)="ref.close(false)">Cancelar</button>
        <button type="submit" form="transfer-form" class="btn btn-primary" [disabled]="pending()">
          {{ pending() ? 'Transfiriendo.' : 'Transferir' }}
        </button>
      </ng-container>
    </ui-dialog-frame>
  `,
})
export class TransferStockDialog {
  protected readonly data = inject<TransferStockData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly api = inject(WarehousesApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly requestId = new RequestIdTracker();

  protected readonly unitLabels = UNIT_LABELS;
  protected readonly product = signal<TransferProduct | null>(this.data.product ?? null);
  protected readonly pending = signal(false);
  protected readonly attempted = signal(false);
  protected readonly serverError = signal<string | null>(null);

  protected readonly form = this.fb.group({
    fromWarehouseId: [null as number | null],
    toWarehouseId: [null as number | null],
    quantity: [null as number | null],
    note: [''],
  });

  private readonly from = toSignal(
    this.form.controls.fromWarehouseId.valueChanges.pipe(
      startWith(this.form.controls.fromWarehouseId.value),
    ),
    { requireSync: true },
  );
  private readonly to = toSignal(
    this.form.controls.toWarehouseId.valueChanges.pipe(
      startWith(this.form.controls.toWarehouseId.value),
    ),
    { requireSync: true },
  );
  private readonly quantity = toSignal(
    this.form.controls.quantity.valueChanges.pipe(startWith(this.form.controls.quantity.value)),
    { requireSync: true },
  );

  protected readonly stock = rxResource<ProductWarehouseStock[], number | undefined>({
    params: () => this.product()?.id,
    stream: ({ params }) => this.api.productStock(params),
  });

  protected readonly options = computed(() =>
    this.stock.hasValue() ? this.stock.value().filter((w) => w.isActive) : [],
  );
  protected readonly destinations = computed(() =>
    this.options().filter((w) => w.warehouseId !== this.from()),
  );
  protected readonly available = computed<number | null>(
    () => this.options().find((w) => w.warehouseId === this.from())?.quantity ?? null,
  );
  protected readonly exceeds = computed(() => {
    const available = this.available();
    return available !== null && Number(this.quantity()) > available;
  });

  protected readonly errors = computed<Record<string, string>>(() => {
    if (!this.attempted()) return {};
    return validateTransfer({
      productId: this.product()?.id ?? null,
      fromWarehouseId: this.from(),
      toWarehouseId: this.to(),
      quantity: this.quantity(),
      available: this.available(),
    });
  });

  constructor() {
    // Starts from the warehouse that holds stock (the default one first) and a different destination.
    effect(() => {
      const options = this.options();
      if (options.length === 0) return;
      const fromControl = this.form.controls.fromWarehouseId;
      if (!options.some((w) => w.warehouseId === fromControl.value)) {
        const origin = options.find((w) => w.quantity > 0) ?? options[0];
        fromControl.setValue(origin.warehouseId);
      }
    });
    effect(() => {
      const destinations = this.destinations();
      const toControl = this.form.controls.toWarehouseId;
      if (!destinations.some((w) => w.warehouseId === toControl.value)) {
        toControl.setValue(destinations[0]?.warehouseId ?? null);
      }
    });
  }

  protected submit(): void {
    this.attempted.set(true);
    if (this.pending()) return;
    const value = this.form.getRawValue();
    const product = this.product();
    const issues = validateTransfer({
      productId: product?.id ?? null,
      fromWarehouseId: value.fromWarehouseId,
      toWarehouseId: value.toWarehouseId,
      quantity: value.quantity,
      available: this.available(),
    });
    if (Object.keys(issues).length > 0 || !product) return;

    this.pending.set(true);
    this.serverError.set(null);
    this.api
      .transfer({
        productId: product.id,
        fromWarehouseId: Number(value.fromWarehouseId),
        toWarehouseId: Number(value.toWarehouseId),
        quantity: Number(value.quantity),
        note: value.note.trim() || null,
        clientRequestId: this.requestId.current,
      })
      .subscribe({
        next: () => {
          this.toast.success('Transferencia registrada.');
          this.ref.close(true);
        },
        error: (error: unknown) => {
          this.requestId.failed(error);
          this.pending.set(false);
          this.serverError.set(errorMessage(error));
        },
      });
  }
}
