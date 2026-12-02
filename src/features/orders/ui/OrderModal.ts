import { api } from '@shared/ui/api';
import { byId, hideModal, inputValue, setInputValue, showModal, escapeHtml } from '@shared/ui/dom';
import { centsToInput, formatBRL, reaisToCents, todayISO } from '@shared/ui/format';
import { attempt, showToast } from '@shared/ui/toast';
import type { PaymentStatus, ProductionStatus } from '../domain/OrderStatus';

/** Modal de cadastro/edição de Pedido ou Orçamento. */
export class OrderModal {
  private catalogPrices = new Map<string, { name: string; priceCents: number }>();

  constructor(private readonly onSaved: () => void) {}

  init(): void {
    document.querySelectorAll('[data-action="close-order-modal"]').forEach((b) => b.addEventListener('click', () => this.close()));
    byId<HTMLFormElement>('order-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.save();
    });
    byId<HTMLSelectElement>('order-catalog-quickfill').addEventListener('change', (e) => this.quickFill((e.target as HTMLSelectElement).value));
  }

  async open(id: string | null = null): Promise<void> {
    const products = (await attempt(() => api.catalog.list())) ?? [];
    this.catalogPrices = new Map(products.map((p) => [p.id, { name: p.name, priceCents: p.priceCents }]));
    byId('order-catalog-quickfill').innerHTML =
      '<option value="">Puxar do catálogo...</option>' +
      products.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${formatBRL(p.priceCents)})</option>`).join('');

    setInputValue('order-id', '');
    setInputValue('order-client', '');
    setInputValue('order-phone', '');
    setInputValue('order-item', '');
    setInputValue('order-qty', 1);
    setInputValue('order-total', '');
    setInputValue('order-due', todayISO(3));
    setInputValue('order-status', 'Aprovado / Na Fila');
    setInputValue('order-payment', 'Pendente');
    setInputValue('order-notes', '');
    byId('modal-order-title').textContent = 'Novo Pedido / Orçamento';

    if (id) {
      const order = await attempt(() => api.orders.get(id));
      if (order) {
        byId('modal-order-title').textContent = 'Editar Pedido / Orçamento';
        setInputValue('order-id', order.id);
        setInputValue('order-client', order.client);
        setInputValue('order-phone', order.phone);
        setInputValue('order-item', order.item);
        setInputValue('order-qty', order.quantity);
        setInputValue('order-total', centsToInput(order.totalCents));
        setInputValue('order-due', order.dueDate);
        setInputValue('order-status', order.status);
        setInputValue('order-payment', order.payment);
        setInputValue('order-notes', order.notes);
      }
    }
    showModal('modal-order');
    byId<HTMLInputElement>('order-client').focus();
  }

  close(): void {
    hideModal('modal-order');
  }

  /** "Puxar do catálogo": preenche o item e calcula o total pela quantidade. */
  private quickFill(productId: string): void {
    const prod = this.catalogPrices.get(productId);
    if (!prod) return;
    const qty = parseInt(inputValue('order-qty'), 10) || 1;
    setInputValue('order-item', prod.name);
    setInputValue('order-total', centsToInput(prod.priceCents * qty));
  }

  private async save(): Promise<void> {
    const id = inputValue('order-id');
    const saved = await attempt(() =>
      api.orders.save({
        id: id || null,
        client: inputValue('order-client'),
        phone: inputValue('order-phone'),
        item: inputValue('order-item'),
        quantity: parseInt(inputValue('order-qty'), 10) || 1,
        totalCents: reaisToCents(inputValue('order-total')),
        dueDate: inputValue('order-due'),
        status: inputValue('order-status') as ProductionStatus,
        payment: inputValue('order-payment') as PaymentStatus,
        notes: inputValue('order-notes')
      })
    );
    if (!saved) return;
    showToast(id ? 'Pedido atualizado!' : 'Pedido cadastrado na fila!', 'emerald');
    this.close();
    this.onSaved();
  }
}
