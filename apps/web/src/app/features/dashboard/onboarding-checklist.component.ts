import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, type Observable } from 'rxjs';
import { ClientConfigService } from '../../core/config/client-config.service';
import { IconComponent } from '../../shared/ui/icon.component';
import { MovementsApi } from '../movements/movements.api';
import { ProductsApi } from '../products/products.api';
import { UsersApi } from '../users/users.api';
import {
  EMPTY_ONBOARDING_STATE,
  isOnboardingPending,
  onboardingSteps,
  onboardingStorageKey,
  parseOnboardingState,
  type OnboardingCapabilities,
  type OnboardingFacts,
  type OnboardingState,
  type OnboardingStepId,
} from './onboarding';

type RemoteFacts = Omit<OnboardingFacts, 'igvReviewed'>;

/** A count that is unknown (null) when the user may not read it or the request fails. */
const countOrNull = (request: Observable<number> | null): Observable<number | null> =>
  request ? request.pipe(catchError(() => of(null))) : of(null);

@Component({
  selector: 'app-onboarding-checklist',
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <section class="card mb-4 p-5" aria-labelledby="onboarding-title">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 id="onboarding-title" class="text-base font-semibold text-slate-900">
              Primeros pasos
            </h2>
            <p class="mt-1 text-sm text-slate-500">
              {{ doneCount() }} de {{ steps().length }} completados. Esta lista desaparece cuando
              tengas productos y stock inicial.
            </p>
          </div>
          <button
            type="button"
            class="btn btn-ghost btn-icon rounded-full"
            aria-label="Ocultar primeros pasos"
            (click)="dismiss()"
          >
            <ui-icon name="x" [size]="4" />
          </button>
        </div>

        <ol class="mt-4 grid gap-2 md:grid-cols-2">
          @for (step of steps(); track step.id) {
            <li>
              <a
                class="flex items-start gap-3 rounded-xl border border-slate-200 p-3 transition-colors hover:bg-slate-50"
                [routerLink]="step.link"
                (click)="visit(step.id)"
              >
                <span
                  class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border"
                  [class]="
                    step.done
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 text-transparent'
                  "
                  aria-hidden="true"
                >
                  <ui-icon name="check" [size]="3" />
                </span>
                <span class="min-w-0">
                  <span class="block text-sm font-medium text-slate-900">
                    {{ step.title }}
                    <span class="sr-only">{{ step.done ? '(completado)' : '(pendiente)' }}</span>
                  </span>
                  <span class="block text-xs text-slate-500">{{ step.description }}</span>
                </span>
              </a>
            </li>
          }
        </ol>
      </section>
    }
  `,
})
export class OnboardingChecklistComponent {
  private readonly config = inject(ClientConfigService);
  private readonly products = inject(ProductsApi);
  private readonly movements = inject(MovementsApi);
  private readonly users = inject(UsersApi);

  private readonly state = signal<OnboardingState>(this.readState());

  private readonly isAdmin = computed(() => this.config.config()?.role === 'ADMIN');

  private readonly capabilities = computed<OnboardingCapabilities>(() => ({
    categories: this.config.can('categories.manage'),
    import: this.config.can('products.import'),
    product: this.config.can('products.create'),
    stock: this.config.can('movements.create'),
    user: this.isAdmin() && this.config.allows('users'),
    igv: this.isAdmin() && this.config.allows('settings'),
  }));

  private readonly facts = rxResource({
    params: () => (this.state().dismissed ? undefined : this.capabilities()),
    stream: ({ params }): Observable<RemoteFacts> =>
      forkJoin({
        categories: countOrNull(
          params.categories
            ? this.products.listCategories().pipe(map((list) => list.length))
            : null,
        ),
        products: countOrNull(this.config.can('products.view') ? this.products.countAll() : null),
        movements: countOrNull(
          this.config.can('movements.view')
            ? this.movements.list({}, 1, 1).pipe(map((page) => page.total))
            : null,
        ),
        users: countOrNull(params.user ? this.users.list().pipe(map((list) => list.length)) : null),
      }),
  });

  protected readonly steps = computed(() => {
    if (!this.facts.hasValue()) return [];
    return onboardingSteps(
      { ...this.facts.value(), igvReviewed: this.state().igvReviewed },
      this.capabilities(),
    );
  });

  protected readonly visible = computed(
    () => !this.state().dismissed && isOnboardingPending(this.steps()),
  );
  protected readonly doneCount = computed(() => this.steps().filter((step) => step.done).length);

  protected dismiss(): void {
    this.update({ dismissed: true });
  }

  /** Nothing in the API says the IGV was reviewed, so opening the step counts as doing it. */
  protected visit(id: OnboardingStepId): void {
    if (id === 'igv') this.update({ igvReviewed: true });
  }

  private update(change: Partial<OnboardingState>): void {
    const next = { ...this.state(), ...change };
    this.state.set(next);
    const slug = this.config.config()?.company.slug;
    if (slug) localStorage.setItem(onboardingStorageKey(slug), JSON.stringify(next));
  }

  private readState(): OnboardingState {
    const slug = this.config.config()?.company.slug;
    return slug
      ? parseOnboardingState(localStorage.getItem(onboardingStorageKey(slug)))
      : EMPTY_ONBOARDING_STATE;
  }
}
