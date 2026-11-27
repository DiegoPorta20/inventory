import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FORMAT_PIPES } from '../../../shared/pipes/format.pipes';
import { DateRangeFilterComponent } from '../../../shared/ui/date-range-filter.component';
import { IconComponent } from '../../../shared/ui/icon.component';
import { PageHeaderComponent } from '../../../shared/ui/layout.components';
import { PaginationComponent } from '../../../shared/ui/pagination.component';
import { SearchInputComponent } from '../../../shared/ui/search-input.component';
import {
  EmptyStateComponent,
  ErrorStateComponent,
  TableSkeletonComponent,
} from '../../../shared/ui/states.components';
import { useQueryFilters } from '../../../shared/util/query-filters';
import { UsersApi } from '../../users/users.api';
import { changeRows } from '../audit-changes';
import {
  ENTITY_TYPE_LABELS,
  describeAction,
  describeSummary,
  entityTypeLabel,
} from '../audit-describe';
import { AuditApi, type AuditFilters, type AuditLogEntry } from '../audit.api';

const PAGE_SIZE = 25;

const FILTER_DEFAULTS = {
  search: '',
  userId: 0,
  entityType: '',
  from: '',
  to: '',
  page: 1,
};

const ENTITY_OPTIONS = Object.entries(ENTITY_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

@Component({
  selector: 'app-audit-list-page',
  imports: [
    RouterLink,
    FORMAT_PIPES,
    DateRangeFilterComponent,
    IconComponent,
    PageHeaderComponent,
    PaginationComponent,
    SearchInputComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    TableSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Auditoría"
      subtitle="Quién cambió qué y cuándo. Haz clic en una fila para ver los cambios campo por campo."
    />

    <div class="card mb-4 p-4">
      <div class="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <div class="lg:col-span-2">
          <label class="label" for="audit-search">Buscar</label>
          <ui-search-input
            [value]="f().search"
            placeholder="Usuario, código de producto o detalle…"
            label="Buscar en la auditoría"
            (search)="filters.patch({ search: $event })"
          />
        </div>

        <div>
          <label class="label" for="audit-user">Usuario</label>
          <select
            id="audit-user"
            class="input input-pill"
            [value]="f().userId ? '' + f().userId : ''"
            (change)="filters.patch({ userId: +$any($event.target).value || 0 })"
          >
            <option value="">Todos</option>
            @for (user of users.value() ?? []; track user.id) {
              <option [value]="user.id">{{ user.name }}</option>
            }
          </select>
        </div>

        <div>
          <label class="label" for="audit-entity">Tipo de registro</label>
          <select
            id="audit-entity"
            class="input input-pill"
            [value]="f().entityType"
            (change)="filters.patch({ entityType: $any($event.target).value })"
          >
            <option value="">Todos</option>
            @for (option of entityOptions; track option.value) {
              <option [value]="option.value">{{ option.label }}</option>
            }
          </select>
        </div>

        <div class="lg:col-span-2">
          <p class="label">Fechas</p>
          <ui-date-range
            ariaLabel="Fechas de la auditoría"
            [from]="f().from"
            [to]="f().to"
            (rangeChange)="filters.patch($event)"
          />
        </div>
      </div>

      @if (filters.activeCount() > 0) {
        <div class="mt-3">
          <button type="button" class="btn btn-ghost btn-sm" (click)="filters.reset()">
            <ui-icon name="x" [size]="4" /> Limpiar filtros
          </button>
        </div>
      }
    </div>

    <div class="card">
      @if (logs.isLoading()) {
        <ui-table-skeleton [rows]="10" [cols]="5" />
      } @else if (logs.error()) {
        <ui-error-state>
          <button type="button" class="btn btn-secondary" (click)="logs.reload()">
            Reintentar
          </button>
        </ui-error-state>
      } @else if (data(); as page) {
        @if (page.items.length === 0) {
          <ui-empty-state
            icon="eye"
            title="Sin registros"
            [description]="
              filters.activeCount() > 0
                ? 'Ningún registro coincide con los filtros aplicados.'
                : 'Aún no hay cambios registrados en la auditoría.'
            "
          >
            @if (filters.activeCount() > 0) {
              <button type="button" class="btn btn-secondary" (click)="filters.reset()">
                Limpiar filtros
              </button>
            }
          </ui-empty-state>
        } @else {
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th scope="col" class="w-10"><span class="sr-only">Detalle</span></th>
                  <th scope="col">Fecha</th>
                  <th scope="col">Usuario</th>
                  <th scope="col">Acción</th>
                  <th scope="col">Registro</th>
                </tr>
              </thead>
              <tbody>
                @for (entry of page.items; track entry.id) {
                  <tr class="row-link" (click)="toggle(entry.id)">
                    <td (click)="$event.stopPropagation()">
                      <button
                        type="button"
                        class="btn btn-ghost btn-icon rounded-full"
                        [attr.aria-expanded]="isOpen(entry.id)"
                        [attr.aria-controls]="'audit-detail-' + entry.id"
                        [attr.aria-label]="
                          (isOpen(entry.id) ? 'Ocultar' : 'Ver') +
                          ' detalle del registro ' +
                          entry.id
                        "
                        (click)="toggle(entry.id)"
                      >
                        <ui-icon
                          [name]="isOpen(entry.id) ? 'chevron-up' : 'chevron-down'"
                          [size]="4"
                        />
                      </button>
                    </td>
                    <td class="whitespace-nowrap text-slate-500">
                      {{ entry.createdAt | dateTime }}
                    </td>
                    <td class="whitespace-nowrap">{{ entry.userName ?? 'Sistema' }}</td>
                    <td>
                      <span class="block font-medium text-slate-800">{{ action(entry) }}</span>
                      @if (summary(entry); as text) {
                        <span
                          class="block max-w-md truncate text-xs text-slate-500"
                          [title]="text"
                          >{{ text }}</span
                        >
                      }
                    </td>
                    <td class="whitespace-nowrap text-slate-600">
                      {{ entityLabel(entry.entityType) }}
                      @if (entry.entityId) {
                        <span class="text-slate-400">#{{ entry.entityId }}</span>
                      }
                    </td>
                  </tr>
                  @if (isOpen(entry.id)) {
                    <tr [id]="'audit-detail-' + entry.id">
                      <td></td>
                      <td colspan="4" class="bg-slate-50/70">
                        <div class="py-2">
                          @if (rows(entry); as changes) {
                            @if (changes.length > 0) {
                              <table class="w-full text-sm">
                                <thead>
                                  <tr class="text-left text-xs text-slate-500">
                                    <th scope="col" class="py-1 pr-4 font-semibold">Campo</th>
                                    <th scope="col" class="py-1 pr-4 font-semibold">Antes</th>
                                    <th scope="col" class="py-1 font-semibold">Después</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  @for (change of changes; track change.field) {
                                    <tr>
                                      <th scope="row" class="py-1 pr-4 text-left font-medium">
                                        {{ change.label }}
                                      </th>
                                      <td class="py-1 pr-4 text-slate-500 tabular-nums">
                                        {{ change.from ?? '—' }}
                                      </td>
                                      <td class="py-1 font-medium text-slate-900 tabular-nums">
                                        {{ change.to }}
                                      </td>
                                    </tr>
                                  }
                                </tbody>
                              </table>
                            } @else {
                              <p class="text-sm text-slate-500">
                                Esta acción no registró cambios campo por campo.
                              </p>
                            }
                          }
                          <p class="mt-2 text-xs text-slate-400">
                            <span class="font-mono">{{ entry.action }}</span>
                            @if (entry.ip) {
                              · IP {{ entry.ip }}
                            }
                          </p>
                          @if (productLink(entry); as link) {
                            <a
                              class="mt-1 inline-block text-xs text-brand-700 hover:underline"
                              [routerLink]="link"
                            >
                              Ver producto
                            </a>
                          }
                        </div>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
          <ui-pagination
            [page]="f().page"
            [pageSize]="pageSize"
            [total]="page.total"
            (pageChange)="filters.patch({ page: $event })"
          />
        }
      }
    </div>
  `,
})
export class AuditListPage {
  private readonly api = inject(AuditApi);
  private readonly usersApi = inject(UsersApi);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly entityOptions = ENTITY_OPTIONS;
  protected readonly filters = useQueryFilters(FILTER_DEFAULTS);
  protected readonly f = this.filters.value;

  private readonly open = signal<ReadonlySet<number>>(new Set());

  private readonly query = computed<AuditFilters>(() => {
    const v = this.f();
    return {
      search: v.search || undefined,
      userId: v.userId || undefined,
      entityType: v.entityType || undefined,
      from: v.from || undefined,
      to: v.to || undefined,
      page: v.page,
      pageSize: PAGE_SIZE,
    };
  });

  protected readonly logs = rxResource({
    params: () => this.query(),
    stream: ({ params }) => this.api.list(params),
  });
  protected readonly data = computed(() => (this.logs.hasValue() ? this.logs.value() : null));

  protected readonly users = rxResource({ stream: () => this.usersApi.list() });

  protected action(entry: AuditLogEntry): string {
    return describeAction(entry);
  }

  protected summary(entry: AuditLogEntry): string | null {
    return describeSummary(entry);
  }

  protected rows(entry: AuditLogEntry) {
    return changeRows(entry.changes);
  }

  protected entityLabel(type: string | null): string {
    return entityTypeLabel(type);
  }

  protected productLink(entry: AuditLogEntry): unknown[] | null {
    return entry.entityType === 'products' && entry.entityId ? ['/products', entry.entityId] : null;
  }

  protected isOpen(id: number): boolean {
    return this.open().has(id);
  }

  protected toggle(id: number): void {
    this.open.update((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
}
