import { computed, inject, Injectable, signal } from '@angular/core';
import { ClientConfigService } from '../../core/config/client-config.service';
import type { WarehouseSummary } from '../../shared/models/models';
import { defaultWarehouseId } from './warehouse-rules';
import { WarehousesApi } from './warehouses.api';

/**
 * The company's warehouses, shared by every screen that offers a warehouse choice. Screens call
 * `refresh()` when they open; until the list arrives (or if the user may not read it) the
 * warehouse controls stay hidden and the server falls back to the default warehouse.
 */
@Injectable({ providedIn: 'root' })
export class WarehouseDirectory {
  private readonly api = inject(WarehousesApi);
  private readonly config = inject(ClientConfigService);
  private readonly loaded = signal<{ company: string; items: WarehouseSummary[] } | null>(null);

  /** Every warehouse, including inactive ones that still appear in history. */
  readonly all = computed(() => {
    const loaded = this.loaded();
    return loaded && loaded.company === this.config.config()?.company.slug ? loaded.items : [];
  });
  readonly active = computed(() => this.all().filter((w) => w.isActive));
  /** Warehouse selectors only make sense when there is something to choose from. */
  readonly canChoose = computed(() => this.active().length > 1);
  /** Warehouse columns and filters show up once a second warehouse has ever existed. */
  readonly hasSeveral = computed(() => this.all().length > 1);
  readonly defaultId = computed(() => defaultWarehouseId(this.all()));
  readonly defaultName = computed(() => this.all().find((w) => w.isDefault)?.name ?? null);

  refresh(): void {
    const company = this.config.config()?.company.slug;
    if (!company) return;
    this.api.list().subscribe({
      next: (items) => this.loaded.set({ company, items }),
      error: () => undefined,
    });
  }
}
