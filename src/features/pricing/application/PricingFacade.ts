import { PriceCalculator, type PricingInput } from '../domain/PriceCalculator';
import type { CatalogDraftDTO, PriceQuoteDTO, PricingService } from './PricingService';

export class PricingFacade implements PricingService {
  quote(input: PricingInput): PriceQuoteDTO {
    const q = PriceCalculator.quote(input);
    return {
      baseCostCents: q.baseCost.cents,
      wearCostCents: q.wearCost.cents,
      totalCostCents: q.totalCost.cents,
      suggestedPriceCents: q.suggestedPrice.cents,
      netProfitCents: q.netProfit.cents
    };
  }

  catalogDraft(input: PricingInput): CatalogDraftDTO {
    return {
      priceCents: PriceCalculator.quote(input).suggestedPrice.cents,
      internalNotes: PriceCalculator.internalNotes(input)
    };
  }
}
