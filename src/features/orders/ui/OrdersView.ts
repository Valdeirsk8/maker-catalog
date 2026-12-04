import { api } from '@shared/ui/api';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, delegate, escapeHtml, inputValue, setInputValue } from '@shared/ui/dom';
import { notifyDataChanged } from '@shared/ui/events';
import { formatBRL, formatDateBR, formatDayMonthTime } from '@shared/ui/format';
import { attempt, showActionToast, showToast } from '@shared/ui/toast';
import type { OrderDTO, OrderFilter } from '../application/OrdersService';
import type { OrderSort } from '../domain/OrderSorting';
import {
  DUE_DATE_TBD_LABEL,
  DUE_STATE_LABEL,
  PRODUCTION_STATUSES,
  type PaymentStatus,
  type ProductionStatus
} from '../domain/OrderStatus';
import { OrderMessages } from '../domain/OrderMessages';
import type { ApproveOrderDialog } from './ApproveOrderDialog';
import type { OrderMessageModal } from './OrderMessageModal';
import type { OrderModal } from './OrderModal';

const PRODUCTION_COLORS: Record<ProductionStatus, string> = {
  Orçamento: 'bg-slate-100 text-slate-700 border-slate-200',
  'Aprovado / Na Fila': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Imprimindo: 'bg-amber-50 text-amber-700 border-amber-200',
  Pronto: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Entregue: 'bg-slate-200 text-slate-600 border-slate-300'
};

const PAYMENT_COLORS: Record<PaymentStatus, string> = {
  Pendente: 'bg-rose-50 text-rose-700 border-rose-200',
  'Sinal Pago': 'bg-amber-50 text-amber-800 border-amber-200',
  'Pago Total': 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

/** Selo do prazo "A Definir": neutro no orçamento e no entregue; âmbar para lembrar de combinar a data. */
function toBeDefinedBadge(order: OrderDTO): string {
  const remind = order.status !== 'Orçamento' && order.status !== 'Entregue';
  const color = remind ? 'bg-amber-50 text-amber-800 border-amber-300 font-bold' : 'bg-slate-100 text-slate-600 border-slate-300 font-semibold';
  const title = remind ? ' title="Pedido aprovado ainda sem prazo de entrega: combine a data com a cliente."' : '';
  return `<span data-due-tbd class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed text-xs ${color}"${title}>📅 Entrega: ${DUE_DATE_TBD_LABEL}</span>`;
}

/**
 * Orçamento já aberto no WhatsApp: quando foi, até quando vale e os selos "Vencido" e
 * "Sem resposta há N dias" (só avisos; quem decide o que fazer é a Vanessa).
 */
function followUpLine(order: OrderDTO): string {
  const f = order.followUp;
  if (!f) return '';
  const valid = f.validUntil ? ` · válido até ${formatDateBR(f.validUntil).slice(0, 5)}` : '';
  const expired = f.expired
    ? '<span data-order-expired class="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-bold" title="A validade prometida no último envio já passou. Se for retomar, o preço pode ser revisto.">Vencido</span>'
    : '';
  const waiting = f.awaitingReply
    ? `<span data-order-no-reply class="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold">Sem resposta há ${f.daysSinceSent} dias</span>`
    : '';
  return `<div data-order-followup class="flex flex-wrap items-center gap-1.5 text-xs">
      <span class="text-slate-500">💬 Enviado em ${formatDayMonthTime(f.lastSentAt)}${valid}</span>${expired}${waiting}
    </div>`;
}

const VISIBLE_ITEMS = 3;

/** Até 3 itens; depois, "+ N itens". */
function itemsList(order: OrderDTO): string {
  const shown = order.items.slice(0, VISIBLE_ITEMS).map(
    (i) => `<li><span class="font-bold text-indigo-600">${i.quantity}x</span> ${escapeHtml(i.description)}</li>`
  );
  const hidden = order.items.length - VISIBLE_ITEMS;
  if (hidden > 0) shown.push(`<li class="text-xs text-slate-400">+ ${hidden} ${hidden === 1 ? 'item' : 'itens'}</li>`);
  return `<ul data-order-items class="text-sm font-medium text-slate-700 mt-1 space-y-0.5">${shown.join('')}</ul>`;
}

function orderCard(order: OrderDTO): string {
  let border = 'border-slate-200';
  let dueBadge = order.dueDate
    ? `<span class="text-xs font-semibold text-slate-600">Entrega: ${formatDateBR(order.dueDate)}</span>`
    : toBeDefinedBadge(order);
  if (order.dueState === 'overdue') {
    border = 'border-rose-300 ring-1 ring-rose-100';
    dueBadge = `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-xs font-bold">⚠️ ${DUE_STATE_LABEL.overdue} (${formatDateBR(order.dueDate)})</span>`;
  } else if (order.dueState === 'today') {
    border = 'border-amber-300 ring-1 ring-amber-100';
    dueBadge = `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-xs font-bold">⏰ ${DUE_STATE_LABEL.today} (${formatDateBR(order.dueDate)})</span>`;
  }

  // O botão do WhatsApp diz o que vai fazer: no Orçamento, "Enviar orçamento"; sem resposta há 3 dias,
  // "Retomar conversa" (a prévia ainda deixa trocar a etapa). Assim o rodapé cabe numa linha.
  const awaiting = !!order.followUp?.awaitingReply;

  const statusOptions = PRODUCTION_STATUSES.map(
    (s) => `<option value="${s}" ${order.status === s ? 'selected' : ''}>${s}</option>`
  ).join('');

  return `
    <div class="bg-white rounded-2xl border ${border} shadow-sm p-4 sm:p-5 flex flex-col justify-between gap-4" data-order-id="${escapeHtml(order.id)}">
      <div class="space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h3 class="font-bold text-slate-900 text-base">${escapeHtml(order.client)}</h3>
              ${dueBadge}
            </div>
            ${itemsList(order)}
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button data-order-action="edit" title="Editar Pedido" class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-indigo-600 transition">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </button>
            <button data-order-action="delete" title="Excluir Pedido" class="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </div>

        ${order.notes ? `<p class="text-xs text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-100">📝 ${escapeHtml(order.notes)}</p>` : ''}
        ${followUpLine(order)}

        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div class="flex flex-wrap items-center gap-2">
            <select data-order-status class="px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer focus:outline-none ${PRODUCTION_COLORS[order.status]}">
              ${statusOptions}
            </select>
            <span data-order-payment class="px-2.5 py-1.5 rounded-xl text-xs font-bold border ${PAYMENT_COLORS[order.paymentStatus]}">${order.paymentStatus}</span>
          </div>
          <div class="text-right">
            <span class="text-xs text-slate-400 block">Total${order.items.length > 1 ? ` · ${order.items.length} itens` : ''}</span>
            <span class="text-base font-extrabold text-slate-900">${formatBRL(order.totalCents)}</span>
            ${
              order.pendingCents > 0 && order.paidCents > 0
                ? `<span data-order-pending class="block text-xs font-semibold text-rose-600">falta ${formatBRL(order.pendingCents)}</span>`
                : ''
            }
            ${
              order.overpaidCents > 0
                ? `<span class="block text-xs font-semibold text-amber-700" title="Recebido é maior que o total do pedido">recebido a mais: ${formatBRL(order.overpaidCents)}</span>`
                : ''
            }
          </div>
        </div>
      </div>

      <div class="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
        ${
          order.status !== 'Entregue'
            ? `<button data-order-action="add-item" title="Incluir mais um item neste pedido" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-600 hover:text-white text-xs font-bold transition">+ Item</button>`
            : ''
        }
        ${
          order.pendingCents > 0
            ? `<button data-order-action="paid" title="Registrar que a cliente pagou o que faltava" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-600 hover:text-white text-xs font-bold transition">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                Receber ${formatBRL(order.pendingCents)}
              </button>`
            : order.paymentStatus === 'Pago Total'
              ? '<span class="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">✓ Pagamento Quitado</span>'
              : '' /* total R$ 0,00: nada a receber, mas também não foi pago */
        }
        ${
          order.status === 'Orçamento'
            ? `<button data-order-action="approve" title="A cliente disse sim: o pedido vai para Aprovado / Na Fila" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 text-xs font-bold transition">✓ Cliente aprovou</button>`
            : ''
        }
        <button data-order-action="${awaiting ? 'follow-up' : 'notify'}"${awaiting ? ' title="Mensagem curta para retomar a conversa sobre o orçamento"' : ''} class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ${awaiting ? 'bg-amber-700 hover:bg-amber-800' : 'bg-slate-900 hover:bg-slate-800'} text-white text-xs font-semibold transition ml-auto">
          <svg class="w-3.5 h-3.5 ${awaiting ? 'text-amber-100' : 'text-emerald-400'}" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824z"/>
          </svg>
          ${awaiting ? '↻ Retomar conversa' : order.status === 'Orçamento' ? 'Enviar orçamento' : 'Cobrar / Avisar no WhatsApp'}
        </button>
      </div>
    </div>`;
}

const SEARCH_DELAY_MS = 150;
const DEFAULT_SORT: OrderSort = 'due-asc';

const STATUS_FILTER_TEXT: Record<string, string> = { Ativos: 'não entregues', 'Sem resposta': 'orçamentos sem resposta' };
const SORT_INFO: Record<OrderSort, string> = {
  'due-asc': 'por entrega mais próxima',
  'due-desc': 'por entrega mais distante',
  recent: 'cadastrados recentemente primeiro',
  client: 'por cliente (A–Z)'
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Tela 2: Fila de Pedidos & Prazos. */
export class OrdersView {
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  /** "Ver pedidos" da aba Clientes: filtra pelo cadastro, não pelo nome digitado. */
  private customerFilter: { id: string; name: string } | null = null;
  /** Só a renderização mais recente desenha (as respostas do processo principal podem chegar fora de ordem). */
  private renderRequest = 0;

  constructor(
    private readonly modal: OrderModal,
    private readonly messages: OrderMessageModal,
    private readonly approval: ApproveOrderDialog
  ) {}

  init(): void {
    document.querySelectorAll('[data-action="new-order"]').forEach((b) => b.addEventListener('click', () => void this.modal.open()));
    byId('filter-order-status').addEventListener('change', () => void this.render());
    byId('filter-order-payment').addEventListener('change', () => void this.render());
    byId('filter-order-sort').addEventListener('change', () => void this.render());
    byId('order-search').addEventListener('input', () => {
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => void this.render(), SEARCH_DELAY_MS);
    });
    byId('orders-clear-filters').addEventListener('click', () => void this.clearFilters());
    byId('orders-customer-filter-clear').addEventListener('click', () => {
      this.customerFilter = null;
      void this.render();
    });

    const list = byId('orders-list');
    delegate(list, 'click', '[data-order-action]', (btn) => {
      const id = btn.closest<HTMLElement>('[data-order-id]')?.dataset.orderId;
      if (id) void this.handleAction(btn.dataset.orderAction!, id);
    });
    delegate(list, 'change', '[data-order-status]', (select) => {
      const id = select.closest<HTMLElement>('[data-order-id]')?.dataset.orderId;
      if (id) void this.changeStatus(id, (select as HTMLSelectElement).value as ProductionStatus);
    });
  }

  /** Atualiza o contador de pedidos em aberto na aba. */
  async refreshBadge(): Promise<void> {
    const summary = await attempt(() => api.orders.summary());
    if (summary) byId('badge-pedidos-abertos').textContent = String(summary.openCount);
  }

  async render(): Promise<void> {
    if (this.customerFilter) {
      // A cliente pode ter sido renomeada ou sumido (backup importado, exemplos apagados).
      const customer = await attempt(() => api.customers.get(this.customerFilter!.id));
      if (customer === null) this.customerFilter = null;
      else if (customer && this.customerFilter) this.customerFilter = { id: customer.id, name: customer.name };
    }
    const filter = this.currentFilter();
    const request = ++this.renderRequest;
    const [summary, orders] = await Promise.all([attempt(() => api.orders.summary()), attempt(() => api.orders.list(filter))]);
    if (!summary || !orders || request !== this.renderRequest) return;

    byId('stat-orders-open').textContent = String(summary.openCount);
    byId('badge-pedidos-abertos').textContent = String(summary.openCount);
    byId('stat-orders-urgent').textContent = String(summary.urgentCount);
    byId('stat-orders-receivable').textContent = formatBRL(summary.receivableCents);

    const card = byId('card-orders-urgent');
    const sub = byId('stat-orders-urgent-sub');
    const icon = byId('icon-orders-urgent');
    if (summary.urgentCount > 0) {
      card.classList.add('border-rose-300', 'bg-rose-50/40');
      sub.textContent = 'Atenção aos prazos imediatos!';
      sub.className = 'text-xs text-rose-600 font-semibold mt-0.5';
      icon.className = 'w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center';
    } else {
      card.classList.remove('border-rose-300', 'bg-rose-50/40');
      sub.textContent = 'Nenhum prazo crítico hoje';
      sub.className = 'text-xs text-slate-400 mt-0.5';
      icon.className = 'w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center';
    }

    this.renderResultInfo(filter, orders.length);

    const container = byId('orders-list');
    if (orders.length === 0) {
      container.innerHTML = filter.search || filter.customerId
        ? `
        <div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <p class="text-slate-600 font-semibold">${filter.search ? `Nenhum pedido com “${escapeHtml(filter.search)}”.` : 'Nenhum pedido desta cliente com esses filtros.'}</p>
          <p class="text-xs text-slate-400 mt-1">A busca olha o nome e o telefone da cliente, o produto e as observações.</p>
          <button type="button" data-action="clear-order-search" class="mt-3 text-xs text-indigo-600 font-semibold hover:underline">Limpar busca e filtros</button>
        </div>`
        : filter.status === 'Sem resposta'
          ? `
        <div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <p class="text-slate-600 font-semibold">Nenhum orçamento sem resposta.</p>
          <p class="text-xs text-slate-400 mt-1">Aqui entram os orçamentos abertos no WhatsApp há 3 dias ou mais que ainda não foram aprovados.</p>
        </div>`
          : `
        <div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <p class="text-slate-600 font-semibold">Nenhum pedido encontrado com esses filtros.</p>
          <p class="text-xs text-slate-400 mt-1">Clique em "+ Novo Pedido / Orçamento" para registrar uma encomenda.</p>
        </div>`;
      container.querySelector('[data-action="clear-order-search"]')?.addEventListener('click', () => void this.clearFilters());
      return;
    }
    container.innerHTML = orders.map(orderCard).join('');
  }

  /** Mostra todos os pedidos da cliente, inclusive os entregues (os outros filtros são limpos). */
  showCustomer(customer: { id: string; name: string }): void {
    this.customerFilter = { id: customer.id, name: customer.name };
    setInputValue('order-search', '');
    setInputValue('filter-order-status', 'Todos');
    setInputValue('filter-order-payment', 'Todos');
  }

  private currentFilter(): OrderFilter {
    return {
      customerId: this.customerFilter?.id,
      status: inputValue('filter-order-status') as OrderFilter['status'],
      payment: inputValue('filter-order-payment') as OrderFilter['payment'],
      search: inputValue('order-search').trim(),
      sort: inputValue('filter-order-sort') as OrderSort
    };
  }

  /** "3 pedidos com “chaveiro” · não entregues · por entrega mais próxima" + atalho para limpar. */
  private renderResultInfo(filter: OrderFilter, count: number): void {
    const parts = [plural(count, 'pedido', 'pedidos') + (filter.search ? ` com “${filter.search}”` : '')];
    if (filter.status && filter.status !== 'Todos') parts.push(STATUS_FILTER_TEXT[filter.status] ?? filter.status);
    if (filter.payment && filter.payment !== 'Todos') parts.push(filter.payment);
    const sort = filter.sort ?? DEFAULT_SORT;
    parts.push(SORT_INFO[sort] ?? SORT_INFO[DEFAULT_SORT]);
    byId('orders-result-info').textContent = parts.join(' · ');
    byId('orders-customer-filter').classList.toggle('hidden', !this.customerFilter);
    byId('orders-customer-filter-name').textContent = this.customerFilter ? `Cliente: ${this.customerFilter.name}` : '';

    const customized = !!this.customerFilter || !!filter.search || filter.status !== 'Todos' || filter.payment !== 'Todos' || sort !== DEFAULT_SORT;
    byId('orders-clear-filters').classList.toggle('hidden', !customized);
  }

  private async clearFilters(): Promise<void> {
    this.customerFilter = null;
    setInputValue('order-search', '');
    setInputValue('filter-order-status', 'Todos');
    setInputValue('filter-order-payment', 'Todos');
    setInputValue('filter-order-sort', DEFAULT_SORT);
    await this.render();
  }

  private async handleAction(action: string, id: string): Promise<void> {
    if (action === 'edit') return this.modal.open(id);
    if (action === 'add-item') return this.modal.open(id, { addItem: true });
    if (action === 'delete') return this.remove(id);
    if (action === 'paid') return this.markAsPaid(id);
    if (action === 'notify') return this.messages.open(id);
    if (action === 'follow-up') return this.messages.open(id, 'followUp');
    if (action === 'approve') return this.approve(id);
  }

  /**
   * "Cliente aprovou": pergunta o prazo se ainda estiver "A Definir", aprova (sem o aviso
   * genérico de status) e já abre a prévia da cobrança do sinal, ou a de Aprovado / Na Fila.
   */
  private async approve(id: string): Promise<void> {
    const order = await attempt(() => api.orders.get(id));
    if (!order) return;
    let dueDate: string | null = null;
    if (!order.dueDate) {
      const answer = await this.approval.ask(OrderMessages.firstName(order.client));
      if (answer === null) return;
      dueDate = answer || null;
    }
    const result = await attempt(() => api.orders.approve({ orderId: id, dueDate }));
    await notifyDataChanged();
    if (!result) return;
    showToast('Pedido aprovado e na fila!', 'success');
    await this.messages.open(id, result.nextStage, result.pix);
  }

  /**
   * Troca rápida do card: oferece avisar a cliente na etapa nova, sem bloquear quem muda
   * vários status em sequência (um aviso novo substitui o anterior).
   */
  private async changeStatus(id: string, status: ProductionStatus): Promise<void> {
    const updated = await attempt(() => api.orders.changeStatus(id, status));
    await this.render();
    if (!updated) return;
    // Sem WhatsApp completo (com DDD), não há conversa para abrir.
    if (updated.phone.length < 10) {
      showToast(`Status atualizado para "${status}"!`, 'success');
      return;
    }
    const firstName = OrderMessages.firstName(updated.client);
    showActionToast({
      key: 'status-notify',
      message: `Status atualizado para “${status}”. Avisar ${firstName} no WhatsApp?`,
      actionLabel: 'Avisar no WhatsApp',
      onAction: () => void this.messages.open(id, OrderMessages.stageForStatus(status))
    });
  }

  /** Quita o pedido e pergunta se deve lançar a entrada no Fluxo de Caixa. */
  private async markAsPaid(id: string): Promise<void> {
    const result = await attempt(() => api.orders.markAsPaid(id));
    await notifyDataChanged();
    if (!result || result.receivedCents <= 0) return;

    const launch = await confirmAction({
      title: 'Lançar no Fluxo de Caixa?',
      message: `Pedido quitado! Deseja lançar automaticamente a entrada de ${formatBRL(result.receivedCents)} (${result.order.client}) no seu Fluxo de Caixa?`,
      confirmText: 'Sim, Lançar Entrada',
      confirmClass: 'bg-emerald-600 hover:bg-emerald-700'
    });
    if (!launch) return;
    const tx = await attempt(() => api.cashflow.registerOrderPayment(result.cashDescription, result.receivedCents));
    if (tx) {
      showToast('Entrada registrada no Fluxo de Caixa!', 'emerald');
      await notifyDataChanged();
    }
  }

  private async remove(id: string): Promise<void> {
    const ok = await confirmAction({
      title: 'Excluir Pedido',
      message: 'Tem certeza que deseja excluir este pedido da lista?',
      confirmText: 'Excluir',
      confirmClass: 'bg-rose-600 hover:bg-rose-700'
    });
    if (!ok) return;
    await attempt(() => api.orders.remove(id));
    showToast('Pedido excluído.', 'success');
    await notifyDataChanged();
  }
}
