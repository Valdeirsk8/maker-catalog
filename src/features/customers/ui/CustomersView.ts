import { api } from '@shared/ui/api';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, delegate, escapeHtml, inputValue, setInputValue } from '@shared/ui/dom';
import { notifyDataChanged } from '@shared/ui/events';
import { attempt, showToast } from '@shared/ui/toast';
import type { CustomerDTO, CustomerSort } from '../application/CustomersService';
import type { CustomerModal } from './CustomerModal';
import { avatarClass, countText, initials } from './customerStyle';

const SEARCH_DELAY_MS = 150;

/** O que a aba Clientes pede às outras telas (ligado em renderer/main.ts). */
export interface CustomerLinks {
  /** "+ Pedido": abre um pedido novo com a cliente escolhida. */
  newOrderFor(customerId: string): void;
  /** "Ver pedidos": abre a Fila filtrada pelo cadastro da cliente. */
  showOrdersOf(customer: CustomerDTO): void;
}

const ICON_EDIT =
  '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>';
const ICON_TRASH =
  '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>';
const ICON_WHATSAPP =
  '<svg class="w-3.5 h-3.5 text-emerald-400 group-disabled:text-slate-400" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824z"/></svg>';

/** O WhatsApp só abre a conversa com DDD + número (dados antigos podem ter menos dígitos). */
const MIN_WHATSAPP_DIGITS = 10;

function customerCard(c: CustomerDTO): string {
  const hasOrders = c.orderCount > 0;
  const canWhatsApp = c.phone.length >= MIN_WHATSAPP_DIGITS;
  const whatsAppTitle = c.phone ? 'Corrija o WhatsApp da cliente: informe com DDD' : 'Cadastre o WhatsApp da cliente';
  const phone = c.phone
    ? `<p class="text-xs text-slate-500">${escapeHtml(c.phoneFormatted)}</p>`
    : '<p class="text-xs font-semibold text-rose-600">Sem WhatsApp</p>';
  const address = c.address
    ? `<div class="flex items-start gap-2 p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs text-slate-600">
         <span aria-hidden="true">📍</span><span class="flex-1 whitespace-pre-line break-words" data-customer-address>${escapeHtml(c.address)}</span>
         <button type="button" data-customer-action="copy-address" class="font-semibold text-indigo-600 hover:underline shrink-0">Copiar</button>
       </div>`
    : '<div class="p-2.5 border border-dashed border-slate-200 rounded-xl text-xs italic text-slate-400">Sem endereço cadastrado</div>';
  const counts = hasOrders
    ? `<span class="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold">${countText(c.orderCount, 'pedido', 'pedidos')}</span>` +
      (c.openOrderCount > 0 ? `<span class="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-xs font-semibold">${c.openOrderCount} em aberto</span>` : '')
    : '<span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-xs font-semibold">Sem pedidos</span>';
  const deleteTitle = hasOrders ? `Não dá para excluir: ${countText(c.orderCount, 'pedido', 'pedidos')}` : 'Excluir cliente';

  return `
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col gap-3" data-customer-id="${escapeHtml(c.id)}">
      <div class="flex items-start gap-3">
        <span class="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-sm font-extrabold ${avatarClass(c.name)}" aria-hidden="true">${escapeHtml(initials(c.name))}</span>
        <div class="flex-1 min-w-0">
          <h3 class="font-bold text-slate-900 truncate" data-customer-name>${escapeHtml(c.name)}</h3>
          ${phone}
        </div>
        <button type="button" data-customer-action="edit" title="Editar cliente" aria-label="Editar ${escapeHtml(c.name)}" class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-indigo-600 transition">${ICON_EDIT}</button>
        <button type="button" data-customer-action="delete" title="${deleteTitle}" aria-label="Excluir ${escapeHtml(c.name)}" ${hasOrders ? 'aria-disabled="true"' : ''} class="p-1.5 rounded-lg transition ${hasOrders ? 'text-slate-300 cursor-not-allowed' : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'}">${ICON_TRASH}</button>
      </div>
      ${address}
      <div class="flex flex-wrap gap-2">${counts}</div>
      <div class="pt-3 mt-auto border-t border-slate-100 flex flex-wrap items-center gap-2">
        <button type="button" data-customer-action="orders" ${hasOrders ? '' : 'disabled'} class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-slate-100">Ver pedidos</button>
        <button type="button" data-customer-action="new-order" class="ml-auto px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold hover:bg-indigo-100">+ Pedido</button>
        <button type="button" data-customer-action="whatsapp" ${canWhatsApp ? '' : `disabled title="${whatsAppTitle}"`} class="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed">${ICON_WHATSAPP} WhatsApp</button>
      </div>
    </div>`;
}

/** Aba Clientes: cadastro com busca, ordem e atalhos para os pedidos. */
export class CustomersView {
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private customers = new Map<string, CustomerDTO>();
  private renderRequest = 0;

  constructor(
    private readonly modal: CustomerModal,
    private readonly links: CustomerLinks
  ) {}

  init(): void {
    document.querySelectorAll('[data-action="new-customer"]').forEach((b) => b.addEventListener('click', () => void this.modal.open()));
    byId('customer-sort').addEventListener('change', () => void this.render());
    byId('customer-search').addEventListener('input', () => {
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => void this.render(), SEARCH_DELAY_MS);
    });
    delegate(byId('customers-list'), 'click', '[data-customer-action]', (btn) => {
      const id = btn.closest<HTMLElement>('[data-customer-id]')?.dataset.customerId;
      const customer = id ? this.customers.get(id) : undefined;
      if (customer && !(btn as HTMLButtonElement).disabled) void this.handleAction(btn.dataset.customerAction!, customer);
    });
  }

  async render(): Promise<void> {
    const search = inputValue('customer-search').trim();
    const sort = inputValue('customer-sort') as CustomerSort;
    const request = ++this.renderRequest;
    const [all, found] = search
      ? await Promise.all([attempt(() => api.customers.list()), attempt(() => api.customers.list({ search, sort }))])
      : await attempt(() => api.customers.list({ sort })).then((list) => [list, list] as const);
    if (!all || !found || request !== this.renderRequest) return;
    this.customers = new Map(found.map((c) => [c.id, c]));

    const withOpen = all.filter((c) => c.openOrderCount > 0).length;
    const summary = [countText(all.length, 'cliente cadastrada', 'clientes cadastradas'), `${withOpen} com pedido em aberto`];
    if (search) summary.push(`${countText(found.length, 'encontrada', 'encontradas')} com “${search}”`);
    byId('customers-summary').textContent = summary.join(' · ');

    const container = byId('customers-list');
    if (found.length === 0) {
      container.innerHTML = search
        ? `<div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
             <p class="text-slate-600 font-semibold">Nenhuma cliente com “${escapeHtml(search)}”.</p>
             <p class="text-xs text-slate-400 mt-1">A busca olha o nome, o telefone e o endereço.</p>
             <button type="button" data-action="clear-customer-search" class="mt-3 text-xs text-indigo-600 font-semibold hover:underline">Limpar busca</button>
           </div>`
        : `<div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
             <p class="text-slate-600 font-semibold">Nenhuma cliente cadastrada.</p>
             <p class="text-xs text-slate-400 mt-1">Clique em "+ Nova Cliente", ou cadastre direto no pedido.</p>
           </div>`;
      container.querySelector('[data-action="clear-customer-search"]')?.addEventListener('click', () => {
        setInputValue('customer-search', '');
        void this.render();
      });
      return;
    }
    container.innerHTML = found.map(customerCard).join('');
  }

  private async handleAction(action: string, customer: CustomerDTO): Promise<void> {
    switch (action) {
      case 'edit':
        await this.modal.open(customer.id);
        return;
      case 'delete':
        return this.remove(customer);
      case 'orders':
        return this.links.showOrdersOf(customer);
      case 'new-order':
        return this.links.newOrderFor(customer.id);
      case 'whatsapp':
        await attempt(() => api.sharing.openWhatsApp('', customer.phone));
        return;
      case 'copy-address':
        if (await attempt(() => api.sharing.copyText(customer.address).then(() => true))) showToast('Endereço copiado!', 'success');
        return;
    }
  }

  private async remove(customer: CustomerDTO): Promise<void> {
    if (customer.orderCount > 0) {
      // A regra mora no serviço; aqui só mostra a mensagem dele sem perguntar antes.
      await attempt(() => api.customers.remove(customer.id));
      return;
    }
    const ok = await confirmAction({
      title: 'Excluir Cliente',
      message: `Excluir ${customer.name} do cadastro?`,
      confirmText: 'Excluir',
      confirmClass: 'bg-rose-600 hover:bg-rose-700'
    });
    if (!ok) return;
    if ((await attempt(() => api.customers.remove(customer.id).then(() => true))) !== true) return;
    showToast('Cliente excluída.', 'success');
    await notifyDataChanged();
  }
}
