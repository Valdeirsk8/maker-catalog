import { api } from '@shared/ui/api';
import { Combobox } from '@shared/ui/combobox';
import { byId, hideModal, inputValue, setInputValue, showModal, escapeHtml } from '@shared/ui/dom';
import { centsToInput, formatBRL, reaisToCents, todayISO } from '@shared/ui/format';
import { attempt, showToast } from '@shared/ui/toast';
import type { CustomerDTO } from '@features/customers/application/CustomersService';
import type { PaymentStatus, ProductionStatus } from '../domain/OrderStatus';

const MAX_CUSTOMER_OPTIONS = 8;
const countText = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** O que o pedido pede ao cadastro de clientes (ligado em renderer/main.ts). */
export interface OrderCustomerLinks {
  /** Abre o cadastro da cliente por cima do pedido; devolve a cliente salva ou null. */
  editCustomer(id: string): Promise<CustomerDTO | null>;
  /** Iniciais e cor do avatar. */
  avatar(name: string): { initials: string; className: string };
  /** Aviso de telefone já cadastrado; devolve a função que esconde o aviso. */
  watchPhoneOwner(input: HTMLInputElement, warning: HTMLElement): () => void;
}

type CustomerMode = 'search' | 'chosen' | 'new';

function customerOption(c: CustomerDTO): string {
  const phone = c.phone ? escapeHtml(c.phoneFormatted) : '<span class="text-rose-600">sem WhatsApp</span>';
  return `<div class="flex items-center justify-between gap-3">
      <span class="font-semibold text-slate-800 truncate">${escapeHtml(c.name)}</span>
      <span class="text-xs text-slate-500 shrink-0">${phone} · ${countText(c.orderCount, 'pedido', 'pedidos')}</span>
    </div>`;
}

/** Modal de cadastro/edição de Pedido ou Orçamento. */
export class OrderModal {
  private catalogPrices = new Map<string, { name: string; priceCents: number }>();
  /** Pedido novo cuja data ainda não foi mexida: escolher "Orçamento" marca "A definir". */
  private dueUntouched = false;
  private customerMode: CustomerMode = 'search';
  private picker!: Combobox<CustomerDTO>;
  private resetNewCustomerWarning: () => void = () => undefined;

  constructor(
    private readonly onSaved: () => void,
    private readonly customers: OrderCustomerLinks
  ) {}

  init(): void {
    this.picker = new Combobox<CustomerDTO>({
      input: byId<HTMLInputElement>('order-customer-search'),
      list: byId('order-customer-options'),
      search: async (term) => ((await attempt(() => api.customers.list({ search: term, includeAddress: false, sort: term ? 'name' : 'recent' }))) ?? []).slice(0, MAX_CUSTOMER_OPTIONS),
      render: customerOption,
      onPick: (customer) => this.chooseCustomer(customer),
      create: {
        label: (term) => `+ Cadastrar “${term}” como nova cliente`,
        onCreate: (term) => this.startNewCustomer(term)
      }
    });
    document.querySelectorAll('[data-action="change-order-customer"]').forEach((b) => b.addEventListener('click', () => this.searchCustomer()));
    document.querySelector('[data-action="edit-order-customer"]')?.addEventListener('click', () => void this.editCustomer());
    this.resetNewCustomerWarning = this.customers.watchPhoneOwner(byId<HTMLInputElement>('order-new-customer-phone'), byId('order-new-customer-warning'));

    document.querySelectorAll('[data-action="close-order-modal"]').forEach((b) => b.addEventListener('click', () => this.close()));
    byId<HTMLFormElement>('order-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.save();
    });
    byId<HTMLSelectElement>('order-catalog-quickfill').addEventListener('change', (e) => this.quickFill((e.target as HTMLSelectElement).value));

    byId('order-due').addEventListener('input', () => (this.dueUntouched = false));
    byId<HTMLInputElement>('order-due-tbd').addEventListener('change', (e) => {
      this.dueUntouched = false;
      this.setDueToBeDefined((e.target as HTMLInputElement).checked);
    });
    byId('order-status').addEventListener('change', () => {
      if (this.dueUntouched && inputValue('order-status') === 'Orçamento') this.setDueToBeDefined(true);
    });
  }

  /** "A definir": esconde a data (sem data, o pedido não tem prazo). Desmarcar volta a pedir a data. */
  private setDueToBeDefined(tbd: boolean): void {
    byId<HTMLInputElement>('order-due-tbd').checked = tbd;
    const due = byId<HTMLInputElement>('order-due');
    due.classList.toggle('hidden', tbd);
    due.disabled = tbd;
    byId('order-due-tbd-box').classList.toggle('hidden', !tbd);
    if (!tbd && !due.value) due.value = todayISO(3);
  }

  /** Volta à busca de clientes (botões "Trocar" e "Voltar à busca"). */
  private searchCustomer(): void {
    const previous = this.customerMode === 'new' ? inputValue('order-new-customer-name') : '';
    this.setCustomerMode('search');
    setInputValue('order-customer-id', '');
    const input = byId<HTMLInputElement>('order-customer-search');
    input.value = previous;
    input.focus();
  }

  private chooseCustomer(customer: CustomerDTO): void {
    setInputValue('order-customer-id', customer.id);
    setInputValue('order-customer-search', '');
    const avatar = this.customers.avatar(customer.name);
    const el = byId('order-customer-avatar');
    el.textContent = avatar.initials;
    el.className = `w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-sm font-extrabold ${avatar.className}`;
    byId('order-customer-name').textContent = customer.name;
    byId('order-customer-phone').textContent = customer.phone ? customer.phoneFormatted : 'Sem WhatsApp';
    byId('order-customer-address').textContent = customer.address ? `📍 ${customer.address.replace(/\s*\n\s*/g, ', ')}` : '';
    byId('order-customer-address').title = customer.address;
    this.setCustomerMode('chosen');
  }

  /** "+ Cadastrar “X” como nova cliente": pede WhatsApp e endereço ali mesmo. */
  private startNewCustomer(name: string): void {
    setInputValue('order-customer-id', '');
    setInputValue('order-new-customer-name', name);
    setInputValue('order-new-customer-phone', '');
    setInputValue('order-new-customer-address', '');
    this.resetNewCustomerWarning();
    this.setCustomerMode('new');
    byId('order-new-customer-phone').focus();
  }

  private setCustomerMode(mode: CustomerMode): void {
    this.customerMode = mode;
    this.picker.close();
    byId('order-customer-picker').classList.toggle('hidden', mode !== 'search');
    byId('order-customer-summary').classList.toggle('hidden', mode !== 'chosen');
    byId('order-new-customer').classList.toggle('hidden', mode !== 'new');
  }

  /** "Editar" no resumo: abre o cadastro por cima; ao salvar, o resumo mostra os dados novos. */
  private async editCustomer(): Promise<void> {
    const id = inputValue('order-customer-id');
    if (!id) return;
    const saved = await this.customers.editCustomer(id);
    if (saved) this.chooseCustomer(saved);
  }

  async open(id: string | null = null, preset: { customerId?: string } = {}): Promise<void> {
    const products = (await attempt(() => api.catalog.list())) ?? [];
    this.catalogPrices = new Map(products.map((p) => [p.id, { name: p.name, priceCents: p.priceCents }]));
    byId('order-catalog-quickfill').innerHTML =
      '<option value="">Puxar do catálogo...</option>' +
      products.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${formatBRL(p.priceCents)})</option>`).join('');

    setInputValue('order-id', '');
    setInputValue('order-customer-id', '');
    setInputValue('order-customer-search', '');
    this.setCustomerMode('search');
    setInputValue('order-item', '');
    setInputValue('order-qty', 1);
    setInputValue('order-total', '');
    setInputValue('order-due', todayISO(3));
    this.setDueToBeDefined(false);
    this.dueUntouched = !id;
    setInputValue('order-status', 'Aprovado / Na Fila');
    setInputValue('order-payment', 'Pendente');
    setInputValue('order-notes', '');
    byId('modal-order-title').textContent = 'Novo Pedido / Orçamento';

    if (id) {
      const order = await attempt(() => api.orders.get(id));
      if (order) {
        byId('modal-order-title').textContent = 'Editar Pedido / Orçamento';
        setInputValue('order-id', order.id);
        await this.presetCustomer(order.customerId);
        setInputValue('order-item', order.item);
        setInputValue('order-qty', order.quantity);
        setInputValue('order-total', centsToInput(order.totalCents));
        setInputValue('order-due', order.dueDate ?? '');
        this.setDueToBeDefined(order.dueDate === null);
        setInputValue('order-status', order.status);
        setInputValue('order-payment', order.payment);
        setInputValue('order-notes', order.notes);
      }
    }
    if (!id && preset.customerId) await this.presetCustomer(preset.customerId);
    showModal('modal-order');
    if (this.customerMode === 'search') byId<HTMLInputElement>('order-customer-search').focus();
    else byId<HTMLInputElement>('order-item').focus();
  }

  private async presetCustomer(customerId: string): Promise<void> {
    const customer = await attempt(() => api.customers.get(customerId));
    if (customer) this.chooseCustomer(customer);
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
    const customerId = this.customerMode === 'chosen' ? inputValue('order-customer-id') : null;
    const newCustomer =
      this.customerMode === 'new'
        ? { name: inputValue('order-new-customer-name'), phone: inputValue('order-new-customer-phone'), address: inputValue('order-new-customer-address') }
        : null;
    if (!customerId && !newCustomer) {
      showToast('Escolha a cliente do pedido ou cadastre uma nova.', 'rose');
      byId<HTMLInputElement>('order-customer-search').focus();
      return;
    }
    const saved = await attempt(() =>
      api.orders.save({
        id: id || null,
        customerId,
        newCustomer,
        item: inputValue('order-item'),
        quantity: parseInt(inputValue('order-qty'), 10) || 1,
        totalCents: reaisToCents(inputValue('order-total')),
        dueDate: byId<HTMLInputElement>('order-due-tbd').checked ? null : inputValue('order-due') || null,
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
