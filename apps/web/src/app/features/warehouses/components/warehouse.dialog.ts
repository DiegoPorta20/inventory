import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { fieldErrors } from '../../../core/http/api-utils';
import type { WarehouseSummary } from '../../../shared/models/models';
import { DialogFrameComponent } from '../../../shared/ui/dialog-frame.component';
import { FieldComponent } from '../../../shared/ui/layout.components';
import { ToastService } from '../../../shared/ui/toast.service';
import { warehouseErrorMessage } from '../warehouse-rules';
import { WarehousesApi } from '../warehouses.api';

export interface WarehouseDialogData {
  warehouse?: WarehouseSummary;
}

/** Opens the create/edit dialog; resolves to true when a warehouse was saved. */
export function openWarehouseDialog(dialog: Dialog, data: WarehouseDialogData = {}) {
  return dialog.open<boolean, WarehouseDialogData>(WarehouseDialog, {
    data,
    ariaModal: true,
    autoFocus: 'first-tabbable',
  });
}

@Component({
  selector: 'app-warehouse-dialog',
  imports: [ReactiveFormsModule, DialogFrameComponent, FieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog-frame [title]="isEdit ? 'Editar almacén' : 'Nuevo almacén'" width="30rem">
      <form
        id="warehouse-form"
        class="space-y-4"
        [formGroup]="form"
        (ngSubmit)="submit()"
        novalidate
      >
        <ui-field
          label="Nombre"
          for="warehouse-name"
          [required]="true"
          [error]="nameError() ?? errors()['name']"
        >
          <input
            id="warehouse-name"
            class="input"
            formControlName="name"
            maxlength="120"
            autocomplete="off"
          />
        </ui-field>

        <ui-field
          label="Código (opcional)"
          for="warehouse-code"
          hint="Abreviatura corta, p. ej. ALM-2."
          [error]="errors()['code']"
        >
          <input
            id="warehouse-code"
            class="input"
            formControlName="code"
            maxlength="20"
            autocomplete="off"
          />
        </ui-field>

        <ui-field
          label="Dirección (opcional)"
          for="warehouse-address"
          [error]="errors()['address']"
        >
          <input
            id="warehouse-address"
            class="input"
            formControlName="address"
            maxlength="255"
            autocomplete="off"
          />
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
        <button type="submit" form="warehouse-form" class="btn btn-primary" [disabled]="pending()">
          {{ pending() ? 'Guardando.' : 'Guardar' }}
        </button>
      </ng-container>
    </ui-dialog-frame>
  `,
})
export class WarehouseDialog {
  protected readonly data = inject<WarehouseDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly api = inject(WarehousesApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly isEdit = !!this.data.warehouse;
  protected readonly pending = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});

  protected readonly form = this.fb.group({
    name: [this.data.warehouse?.name ?? '', [Validators.required, Validators.maxLength(120)]],
    code: [this.data.warehouse?.code ?? '', [Validators.maxLength(20)]],
    address: [this.data.warehouse?.address ?? '', [Validators.maxLength(255)]],
  });

  protected nameError(): string | null {
    const control = this.form.controls.name;
    return control.touched && !control.value.trim() ? 'Ingresa el nombre del almacén.' : null;
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    const value = this.form.getRawValue();
    if (!value.name.trim() || this.form.invalid || this.pending()) return;

    const payload = {
      name: value.name.trim(),
      code: value.code.trim() || null,
      address: value.address.trim() || null,
    };

    this.pending.set(true);
    this.serverError.set(null);
    this.errors.set({});

    const request = this.data.warehouse
      ? this.api.update(this.data.warehouse.id, payload)
      : this.api.create(payload);

    request.subscribe({
      next: () => {
        this.toast.success(this.isEdit ? 'Almacén actualizado.' : 'Almacén creado.');
        this.ref.close(true);
      },
      error: (error: unknown) => {
        this.pending.set(false);
        this.errors.set(fieldErrors(error));
        this.serverError.set(warehouseErrorMessage(error));
      },
    });
  }
}
