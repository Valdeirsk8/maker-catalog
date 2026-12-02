import { describe, expect, it } from 'vitest';
import { PricingFacade } from '../application/PricingService';
import { PriceCalculator } from './PriceCalculator';

const manualExample = {
  weightGrams: 35,
  filamentPricePerKg: 110,
  printHours: 1.5,
  machineHourRate: 2.5,
  extraSupplies: 1.5,
  wearPercent: 10,
  marginPercent: 120
};

describe('PriceCalculator', () => {
  it('reproduz o exemplo do manual (R$ 9,10 + 0,91 = 10,01 → R$ 22,02)', () => {
    expect(new PricingFacade().quote(manualExample)).toEqual({
      baseCostCents: 910,
      wearCostCents: 91,
      totalCostCents: 1001,
      suggestedPriceCents: 2202,
      netProfitCents: 1201
    });
  });

  it('trata campos vazios ou negativos como zero', () => {
    const q = PriceCalculator.quote({ ...manualExample, weightGrams: Number.NaN, extraSupplies: -5 });
    expect(q.baseCost.cents).toBe(375);
  });

  it('gera o rascunho para o catálogo com tempo e peso', () => {
    expect(new PricingFacade().catalogDraft(manualExample)).toEqual({ priceCents: 2202, internalNotes: '1.5h | 35g PLA' });
  });
});
