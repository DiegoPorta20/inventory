import { describe, expect, it } from 'vitest';
import {
  isOnboardingPending,
  onboardingSteps,
  parseOnboardingState,
  type OnboardingCapabilities,
  type OnboardingFacts,
} from './onboarding';

const ADMIN: OnboardingCapabilities = {
  categories: true,
  import: true,
  product: true,
  stock: true,
  user: true,
  igv: true,
};

const NEW_COMPANY: OnboardingFacts = {
  categories: 0,
  products: 0,
  movements: 0,
  users: 1,
  igvReviewed: false,
};

const done = (steps: ReturnType<typeof onboardingSteps>, id: string) =>
  steps.find((step) => step.id === id)?.done;

describe('onboardingSteps', () => {
  it('starts with everything pending for a new company', () => {
    const steps = onboardingSteps(NEW_COMPANY, ADMIN);
    expect(steps.map((step) => step.id)).toEqual([
      'categories',
      'import',
      'product',
      'stock',
      'user',
      'igv',
    ]);
    expect(steps.every((step) => !step.done)).toBe(true);
    expect(isOnboardingPending(steps)).toBe(true);
  });

  it('marks steps done from the existing data', () => {
    const steps = onboardingSteps(
      { categories: 3, products: 12, movements: 0, users: 2, igvReviewed: true },
      ADMIN,
    );
    expect(done(steps, 'categories')).toBe(true);
    expect(done(steps, 'import')).toBe(true);
    expect(done(steps, 'product')).toBe(true);
    expect(done(steps, 'stock')).toBe(false);
    expect(done(steps, 'user')).toBe(true);
    expect(done(steps, 'igv')).toBe(true);
    expect(isOnboardingPending(steps)).toBe(true);
  });

  it('is finished once the products and the initial stock exist', () => {
    const steps = onboardingSteps(
      { categories: 0, products: 5, movements: 5, users: 1, igvReviewed: false },
      ADMIN,
    );
    expect(isOnboardingPending(steps)).toBe(false);
  });

  it('counts the signed-in admin out of the invited users', () => {
    expect(done(onboardingSteps({ ...NEW_COMPANY, users: 1 }, ADMIN), 'user')).toBe(false);
    expect(done(onboardingSteps({ ...NEW_COMPANY, users: 2 }, ADMIN), 'user')).toBe(true);
  });

  it('treats unknown data as pending', () => {
    const steps = onboardingSteps(
      { categories: null, products: null, movements: null, users: null, igvReviewed: false },
      ADMIN,
    );
    expect(steps.every((step) => !step.done)).toBe(true);
  });

  it('leaves out steps the user cannot act on', () => {
    const steps = onboardingSteps(NEW_COMPANY, {
      ...ADMIN,
      user: false,
      igv: false,
      import: false,
    });
    expect(steps.map((step) => step.id)).toEqual(['categories', 'product', 'stock']);
  });

  it('never shows when the user has no main step to act on', () => {
    const steps = onboardingSteps(NEW_COMPANY, {
      ...ADMIN,
      product: false,
      stock: false,
    });
    expect(isOnboardingPending(steps)).toBe(false);
  });

  it('links each step to its screen', () => {
    const links = Object.fromEntries(
      onboardingSteps(NEW_COMPANY, ADMIN).map((step) => [step.id, step.link]),
    );
    expect(links).toMatchObject({
      import: '/products/import',
      product: '/products/new',
      user: '/users',
      igv: '/settings',
    });
  });
});

describe('parseOnboardingState', () => {
  it('reads what was stored', () => {
    expect(parseOnboardingState('{"dismissed":true,"igvReviewed":true}')).toEqual({
      dismissed: true,
      igvReviewed: true,
    });
  });

  it('falls back to a clean state for missing or broken data', () => {
    const empty = { dismissed: false, igvReviewed: false };
    expect(parseOnboardingState(null)).toEqual(empty);
    expect(parseOnboardingState('not json')).toEqual(empty);
    expect(parseOnboardingState('42')).toEqual(empty);
    expect(parseOnboardingState('{"dismissed":"yes"}')).toEqual(empty);
  });
});
