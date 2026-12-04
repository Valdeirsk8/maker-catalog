import { api } from '@shared/ui/api';
import { byId, inputValue } from '@shared/ui/dom';
import { formatBRL } from '@shared/ui/format';
import { attempt } from '@shared/ui/toast';
import type { CatalogDraftDTO } from '../application/PricingService';
import type { PricingInput } from '../domain/PriceCalculator';

const num = (id: string): number => parseFloat(inputValue(id)) || 0;

/** Tela 4: Calculadora Rápida de Preço. */
export class PricingView {
  private sequence = 0;

  constructor(
    private readonly onSendToCatalog: (draft: CatalogDraftDTO) => void,
    /** "Gerar Orçamento": pedido novo com o preço sugerido; peso e tempo só nas observações. */
    private readonly onCreateQuote: (draft: CatalogDraftDTO) => void = () => undefined
  ) {}

  init(): void {
    document.querySelectorAll('[data-calc]').forEach((input) => input.addEventListener('input', () => void this.calculate()));
    byId('calc-send-to-catalog').addEventListener('click', () => void this.sendToCatalog());
    byId('calc-create-quote').addEventListener('click', () => void this.createQuote());
  }

  private input(): PricingInput {
    return {
      weightGrams: num('calc-weight'),
      filamentPricePerKg: num('calc-kg-price'),
      printHours: num('calc-hours'),
      machineHourRate: num('calc-hour-rate'),
      extraSupplies: num('calc-extras'),
      wearPercent: num('calc-wear-pct'),
      marginPercent: num('calc-margin-pct')
    };
  }

  async calculate(): Promise<void> {
    const current = ++this.sequence;
    const quote = await attempt(() => api.pricing.quote(this.input()));
    if (!quote || current !== this.sequence) return; // ignora respostas de digitação antiga
    byId('res-base-cost').textContent = formatBRL(quote.baseCostCents);
    byId('res-wear-cost').textContent = formatBRL(quote.wearCostCents);
    byId('res-total-cost').textContent = formatBRL(quote.totalCostCents);
    byId('res-suggested-price').textContent = formatBRL(quote.suggestedPriceCents);
    byId('res-net-profit').textContent = formatBRL(quote.netProfitCents);
  }

  private async sendToCatalog(): Promise<void> {
    const draft = await attempt(() => api.pricing.catalogDraft(this.input()));
    if (draft) this.onSendToCatalog(draft);
  }

  private async createQuote(): Promise<void> {
    const draft = await attempt(() => api.pricing.catalogDraft(this.input()));
    if (draft) this.onCreateQuote(draft);
  }
}
