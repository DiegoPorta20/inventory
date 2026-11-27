import { Injectable } from '@nestjs/common';
import { AuditTrail } from '../../../audit/application/audit-trail.js';
import { DEFAULT_PRICING, type PricingSettings } from '../../domain/pricing.js';
import { SettingsRepository } from '../ports/settings.repository.js';

const IGV_RATE_KEY = 'pricing.igvRate';

@Injectable()
export class GetPricingSettings {
  constructor(private readonly settings: SettingsRepository) {}

  async execute(): Promise<PricingSettings> {
    const stored = await this.settings.getAll();
    return { igvRate: Number(stored[IGV_RATE_KEY] ?? DEFAULT_PRICING.igvRate) };
  }
}

@Injectable()
export class UpdatePricingSettings {
  constructor(
    private readonly settings: SettingsRepository,
    private readonly getSettings: GetPricingSettings,
    private readonly audit: AuditTrail,
  ) {}

  async execute(input: Partial<PricingSettings>): Promise<PricingSettings> {
    const before = await this.getSettings.execute();
    const entries: Record<string, string> = {};
    if (input.igvRate !== undefined) entries[IGV_RATE_KEY] = String(input.igvRate);
    if (Object.keys(entries).length > 0) await this.settings.set(entries);
    const after = await this.getSettings.execute();
    if (before.igvRate !== after.igvRate) {
      this.audit.note({
        entityType: 'settings',
        summary: 'IGV rate changed',
        changes: { igvRate: { from: before.igvRate, to: after.igvRate } },
      });
    }
    return after;
  }
}
