export type OnboardingStepId = 'categories' | 'import' | 'product' | 'stock' | 'user' | 'igv';

/** What the existing endpoints say; null when the user may not look or the call failed. */
export interface OnboardingFacts {
  categories: number | null;
  products: number | null;
  movements: number | null;
  users: number | null;
  igvReviewed: boolean;
}

/** Which steps this user can act on. */
export type OnboardingCapabilities = Record<OnboardingStepId, boolean>;

export interface OnboardingStep {
  id: OnboardingStepId;
  title: string;
  description: string;
  link: string;
  done: boolean;
  /** Main steps decide when the card goes away. */
  main: boolean;
}

interface StepDefinition {
  id: OnboardingStepId;
  title: string;
  description: string;
  link: string;
  main: boolean;
  done: (facts: OnboardingFacts) => boolean;
}

const some = (count: number | null, min = 1): boolean => count !== null && count >= min;

const DEFINITIONS: StepDefinition[] = [
  {
    id: 'categories',
    title: 'Crea tus categorías',
    description: 'Ordena los repuestos por familias para encontrarlos más rápido.',
    link: '/categories',
    main: false,
    done: (f) => some(f.categories),
  },
  {
    id: 'import',
    title: 'Importa tus productos desde Excel',
    description: 'Sube tu lista actual con códigos, precios y stock inicial.',
    link: '/products/import',
    main: false,
    done: (f) => some(f.products),
  },
  {
    id: 'product',
    title: 'Crea tu primer producto',
    description: 'Registra un repuesto con su código, unidad y stock mínimo.',
    link: '/products/new',
    main: true,
    done: (f) => some(f.products),
  },
  {
    id: 'stock',
    title: 'Registra la carga inicial de stock',
    description: 'Indica cuántas unidades tienes hoy de cada producto.',
    link: '/movements',
    main: true,
    done: (f) => some(f.movements),
  },
  {
    id: 'user',
    title: 'Invita a un usuario',
    description: 'Crea la cuenta de quien registrará entradas y salidas.',
    link: '/users',
    main: false,
    done: (f) => some(f.users, 2),
  },
  {
    id: 'igv',
    title: 'Revisa el IGV',
    description: 'Confirma la tasa con la que se calculan los precios.',
    link: '/settings',
    main: false,
    done: (f) => f.igvReviewed,
  },
];

/** The checklist for this user: only the steps they can act on, each marked done or pending. */
export function onboardingSteps(
  facts: OnboardingFacts,
  can: OnboardingCapabilities,
): OnboardingStep[] {
  return DEFINITIONS.filter((step) => can[step.id]).map(({ done, ...step }) => ({
    ...step,
    done: done(facts),
  }));
}

/** The card stays until every main step is done; with no main step to act on it never shows. */
export function isOnboardingPending(steps: OnboardingStep[]): boolean {
  const main = steps.filter((step) => step.main);
  return main.length > 0 && main.some((step) => !step.done);
}

export interface OnboardingState {
  dismissed: boolean;
  igvReviewed: boolean;
}

export const EMPTY_ONBOARDING_STATE: OnboardingState = { dismissed: false, igvReviewed: false };

export const onboardingStorageKey = (slug: string): string => `inventory.onboarding.${slug}`;

export function parseOnboardingState(raw: string | null): OnboardingState {
  if (!raw) return EMPTY_ONBOARDING_STATE;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return EMPTY_ONBOARDING_STATE;
    const record = value as Record<string, unknown>;
    return { dismissed: record['dismissed'] === true, igvReviewed: record['igvReviewed'] === true };
  } catch {
    return EMPTY_ONBOARDING_STATE;
  }
}
