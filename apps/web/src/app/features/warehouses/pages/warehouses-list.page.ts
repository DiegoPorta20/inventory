import { Dialog } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { CanDirective } from '../../../core/config/can.directive';
import { errorMessage } from '../../../core/http/api-utils';
import type { WarehouseSummary } from '../../../shared/models/models';
import { FORMAT_PIPES } from '../../../shared/pipes/format.pipes';
import { BadgeComponent } from '../../../shared/ui/badge.components';
import { ConfirmService } from '../../../shared/ui/confirm.service';
import { IconComponent } from '../../../shared/ui/icon.component';
import { PageHeaderComponent } from '../../../shared/ui/layout.components';
import {
  EmptyStateComponent,
  ErrorStateComponent,
  TableSkeletonComponent,
} from '../../../shared/ui/states.components';
import { ToastService } from '../../../shared/ui/toast.service';
import { openWarehouseDialog } from '../components/warehouse.dialog';
import { WarehouseDirectory } from '../warehouse.directory';
import { WarehousesApi, type WarehousePatch } from '../warehouses.api';

@Component({
  selector: 'app-warehouses-list-page',
  imports: [
    CanDirective,
    FORMAT_PIPES,
    BadgeComponent,
    IconComponent,
    PageHeaderComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    TableSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Almacenes"
      subtitle="Lugares donde se guarda el stock. Cada movimiento, conteo y recepción indica su almacén."
    >
      <button
        *appCan="'warehouses.manage'"
        type="button"
        class="btn btn-primary magnetic"
        (click)="openCreate()"
      >
        <ui-icon name="plus" [size]="4" /> Nuevo almacén
      </button>
    </ui-page-header>

    <div class="card">
      @if (warehouses.isLoading()) {
        <ui-table-skeleton [rows]="4" [cols]="6" />
      } @else if (warehouses.error()) {
        <ui-error-state [message]="errorText()">
          <button type="button" class="btn btn-secondary" (click)="warehouses.reload()">
            Reintentar
          </button>
        </ui-error-state>
      } @else if (rows().length === 0) {
        <ui-empty-state
          icon="home"
          title="No hay almacenes"
          description="Crea un almacén para guardar y transferir stock entre ubicaciones."
        >
          <button
            *appCan="'warehouses.manage'"
            type="button"
            class="btn btn-primary"
            (click)="openCreate()"
          >
            <ui-icon name="plus" [size]="4" /> Nuevo almacén
          </button>
        </ui-empty-state>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">Almacén</th>
                <th scope="col">Código</th>
                <th scope="col">Dirección</th>
                <th scope="col" class="num">Productos</th>
                <th scope="col" class="num">Unidades</th>
                <th scope="col">Estado</th>
                <th scope="col"><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              @for (w of rows(); track w.id) {
                <tr [class.opacity-60]="!w.isActive">
                  <td class="font-medium text-slate-800">{{ w.name }}</td>
                  <td class="text-slate-600">{{ w.code ?? '-' }}</td>
                  <td class="max-w-xs truncate text-slate-600" [title]="w.address ?? ''">
                    {{ w.address ?? '-' }}
                  </td>
                  <td class="num">{{ w.productCount | quantity }}</td>
                  <td class="num">{{ w.units | quantity }}</td>
                  <td>
                    <div class="flex flex-wrap gap-1">
                      @if (w.isDefault) {
                        <ui-badge tone="brand">Predeterminado</ui-badge>
                      }
                      <ui-badge [tone]="w.isActive ? 'success' : 'neutral'">
                        {{ w.isActive ? 'Activo' : 'Inactivo' }}
                      </ui-badge>
                    </div>
                  </td>
                  <td>
                    <div class="flex flex-wrap items-center justify-end gap-1">
                      <button
                        *appCan="'warehouses.manage'"
                        type="button"
                        class="btn btn-ghost btn-icon"
                        [attr.aria-label]="'Editar ' + w.name"
                        (click)="openEdit(w)"
                      >
                        <ui-icon name="edit" [size]="4" />
                      </button>
                      @if (w.isActive && !w.isDefault) {
                        <button
                          *appCan="'warehouses.manage'"
                          type="button"
                          class="btn btn-ghost btn-sm"
                          [disabled]="busyId() === w.id"
                          (click)="makeDefault(w)"
                        >
                          Hacer predeterminado
                        </button>
                        <button
                          *appCan="'warehouses.manage'"
                          type="button"
                          class="btn btn-ghost btn-sm text-rose-600"
                          [disabled]="busyId() === w.id"
                          (click)="deactivate(w)"
                        >
                          Desactivar
                        </button>
                      } @else if (!w.isActive) {
                        <button
                          *appCan="'warehouses.manage'"
                          type="button"
                          class="btn btn-ghost btn-sm"
                          [disabled]="busyId() === w.id"
                          (click)="reactivate(w)"
                        >
                          Reactivar
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class WarehousesListPage {
  private readonly api = inject(WarehousesApi);
  private readonly directory = inject(WarehouseDirectory);
  private readonly dialog = inject(Dialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly busyId = signal<number | null>(null);

  protected readonly warehouses = rxResource<WarehouseSummary[], void>({
    stream: () => this.api.list(),
  });

  protected readonly rows = computed(() =>
    this.warehouses.hasValue() ? this.warehouses.value() : [],
  );
  protected readonly errorText = computed(() => errorMessage(this.warehouses.error()));

  protected openCreate(): void {
    this.afterClose(openWarehouseDialog(this.dialog));
  }

  protected openEdit(warehouse: WarehouseSummary): void {
    this.afterClose(openWarehouseDialog(this.dialog, { warehouse }));
  }

  private afterClose(ref: ReturnType<typeof openWarehouseDialog>): void {
    ref.closed.subscribe((saved) => {
      if (saved) this.changed();
    });
  }

  private changed(): void {
    this.warehouses.reload();
    this.directory.refresh();
  }

  protected makeDefault(warehouse: WarehouseSummary): void {
    this.patch(
      warehouse,
      { isDefault: true },
      `"${warehouse.name}" ahora es el almacén predeterminado.`,
    );
  }

  protected reactivate(warehouse: WarehouseSummary): void {
    this.patch(warehouse, { isActive: true }, `"${warehouse.name}" se reactivó.`);
  }

  protected async deactivate(warehouse: WarehouseSummary): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Desactivar almacén',
      message: `¿Desactivar "${warehouse.name}"? Dejará de aparecer al registrar movimientos, conteos y recepciones. Solo se puede desactivar si no tiene stock.`,
      confirmLabel: 'Desactivar',
      danger: true,
    });
    if (ok) this.patch(warehouse, { isActive: false }, `"${warehouse.name}" se desactivó.`);
  }

  private patch(warehouse: WarehouseSummary, patch: WarehousePatch, success: string): void {
    if (this.busyId() !== null) return;
    this.busyId.set(warehouse.id);
    this.api.update(warehouse.id, patch).subscribe({
      next: () => {
        this.busyId.set(null);
        this.toast.success(success);
        this.changed();
      },
      error: (error: unknown) => {
        this.busyId.set(null);
        this.toast.error(errorMessage(error));
      },
    });
  }
}
