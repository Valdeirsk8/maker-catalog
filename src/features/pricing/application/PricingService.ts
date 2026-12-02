import type { PricingInput } from '../domain/PriceCalculator';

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
