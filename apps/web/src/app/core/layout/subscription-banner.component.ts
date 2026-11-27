import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IconComponent } from '../../shared/ui/icon.component';
import { ClientConfigService } from '../config/client-config.service';
import {
  limaToday,
  subscriptionBanner,
  type BannerTone,
} from '../subscription/subscription-banner';

const TONE_CLASSES: Record<BannerTone, string> = {
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  info: 'border-sky-200 bg-sky-50 text-sky-900',
  danger: 'border-rose-200 bg-rose-50 text-rose-800',
};

const dismissKey = (slug: string): string => `inventory.subscription-banner.${slug}`;

/** Renewal / trial warning for administrators; each message can be dismissed until the tab closes. */
@Component({
  selector: 'app-subscription-banner',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible(); as banner) {
      <div class="px-(--gutter) pb-2">
        <div
          class="mx-auto flex max-w-[1600px] items-center gap-3 rounded-2xl border px-4 py-3 text-sm"
          [class]="toneClass(banner.tone)"
          [attr.role]="banner.tone === 'danger' ? 'alert' : 'status'"
        >
          <ui-icon [name]="banner.tone === 'info' ? 'info' : 'alert'" [size]="5" />
          <p class="min-w-0 flex-1 font-medium">{{ banner.message }}</p>
          <button
            type="button"
            class="btn btn-ghost btn-icon rounded-full"
            aria-label="Cerrar aviso de suscripción"
            (click)="dismiss(banner.message)"
          >
            <ui-icon name="x" [size]="4" />
          </button>
        </div>
      </div>
    }
  `,
})
export class SubscriptionBannerComponent {
  private readonly config = inject(ClientConfigService);
  private readonly dismissed = signal<string | null>(this.readDismissed());

  private readonly banner = computed(() => {
    const config = this.config.config();
    if (config?.role !== 'ADMIN') return null;
    return subscriptionBanner(config.subscription, limaToday());
  });

  protected readonly visible = computed(() => {
    const banner = this.banner();
    return banner && banner.message !== this.dismissed() ? banner : null;
  });

  protected toneClass(tone: BannerTone): string {
    return TONE_CLASSES[tone];
  }

  protected dismiss(message: string): void {
    this.dismissed.set(message);
    const slug = this.config.config()?.company.slug;
    if (slug) sessionStorage.setItem(dismissKey(slug), message);
  }

  private readDismissed(): string | null {
    const slug = this.config.config()?.company.slug;
    return slug ? sessionStorage.getItem(dismissKey(slug)) : null;
  }
}
