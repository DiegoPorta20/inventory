import { describe, expect, it } from 'vitest';
import { MANUAL_REASONS, MOVEMENT_REASON_LABELS, entries } from './labels';

describe('movement reason labels', () => {
  it('names both sides of a transfer', () => {
    expect(MOVEMENT_REASON_LABELS.TRANSFER_IN).toBe('Transferencia (entrada)');
    expect(MOVEMENT_REASON_LABELS.TRANSFER_OUT).toBe('Transferencia (salida)');
  });

  it('lists the transfer reasons in the movement filters', () => {
    const values = entries(MOVEMENT_REASON_LABELS).map((option) => option.value);
    expect(values).toContain('TRANSFER_IN');
    expect(values).toContain('TRANSFER_OUT');
  });

  it('never offers a transfer reason when registering a manual movement', () => {
    const manual = Object.values(MANUAL_REASONS).flat();
    expect(manual).not.toContain('TRANSFER_IN');
    expect(manual).not.toContain('TRANSFER_OUT');
  });
});
