export interface Subscription {
  planName: string | null;
  isTrial: boolean;
  /** Last day of the paid period, `YYYY-MM-DD` in Lima; null when it never expires. */
  validUntil: string | null;
  /** Last day the company can still sign in after `validUntil`. */
  graceUntil: string | null;
}

export type BannerKind = 'expiring' | 'trial' | 'grace' | 'expired';
export type BannerTone = 'warning' | 'info' | 'danger';

export interface SubscriptionBanner {
  kind: BannerKind;
  tone: BannerTone;
  message: string;
}

/** Days before `validUntil` at which the renewal warning starts. */
export const WARNING_DAYS = 7;

const LIMA_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Lima',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's calendar date in Lima as `YYYY-MM-DD`. */
export const limaToday = (now: Date = new Date()): string => LIMA_DATE.format(now);

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Whole calendar days from `from` to `to` (negative when `to` is earlier); NaN for bad input. */
export function daysBetween(from: string, to: string): number {
  const a = ISO_DATE.exec(from);
  const b = ISO_DATE.exec(to);
  if (!a || !b) return Number.NaN;
  const utc = (m: RegExpExecArray) => Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

const days = (count: number): string => `${count} ${count === 1 ? 'día' : 'días'}`;

const longDate = (iso: string): string => {
  const match = ISO_DATE.exec(iso);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
};

/** What the admin banner should say today, or null when there is nothing to warn about. */
export function subscriptionBanner(
  subscription: Subscription | null | undefined,
  today: string,
): SubscriptionBanner | null {
  if (!subscription?.validUntil) return null;
  const left = daysBetween(today, subscription.validUntil);
  if (Number.isNaN(left)) return null;

  if (left < 0) {
    const grace = subscription.graceUntil;
    if (grace && daysBetween(today, grace) >= 0) {
      return {
        kind: 'grace',
        tone: 'danger',
        message: `Tu suscripción venció; tienes hasta el ${longDate(grace)} para renovar.`,
      };
    }
    return {
      kind: 'expired',
      tone: 'danger',
      message: 'Tu suscripción venció. Comunícate con el administrador del servicio para renovar.',
    };
  }

  if (subscription.isTrial) {
    return {
      kind: 'trial',
      tone: 'info',
      message:
        left === 0
          ? 'Período de prueba: vence hoy.'
          : `Período de prueba: ${days(left)} ${left === 1 ? 'restante' : 'restantes'}.`,
    };
  }

  if (left <= WARNING_DAYS) {
    return {
      kind: 'expiring',
      tone: 'warning',
      message: left === 0 ? 'Tu suscripción vence hoy.' : `Tu suscripción vence en ${days(left)}.`,
    };
  }
  return null;
}
