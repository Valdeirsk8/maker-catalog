import { PriceCalculator, type PricingInput } from '../domain/PriceCalculator';

export interface PriceQuoteDTO {
  baseCostCents: number;
  wearCostCents: number;
  totalCostCents: number;
  suggestedPriceCents: number;
  netProfitCents: number;
}

export interface CatalogDraftDTO {
  priceCents: number;
  internalNotes: string;
}

/** Porta de entrada (driving port) da Calculadora Rápida de Preço. */
export interface PricingService {
  quote(input: PricingInput): PriceQuoteDTO;
  /** Rascunho para "Salvar direto no Catálogo": preço sugerido + tempo/peso. */
  catalogDraft(input: PricingInput): CatalogDraftDTO;
}

export const PRICING_FEATURE = 'pricing';
export const PRICING_METHODS = ['quote', 'catalogDraft'] as const satisfies readonly (keyof PricingService)[];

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
