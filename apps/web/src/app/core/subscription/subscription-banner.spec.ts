import { describe, expect, it } from 'vitest';
import {
  daysBetween,
  limaToday,
  subscriptionBanner,
  type Subscription,
} from './subscription-banner';

const TODAY = '2026-03-10';

const paid = (overrides: Partial<Subscription> = {}): Subscription => ({
  planName: 'Pro',
  isTrial: false,
  validUntil: '2026-03-18',
  graceUntil: '2026-03-25',
  ...overrides,
});

describe('subscriptionBanner', () => {
  it('stays quiet 8 days before the end', () => {
    expect(subscriptionBanner(paid({ validUntil: '2026-03-18' }), TODAY)).toBeNull();
  });

  it('warns from 7 days before the end', () => {
    const banner = subscriptionBanner(paid({ validUntil: '2026-03-17' }), TODAY);
    expect(banner).toMatchObject({ kind: 'expiring', tone: 'warning' });
    expect(banner?.message).toBe('Tu suscripción vence en 7 días.');
  });

  it('uses the singular for one day', () => {
    expect(subscriptionBanner(paid({ validUntil: '2026-03-11' }), TODAY)?.message).toBe(
      'Tu suscripción vence en 1 día.',
    );
  });

  it('still counts as valid on the last day', () => {
    const banner = subscriptionBanner(paid({ validUntil: TODAY }), TODAY);
    expect(banner?.kind).toBe('expiring');
    expect(banner?.message).toBe('Tu suscripción vence hoy.');
  });

  it('points to the grace deadline the day after it expires', () => {
    const banner = subscriptionBanner(paid({ validUntil: '2026-03-09' }), TODAY);
    expect(banner).toMatchObject({ kind: 'grace', tone: 'danger' });
    expect(banner?.message).toBe('Tu suscripción venció; tienes hasta el 25/03/2026 para renovar.');
  });

  it('keeps the grace banner on the last grace day', () => {
    expect(
      subscriptionBanner(paid({ validUntil: '2026-03-01', graceUntil: TODAY }), TODAY)?.kind,
    ).toBe('grace');
  });

  it('reports an expired subscription once the grace period is over', () => {
    expect(
      subscriptionBanner(paid({ validUntil: '2026-03-01', graceUntil: '2026-03-09' }), TODAY)?.kind,
    ).toBe('expired');
    expect(
      subscriptionBanner(paid({ validUntil: '2026-03-01', graceUntil: null }), TODAY)?.kind,
    ).toBe('expired');
  });

  it('shows the remaining days of a trial, even when far from the end', () => {
    const banner = subscriptionBanner(paid({ isTrial: true, validUntil: '2026-03-30' }), TODAY);
    expect(banner).toMatchObject({ kind: 'trial', tone: 'info' });
    expect(banner?.message).toBe('Período de prueba: 20 días restantes.');
  });

  it('handles the last trial days', () => {
    expect(
      subscriptionBanner(paid({ isTrial: true, validUntil: '2026-03-11' }), TODAY)?.message,
    ).toBe('Período de prueba: 1 día restante.');
    expect(subscriptionBanner(paid({ isTrial: true, validUntil: TODAY }), TODAY)?.message).toBe(
      'Período de prueba: vence hoy.',
    );
  });

  it('shows nothing without an end date or subscription', () => {
    expect(subscriptionBanner(paid({ validUntil: null }), TODAY)).toBeNull();
    expect(subscriptionBanner(paid({ isTrial: true, validUntil: null }), TODAY)).toBeNull();
    expect(subscriptionBanner(null, TODAY)).toBeNull();
    expect(subscriptionBanner(undefined, TODAY)).toBeNull();
  });

  it('ignores malformed dates', () => {
    expect(subscriptionBanner(paid({ validUntil: 'soon' }), TODAY)).toBeNull();
  });
});

describe('daysBetween', () => {
  it('counts calendar days across month and leap-year boundaries', () => {
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2026-03-10', '2026-03-09')).toBe(-1);
  });
});

describe('limaToday', () => {
  it('uses the Lima calendar day, not UTC', () => {
    // 02:00 UTC on the 11th is still 21:00 on the 10th in Lima (UTC-5).
    expect(limaToday(new Date('2026-03-11T02:00:00Z'))).toBe('2026-03-10');
    expect(limaToday(new Date('2026-03-11T05:00:00Z'))).toBe('2026-03-11');
  });
});
