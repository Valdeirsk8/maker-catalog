import { api } from '@shared/ui/api';
import { Combobox } from '@shared/ui/combobox';
import { byId, delegate, escapeHtml, inputValue, setInputValue } from '@shared/ui/dom';
import { centsToInput, formatBRL, formatDateBR, reaisToCents, todayISO } from '@shared/ui/format';
import { attempt } from '@shared/ui/toast';
import type { ProductDTO } from '@features/catalog/application/CatalogService';
import type { OrderItemDTO, OrderItemInput } from '../application/OrdersService';
import type { PaymentStatus } from '../domain/OrderStatus';

const MAX_PRODUCT_OPTIONS = 8;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Item de um rascunho de pedido (ex.: "Criar orçamento" a partir de uma seleção). Entra como item novo. */
export interface OrderItemDraft {
  productId: string | null;
  description: string;
  quantity: number;
  /** Preço combinado por unidade (ex.: o da lista L12): o subtotal acompanha a quantidade até ser editado à mão. */
  unitPriceCents: number;
  /** "Preço da lista L12: R$ 14,00 cada". */
  hint?: string | null;
}

/** Linha da tabela de itens enquanto o pedido está aberto no formulário. */
interface ItemRow {
  key: number;
  /** null = item novo (o servidor dá o id e a data de hoje). */
  id: string | null;
  productId: string | null;
  description: string;
  quantity: number;
  amountCents: number;
  addedOn: string | null;
  /** Subtotal diferente de preço × quantidade do catálogo (desconto, kit, combinado). */
  manual: boolean;
  /** Preço por unidade combinado no rascunho (vale no lugar do catálogo); null = o do catálogo. */
  unitPriceCents: number | null;
  /** Dica do preço combinado. */
  unitHint: string | null;
}

/** Mesma regra do domínio (Order.paymentStatus), para mostrar enquanto a usuária digita. */
function paymentStatusOf(totalCents: number, paidCents: number): PaymentStatus {
  if (totalCents <= 0 || paidCents <= 0) return 'Pendente';
  return paidCents >= totalCents ? 'Pago Total' : 'Sinal Pago';
}

function productOption(p: ProductDTO): string {
  return `<div class="flex items-center justify-between gap-3">
      <span class="font-semibold text-slate-800 truncate">${escapeHtml(p.name)}</span>
      <span class="text-xs text-slate-500 shrink-0">${formatBRL(p.priceCents)}</span>
    </div>`;
}

/** Subtotal alterado à mão fica em âmbar (como no design); o do catálogo, branco. */
const MANUAL_CLASSES = ['bg-amber-50', 'border-amber-300'];
const AUTO_CLASSES = ['bg-white', 'border-slate-200'];

const ICON_TRASH =
  '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>';

/**
 * Itens do pedido e pagamento no formulário: uma linha por item (descrição,
 * quantidade e subtotal), a caixa "Incluir item" (catálogo ou texto livre) e o
 * bloco Total / Já recebido / Falta receber.
 */
export class OrderItemsEditor {
  private rows: ItemRow[] = [];
  private nextKey = 1;
  private catalog = new Map<string, ProductDTO>();
  private locked = false;
  private picker!: Combobox<ProductDTO>;

  init(): void {
    this.picker = new Combobox<ProductDTO>({
      input: byId<HTMLInputElement>('order-item-search'),
      list: byId('order-item-options'),
      search: async (term) => ((await attempt(() => api.catalog.list({ search: term }))) ?? []).slice(0, MAX_PRODUCT_OPTIONS),
      render: productOption,
      onPick: (product) => this.addFromCatalog(product),
      create: {
        label: (term) => `+ Incluir “${term}” como descrição livre`,
        onCreate: (term) => this.addFree(term)
      }
    });

    const list = byId('order-items');
    delegate(list, 'input', '[data-item-field]', (input) => this.onFieldInput(input as HTMLInputElement));
    delegate(list, 'click', '[data-item-remove]', (btn) => this.remove(Number(btn.closest<HTMLElement>('[data-item-key]')!.dataset.itemKey)));
    byId('order-paid').addEventListener('input', () => this.refreshTotals());
    document.querySelectorAll<HTMLElement>('[data-paid-shortcut]').forEach((b) =>
      b.addEventListener('click', () => {
        setInputValue('order-paid', centsToInput(Math.round((this.totalCents() * Number(b.dataset.paidShortcut)) / 100)));
        this.refreshTotals();
      })
    );
  }

  /** Prepara o formulário: itens do pedido (vazio = pedido novo), os do rascunho (como itens novos) e o catálogo atual. */
  async load(items: OrderItemDTO[], paidCents: number, drafts: readonly OrderItemDraft[] = []): Promise<void> {
    const products = (await attempt(() => api.catalog.list())) ?? [];
    this.catalog = new Map(products.map((p) => [p.id, p]));
    this.rows = items.map((i) => ({
      key: this.nextKey++,
      id: i.id,
      productId: i.productId,
      description: i.description,
      quantity: i.quantity,
      amountCents: i.amountCents,
      addedOn: i.addedOn,
      manual: false,
      unitPriceCents: null,
      unitHint: null
    }));
    for (const d of drafts) {
      this.rows.push({
        key: this.nextKey++,
        id: null,
        productId: d.productId,
        description: d.description,
        quantity: d.quantity,
        amountCents: d.unitPriceCents * d.quantity,
        addedOn: null,
        manual: false,
        // Sem dica, o preço é o atual do catálogo (lista vencida): a linha se comporta como um item do catálogo.
        unitPriceCents: d.hint || !d.productId ? d.unitPriceCents : null,
        unitHint: d.hint ?? null
      });
    }
    this.rows.forEach((row) => (row.manual = this.differsFromCatalog(row)));
    setInputValue('order-item-search', '');
    this.picker.close();
    setInputValue('order-paid', paidCents ? centsToInput(paidCents) : '');
    this.render();
  }

  /** Pedido entregue: os itens ficam só para leitura (mudando o status, voltam a ser editáveis). */
  setLocked(locked: boolean): void {
    if (this.locked === locked) return;
    this.locked = locked;
    if (locked) {
      this.picker.close();
      setInputValue('order-item-search', '');
    }
    this.render();
  }

  /** Texto digitado em "Incluir item" sem escolher uma opção (seria perdido ao salvar). */
  hasPendingText(): boolean {
    return !this.locked && inputValue('order-item-search').trim().length > 0;
  }

  focusAdd(): void {
    byId<HTMLInputElement>('order-item-search').focus();
  }

  values(): { items: OrderItemInput[]; paidCents: number } {
    return {
      items: this.rows.map((r) => ({ id: r.id, productId: r.productId, description: r.description, quantity: r.quantity, amountCents: r.amountCents })),
      paidCents: reaisToCents(inputValue('order-paid'))
    };
  }

  private totalCents(): number {
    return this.rows.reduce((sum, r) => sum + r.amountCents, 0);
  }

  /** Preço de referência por unidade: o combinado no rascunho ou o do catálogo. */
  private unitPrice(row: ItemRow): number | null {
    if (row.unitPriceCents !== null) return row.unitPriceCents;
    const product = row.productId ? this.catalog.get(row.productId) : undefined;
    return product ? product.priceCents : null;
  }

  private differsFromCatalog(row: ItemRow): boolean {
    const unit = this.unitPrice(row);
    if (unit === null) return false;
    // Quantidade incompleta (apagada para digitar outra) não muda a marcação.
    if (!Number.isInteger(row.quantity) || row.quantity <= 0) return row.manual;
    return row.amountCents !== unit * row.quantity;
  }

  private addFromCatalog(product: ProductDTO): void {
    this.add({ productId: product.id, description: product.name, quantity: 1, amountCents: product.priceCents }, 'quantity');
  }

  private addFree(description: string): void {
    this.add({ productId: null, description, quantity: 1, amountCents: 0 }, 'amount');
  }

  private add(item: Pick<ItemRow, 'productId' | 'description' | 'quantity' | 'amountCents'>, focus: 'quantity' | 'amount'): void {
    const row: ItemRow = { key: this.nextKey++, id: null, addedOn: null, manual: false, unitPriceCents: null, unitHint: null, ...item };
    this.rows.push(row);
    setInputValue('order-item-search', '');
    this.render();
    const input = byId('order-items').querySelector<HTMLInputElement>(`[data-item-key="${row.key}"] [data-item-field="${focus}"]`);
    input?.focus();
    input?.select();
  }

  private remove(key: number): void {
    if (this.locked) return;
    this.rows = this.rows.filter((r) => r.key !== key);
    this.render();
    this.focusAdd();
  }

  /** Digitação numa linha: atualiza o estado sem redesenhar a tabela (o cursor fica onde está). */
  private onFieldInput(input: HTMLInputElement): void {
    const rowEl = input.closest<HTMLElement>('[data-item-key]')!;
    const row = this.rows.find((r) => r.key === Number(rowEl.dataset.itemKey));
    if (!row) return;
    const field = input.dataset.itemField;
    if (field === 'description') row.description = input.value;
    if (field === 'quantity') {
      // Number, não parseInt: "1.5" não vira 1 escondido (o domínio recusa), e "2e1" é 20.
      const q = Number(input.value);
      row.quantity = input.value.trim() && Number.isFinite(q) ? q : 0;
      // Recalcula pelo preço por unidade (catálogo ou combinado) só se o subtotal não foi alterado à mão.
      const unit = this.unitPrice(row);
      if (unit !== null && !row.manual && Number.isInteger(row.quantity) && row.quantity > 0) {
        row.amountCents = unit * row.quantity;
        const amount = rowEl.querySelector<HTMLInputElement>('[data-item-field="amount"]');
        if (amount) amount.value = centsToInput(row.amountCents);
      }
      row.manual = this.differsFromCatalog(row);
    }
    if (field === 'amount') {
      row.amountCents = reaisToCents(input.value);
      row.manual = this.differsFromCatalog(row);
    }
    rowEl.querySelector('[data-item-hint]')!.innerHTML = this.hint(row);
    const amount = rowEl.querySelector('[data-item-field="amount"]')!;
    for (const cls of MANUAL_CLASSES) amount.classList.toggle(cls, row.manual);
    for (const cls of AUTO_CLASSES) amount.classList.toggle(cls, !row.manual);
    this.refreshTotals();
  }

  private hint(row: ItemRow): string {
    const parts: string[] = [];
    const product = row.productId ? this.catalog.get(row.productId) : undefined;
    if (row.unitPriceCents !== null) {
      const validQty = Number.isInteger(row.quantity) && row.quantity > 0;
      parts.push(
        row.manual
          ? `<span class="text-amber-700 font-semibold">Valor alterado à mão${validQty ? ` (combinado: ${formatBRL(row.unitPriceCents * row.quantity)})` : ''}</span>`
          : `<span class="text-violet-700">${escapeHtml(row.unitHint ?? `Preço combinado: ${formatBRL(row.unitPriceCents)} cada`)}</span>`
      );
    } else if (product && row.manual) {
      const validQty = Number.isInteger(row.quantity) && row.quantity > 0;
      const catalog = validQty ? ` (catálogo: ${formatBRL(product.priceCents * row.quantity)})` : '';
      parts.push(`<span class="text-amber-700 font-semibold">Valor alterado à mão${catalog}</span>`);
    } else if (product) {
      parts.push(`Catálogo: ${formatBRL(product.priceCents)} cada`);
    } else if (row.productId) {
      parts.push('Produto que saiu do catálogo');
    } else {
      parts.push('Descrição livre');
    }
    if (!row.id) parts.push(`<span class="text-emerald-700">incluído hoje (${formatDateBR(todayISO()).slice(0, 5)})</span>`);
    else if (row.addedOn) parts.push(`incluído em ${formatDateBR(row.addedOn).slice(0, 5)}`);
    return parts.join(' · ');
  }

  private render(): void {
    const disabled = this.locked ? 'disabled' : '';
    const container = byId('order-items');
    container.innerHTML =
      this.rows.length === 0
        ? '<p role="listitem" class="px-3 py-4 text-xs text-slate-400 text-center">Nenhum item ainda. Inclua o primeiro na caixa abaixo.</p>'
        : this.rows
            .map(
              (r) => `
        <div role="listitem" data-item-key="${r.key}" class="px-3 py-2 ${r.id ? '' : 'bg-emerald-50/40'}">
          <div class="grid grid-cols-[1fr_5rem_7.5rem_2rem] gap-2 items-center">
            <input type="text" data-item-field="description" value="${escapeHtml(r.description)}" maxlength="200" aria-label="Descrição do item" ${disabled} class="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50" />
            <input type="number" data-item-field="quantity" value="${r.quantity}" min="1" step="1" aria-label="Quantidade de ${escapeHtml(r.description)}" ${disabled} class="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50" />
            <input type="number" data-item-field="amount" value="${centsToInput(r.amountCents)}" min="0" step="0.01" aria-label="Subtotal de ${escapeHtml(r.description)}" ${disabled} class="w-full px-2 py-1.5 border rounded-lg text-sm text-right font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50 ${(r.manual ? MANUAL_CLASSES : AUTO_CLASSES).join(' ')}" />
            <button type="button" data-item-remove title="Remover item" aria-label="Remover ${escapeHtml(r.description)}" class="${this.locked ? 'invisible' : ''} p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600">${ICON_TRASH}</button>
          </div>
          <p data-item-hint class="text-[11px] text-slate-400 mt-1">${this.hint(r)}</p>
        </div>`
            )
            .join('');
    byId('order-items-count').textContent = this.rows.length ? plural(this.rows.length, 'item', 'itens') : '';
    byId('order-item-add').classList.toggle('hidden', this.locked);
    byId('order-items-locked').classList.toggle('hidden', !this.locked);
    this.refreshTotals();
  }

  private refreshTotals(): void {
    const total = this.totalCents();
    const paid = reaisToCents(inputValue('order-paid'));
    const pending = Math.max(total - paid, 0);
    byId('order-total-view').textContent = formatBRL(total);
    const pendingEl = byId('order-pending-view');
    pendingEl.textContent = formatBRL(pending);
    const status = paymentStatusOf(total, paid);
    const color = pending > 0 ? 'text-rose-600' : status === 'Pago Total' ? 'text-emerald-600' : 'text-slate-600';
    pendingEl.className = `text-xl font-extrabold ${color}`;
    byId('order-payment-view').textContent = status;
    const warning = byId('order-overpaid-warning');
    warning.classList.toggle('hidden', paid <= total);
    warning.textContent = paid > total ? `⚠️ Recebido é maior que o total em ${formatBRL(paid - total)}.` : '';
  }
}
