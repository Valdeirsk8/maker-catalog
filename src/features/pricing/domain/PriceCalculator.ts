import { Money } from '@shared/domain/Money';

/** Dados da peça ou kit vindos do fatiador e dos custos do ateliê. */
export interface PricingInput {
  weightGrams: number;
  filamentPricePerKg: number;
  printHours: number;
  machineHourRate: number;
  extraSupplies: number;
  wearPercent: number;
  marginPercent: number;
}

export interface PriceQuote {
  /** Filamento + energia/hora-máquina + insumos extras. */
  baseCost: Money;
  /** Reserva de desgaste de bico/placa embutida no preço. */
  wearCost: Money;
  totalCost: Money;
  suggestedPrice: Money;
  netProfit: Money;
}

const safe = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 0);

/** Serviço de domínio puro de precificação de impressão 3D. */
export const PriceCalculator = {
  quote(input: PricingInput): PriceQuote {
    const filament = (safe(input.weightGrams) / 1000) * safe(input.filamentPricePerKg);
    const machine = safe(input.printHours) * safe(input.machineHourRate);
    const base = filament + machine + safe(input.extraSupplies);
    const wear = base * (safe(input.wearPercent) / 100);
    const total = base + wear;
    const suggested = total * (1 + safe(input.marginPercent) / 100);

    // Arredonda só no final, como no protótipo validado.
    const suggestedPrice = Money.fromReais(suggested);
    const totalCost = Money.fromReais(total);
    return {
      baseCost: Money.fromReais(base),
      wearCost: Money.fromReais(wear),
      totalCost,
      suggestedPrice,
      netProfit: suggestedPrice.subtract(totalCost)
    };
  },

  /** Anotação interna que acompanha o produto criado a partir da calculadora. */
  internalNotes(input: Pick<PricingInput, 'printHours' | 'weightGrams'>): string {
    return `${safe(input.printHours)}h | ${safe(input.weightGrams)}g PLA`;
  }
};
