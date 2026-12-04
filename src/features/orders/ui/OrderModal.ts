import { api } from '@shared/ui/api';
import { Combobox } from '@shared/ui/combobox';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, hideModal, inputValue, setInputValue, showModal, escapeHtml } from '@shared/ui/dom';
import { formatBRL, formatDayMonthTime, todayISO } from '@shared/ui/format';
import { attempt, showToast } from '@shared/ui/toast';
import type { CustomerDTO } from '@features/customers/application/CustomersService';
import type { OrderEventDTO, SaveOrderResultDTO } from '../application/OrdersService';
import type { ProductionStatus } from '../domain/OrderStatus';
import { OrderItemsEditor, type OrderItemDraft } from './OrderItemsEditor';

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

/** Pedido novo já preenchido (nada é salvo até "Salvar"). */
export interface OrderPreset {
  /** Cliente do cadastro ("+ Pedido" da aba Clientes, ou a da seleção). */
  customerId?: string;
  /** Sem cliente cadastrada: a busca vem preenchida, para escolher ou cadastrar. */
  customerSearch?: string;
  status?: ProductionStatus;
  /** Prazo "A definir". */
  dueToBeDefined?: boolean;
  /** Itens novos do rascunho, com o preço por unidade combinado. */
  items?: OrderItemDraft[];
  /** Abre direto na caixa de incluir item ("+ Item" do card). */
  addItem?: boolean;
  /** Observações internas (ex.: peso e tempo vindos da Calculadora); nunca vão para a cliente. */
  notes?: string;
}

function customerOption(c: CustomerDTO): string {
  const phone = c.phone ? escapeHtml(c.phoneFormatted) : '<span class="text-rose-600">sem WhatsApp</span>';
  return `<div class="flex items-center justify-between gap-3">
      <span class="font-semibold text-slate-800 truncate">${escapeHtml(c.name)}</span>
      <span class="text-xs text-slate-500 shrink-0">${phone} · ${countText(c.orderCount, 'pedido', 'pedidos')}</span>
    </div>`;
}

/** Modal de cadastro/edição de Pedido ou Orçamento. */
export class OrderModal {
  private readonly items = new OrderItemsEditor();
  /** Status com que o pedido foi aberto: entregue trava os itens enquanto continuar entregue. */
  private openedStatus: ProductionStatus | null = null;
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
    this.items.init();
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

    byId('order-due').addEventListener('input', () => (this.dueUntouched = false));
    byId<HTMLInputElement>('order-due-tbd').addEventListener('change', (e) => {
      this.dueUntouched = false;
      this.setDueToBeDefined((e.target as HTMLInputElement).checked);
    });
    byId('order-status').addEventListener('change', () => {
      if (this.dueUntouched && inputValue('order-status') === 'Orçamento') this.setDueToBeDefined(true);
      this.refreshItemsLock();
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

  /**
   * Abre o pedido. Num pedido novo, `preset` preenche cliente, status, prazo e itens
   * (ex.: "Criar orçamento" de uma seleção). `preset.addItem`: abre na caixa de incluir item.
   */
  async open(id: string | null = null, preset: OrderPreset = {}): Promise<void> {
    setInputValue('order-id', '');
    setInputValue('order-customer-id', '');
    setInputValue('order-customer-search', '');
    this.setCustomerMode('search');
    setInputValue('order-due', todayISO(3));
    this.setDueToBeDefined(false);
    this.dueUntouched = !id;
    setInputValue('order-status', 'Aprovado / Na Fila');
    setInputValue('order-notes', '');
    this.openedStatus = null;
    byId('modal-order-title').textContent = 'Novo Pedido / Orçamento';

    byId('order-timeline-box').classList.add('hidden');
    const order = id ? await attempt(() => api.orders.get(id)) : null;
    if (id && !order) return;
    if (order) await this.renderTimeline(order.id);
    await this.items.load(order?.items ?? [], order?.paidCents ?? 0, order ? [] : (preset.items ?? []));
    if (order) {
      byId('modal-order-title').textContent = 'Editar Pedido / Orçamento';
      setInputValue('order-id', order.id);
      await this.presetCustomer(order.customerId);
      setInputValue('order-due', order.dueDate ?? '');
      this.setDueToBeDefined(order.dueDate === null);
      setInputValue('order-status', order.status);
      setInputValue('order-notes', order.notes);
      this.openedStatus = order.status;
    }
    if (!order && preset.status) setInputValue('order-status', preset.status);
    if (!order && preset.notes) setInputValue('order-notes', preset.notes);
    if (!order && preset.dueToBeDefined) {
      this.setDueToBeDefined(true);
      this.dueUntouched = false;
    }
    this.refreshItemsLock();
    if (!order && preset.customerId) await this.presetCustomer(preset.customerId);
    showModal('modal-order');
    if (!order && this.customerMode === 'search' && preset.customerSearch) {
      // A busca já mostra as clientes parecidas e "+ Cadastrar “Juliana”".
      const search = byId<HTMLInputElement>('order-customer-search');
      search.value = preset.customerSearch;
      search.focus();
      search.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (this.customerMode === 'search') byId<HTMLInputElement>('order-customer-search').focus();
    else if (!order || preset.addItem) this.items.focusAdd();
    else (byId('order-items').querySelector<HTMLInputElement>('input:not([disabled])') ?? byId<HTMLInputElement>('order-paid')).focus();
    if (preset.addItem) byId('order-item-add').scrollIntoView({ block: 'center' });
  }

  /** "Contato com a cliente": o que foi aberto no WhatsApp, a aprovação e as mudanças de status. */
  private async renderTimeline(orderId: string): Promise<void> {
    const events = (await attempt(() => api.orders.timeline(orderId))) ?? [];
    const box = byId<HTMLDetailsElement>('order-timeline-box');
    box.classList.toggle('hidden', events.length === 0);
    box.open = false;
    if (!events.length) return;
    const line = (e: OrderEventDTO) => `${formatDayMonthTime(e.at)} · ${e.text}`;
    byId('order-timeline-count').textContent = `(${events.length})`;
    byId('order-timeline-last').textContent = `Último: ${line(events[0]!)}`;
    byId('order-timeline').innerHTML = events
      .map((e) => `<li data-order-event="${e.kind}"><span class="font-semibold text-slate-500">${escapeHtml(formatDayMonthTime(e.at))}</span> ${escapeHtml(e.text)}</li>`)
      .join('');
  }

  /** Itens travados enquanto o pedido estava e continua "Entregue" (a mesma regra do domínio). */
  private refreshItemsLock(): void {
    this.items.setLocked(this.openedStatus === 'Entregue' && inputValue('order-status') === 'Entregue');
  }

  private async presetCustomer(customerId: string): Promise<void> {
    const customer = await attempt(() => api.customers.get(customerId));
    if (customer) this.chooseCustomer(customer);
  }

  close(): void {
    hideModal('modal-order');
  }

  private async save(): Promise<void> {
    const id = inputValue('order-id');
    const customerId = this.customerMode === 'chosen' ? inputValue('order-customer-id') : null;
    const newCustomer =
      this.customerMode === 'new'
        ? { name: inputValue('order-new-customer-name'), phone: inputValue('order-new-customer-phone'), address: inputValue('order-new-customer-address') }
        : null;
    if (this.items.hasPendingText()) {
      showToast('Escolha o item na lista (ou "+ Incluir como descrição livre") antes de salvar, ou apague o texto.', 'rose');
      this.items.focusAdd();
      return;
    }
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
        ...this.items.values(),
        dueDate: byId<HTMLInputElement>('order-due-tbd').checked ? null : inputValue('order-due') || null,
        status: inputValue('order-status') as ProductionStatus,
        notes: inputValue('order-notes')
      })
    );
    if (!saved) return;
    showToast(id ? 'Pedido atualizado!' : 'Pedido cadastrado na fila!', 'emerald');
    this.close();
    this.onSaved(); // a Fila e os totais já mudam atrás da pergunta do caixa
    if (await this.offerCashEntry(saved)) this.onSaved();
  }

  /** O recebido aumentou ao salvar: oferece lançar a diferença no Fluxo de Caixa (sem digitar de novo). */
  private async offerCashEntry(saved: SaveOrderResultDTO): Promise<boolean> {
    const delta = saved.receivedDeltaCents;
    if (delta <= 0) return false;
    const launch = await confirmAction({
      title: 'Lançar no Fluxo de Caixa?',
      message: `Você registrou ${formatBRL(delta)} recebidos de ${saved.order.client}. Deseja lançar essa entrada no seu Fluxo de Caixa?`,
      confirmText: 'Sim, Lançar Entrada',
      confirmClass: 'bg-emerald-600 hover:bg-emerald-700'
    });
    if (!launch) return false;
    const tx = await attempt(() => api.cashflow.registerOrderPayment(saved.cashDescription, delta));
    if (tx) showToast('Entrada registrada no Fluxo de Caixa!', 'emerald');
    return !!tx;
  }
}
