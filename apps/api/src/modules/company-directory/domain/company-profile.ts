export const COMPANY_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

/** Color scales keyed by shade, e.g. `{ '600': '#273f85' }`. */
export type Palette = Record<string, string>;

export interface CompanyBranding {
  appName: string;
  tagline: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string;
  accentColor: string | null;
  palette: { primary: Palette; accent: Palette };
}

/** Everything config_inventory decides for one company. Inventory only reads it. */
export interface CompanyConfig {
  branding: CompanyBranding;
  /** Keys of the enabled modules (see config_inventory's catalog). */
  modules: string[];
  /** Permission codes granted to the PERSONAL role. ADMIN always gets everything enabled. */
  permissions: { PERSONAL: string[] };
  limits: { maxUsers: number | null; maxProducts: number | null };
}

/** What config_inventory knows about the company's plan; used to warn before service is cut. */
export interface CompanySubscription {
  planName: string | null;
  isTrial: boolean;
  /** Last day of the paid period (YYYY-MM-DD); null when it never expires. */
  validUntil: string | null;
  /** Last day the company can still sign in after `validUntil` (YYYY-MM-DD). */
  graceUntil: string | null;
}

export interface CompanyProfile {
  id: number;
  slug: string;
  name: string;
  status: CompanyStatus;
  config: CompanyConfig;
  subscription: CompanySubscription;
}

export const normalizeSlug = (slug: string): string => slug.trim().toLowerCase();
