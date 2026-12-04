import { api } from '@shared/ui/api';
import { Combobox } from '@shared/ui/combobox';
import { byId, escapeHtml, hideModal, inputValue, setInputValue, showModal } from '@shared/ui/dom';
import { formatBRL, formatDateBR } from '@shared/ui/format';
import { attempt, showToast } from '@shared/ui/toast';
import type { AtelierProfileDTO } from '@features/atelier/application/AtelierService';
import type { ProductDTO } from '@features/catalog/application/CatalogService';
import type { CustomerDTO } from '@features/customers/application/CustomersService';
import type { GeneratedSelectionDTO } from '../application/SelectionsService';

const MODAL = 'modal-selection';
/** Com 9 itens ou mais, o PDF põe 2 produtos por página (sem opção no modal). */
const COMPACT_FROM = 9;
const MAX_CUSTOMER_OPTIONS = 8;

/** O que a tela de pronto pede ao Catálogo (ligado em renderer/main.ts). */
export interface SelectionModalLinks {
  /** O PDF foi gerado: o catálogo sai do modo seleção. */
  generated(): void;
  /** A lista em ajuste não existe mais: o catálogo tira o aviso "Ajustando". */
  adjustingGone(): void;
  /** "Ajustar seleção": volta ao catálogo com os itens marcados e o aviso "Ajustando L12". */
  adjust(request: { productIds: string[]; adjusting: { id: string; label: string } }): void;
}

/** Pedido para abrir o modal: seleção nova, "Ajustar" (mesma L) ou "Reusar" (nova L, título herdado). */
export interface SelectionRequest {
  productIds: string[];
  suggestedTitle: string;
  adjustingId: string | null;
  /** Reusar: aviso de itens que saíram do catálogo. */
  notice?: string;
  orderBy?: string | null;
}

const productsText = (n: number) => (n === 1 ? '1 produto' : `${n} produtos`);

export function fileSizeText(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/** Modal "Gerar seleção em PDF" e a tela "Seleção L12 pronta". */
export class SelectionModal {
  private visible = false;
  private busy = false;
  private request: SelectionRequest | null = null;
  private items: ProductDTO[] = [];
  private profile: AtelierProfileDTO | null = null;
  /** Mostrar o campo do WhatsApp do ateliê (sem número cadastrado, ou "alterar"). */
  private editingPhone = false;
  /** Cliente escolhida na busca do "Para"; digitar outro nome desfaz. */
  private customer: CustomerDTO | null = null;
  private generated: GeneratedSelectionDTO | null = null;

  constructor(private readonly links: SelectionModalLinks) {}

  init(): void {
    document.querySelectorAll('[data-action="close-selection"]').forEach((b) => b.addEventListener('click', () => this.close()));
    byId(MODAL).addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.visible || e.defaultPrevented) return;
      e.preventDefault();
      this.close();
    });
    const title = byId<HTMLInputElement>('selection-title');
    title.addEventListener('input', () => this.renderTitleCount());
    new Combobox<CustomerDTO>({
      input: byId<HTMLInputElement>('selection-recipient'),
      list: byId('selection-recipient-options'),
      search: async (term) =>
        term ? ((await attempt(() => api.customers.list({ search: term, includeAddress: false, sort: 'name' }))) ?? []).slice(0, MAX_CUSTOMER_OPTIONS) : [],
      render: (c) => `<span class="font-semibold text-slate-800">${escapeHtml(c.name)}</span>${c.phoneFormatted ? ` <span class="text-xs text-slate-400">${escapeHtml(c.phoneFormatted)}</span>` : ''}`,
      onPick: (c) => {
        this.customer = c;
        setInputValue('selection-recipient', c.name);
        this.renderRecipientHint();
      }
    });
    byId('selection-recipient').addEventListener('input', () => {
      if (this.customer && inputValue('selection-recipient').trim() !== this.customer.name) this.customer = null;
      this.renderRecipientHint();
    });
    byId('selection-atelier').addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('[data-action="change-atelier-phone"]')) return;
      this.editingPhone = true;
      this.renderAtelier();
      byId<HTMLInputElement>('selection-atelier-phone').focus();
    });
    byId('selection-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.generate();
    });
    byId('selection-open-chat').addEventListener('click', () => this.generated && void attempt(() => api.selections.openConversation(this.generated!.selection.id)));
    byId('selection-show-folder').addEventListener('click', () => this.generated && void attempt(() => api.selections.showInFolder(this.generated!.selection.id)));
    byId('selection-open-pdf').addEventListener('click', () => this.generated && void attempt(() => api.selections.openPdf(this.generated!.selection.id)));
    byId('selection-adjust').addEventListener('click', () => this.adjust());
  }

  /** Abre o formulário. Nova: título sugerido; Ajustar: os campos da L12; Reusar: título herdado e "Para" vazio. */
  async open(request: SelectionRequest): Promise<void> {
    const [catalog, profile, defaults, previous] = await Promise.all([
      attempt(() => api.catalog.list()),
      attempt(() => api.atelier.profile()),
      attempt(() => api.selections.defaults()),
      request.adjustingId ? attempt(() => api.selections.get(request.adjustingId!)) : Promise.resolve(null)
    ]);
    if (!catalog || !profile || !defaults) return;
    const byProduct = new Map(catalog.map((p) => [p.id, p]));
    this.items = request.productIds.flatMap((id) => (byProduct.has(id) ? [byProduct.get(id)!] : []));
    if (this.items.length === 0) {
      showToast('Nenhum dos produtos marcados está mais no catálogo.', 'amber');
      return;
    }
    // A lista em ajuste foi excluída pela gaveta: vira uma lista nova.
    const gone = request.adjustingId !== null && !previous;
    this.request = gone ? { ...request, adjustingId: null } : request;
    if (gone) this.links.adjustingGone();
    this.profile = profile;
    this.editingPhone = !profile.whatsappPhone;
    this.generated = null;
    this.customer = null;

    const adjusting = this.request.adjustingId ? previous : null;
    setInputValue('selection-title', adjusting?.title ?? request.suggestedTitle);
    setInputValue('selection-recipient', adjusting?.recipientName ?? '');
    if (adjusting?.customerId) {
      // A cliente continua ligada mesmo se o nome dela foi corrigido no cadastro.
      const customer = await attempt(() => api.customers.get(adjusting.customerId!));
      if (customer) {
        this.customer = customer;
        setInputValue('selection-recipient', customer.name);
      }
    }
    // Validade e "Peça até" que já passaram não voltam (o PDF não sai com data vencida).
    const validUntil = adjusting && adjusting.validUntil >= defaults.today ? adjusting.validUntil : defaults.validUntil;
    const orderBy = adjusting ? adjusting.orderBy : (request.orderBy ?? null);
    setInputValue('selection-valid-until', validUntil);
    setInputValue('selection-order-by', orderBy && orderBy >= defaults.today ? orderBy : '');
    byId<HTMLInputElement>('selection-valid-until').min = defaults.today;
    byId<HTMLInputElement>('selection-order-by').min = defaults.today;

    byId('selection-title-heading').textContent = adjusting ? `Ajustar ${adjusting.label}` : 'Gerar seleção em PDF';
    const n = this.items.length;
    const dropped = request.productIds.length - n;
    byId('selection-subtitle').textContent = `${productsText(n)} · ${n >= COMPACT_FROM ? '2 por página (compacto)' : '1 por página'}${adjusting ? ' · regera a mesma lista' : ''}`;
    const droppedText = dropped === 1 ? '1 produto saiu do catálogo e não entra.' : `${dropped} produtos saíram do catálogo e não entram.`;
    const notice = [
      gone ? 'A lista que estava em ajuste foi excluída: esta será uma lista nova.' : '',
      request.notice,
      dropped > 0 && !request.notice ? droppedText : ''
    ]
      .filter(Boolean)
      .join(' ');
    byId('selection-notice').textContent = notice;
    byId('selection-notice').classList.toggle('hidden', !notice);
    byId('selection-items').innerHTML = this.items
      .map(
        (p, i) =>
          `<li class="flex items-center gap-3 px-3 py-1.5"><span class="w-6 text-right font-extrabold text-indigo-600">${i + 1}</span><span class="flex-1 min-w-0 truncate text-slate-800">${escapeHtml(p.name)}</span><span class="shrink-0 text-xs font-semibold text-slate-600">${formatBRL(p.priceCents)}</span></li>`
      )
      .join('');
    this.renderTitleCount();
    this.renderRecipientHint();
    this.renderAtelier();
    this.showPanel('form');
    this.setBusy(false);
    this.visible = true;
    showModal(MODAL);
    const title = byId<HTMLInputElement>('selection-title');
    title.focus();
    title.select();
  }

  private close(): void {
    if (this.busy) return;
    this.visible = false;
    hideModal(MODAL);
  }

  private showPanel(panel: 'form' | 'ready'): void {
    byId('selection-form').classList.toggle('hidden', panel !== 'form');
    byId('selection-ready').classList.toggle('hidden', panel !== 'ready');
  }

  private renderTitleCount(): void {
    byId('selection-title-count').textContent = `${inputValue('selection-title').length}/40`;
  }

  private renderRecipientHint(): void {
    const hint = byId('selection-recipient-hint');
    const c = this.customer;
    hint.textContent = c ? `Cliente cadastrada${c.phoneFormatted ? ` · WhatsApp ${c.phoneFormatted}` : ' (sem WhatsApp)'}` : '';
    hint.classList.toggle('hidden', !c);
  }

  private renderAtelier(): void {
    const box = byId('selection-atelier');
    const phone = this.profile?.whatsappFormatted ?? '';
    if (this.editingPhone) {
      box.innerHTML = `<label class="block"><span class="block font-semibold mb-1">${phone ? 'Novo WhatsApp do ateliê' : 'Qual é o WhatsApp do ateliê? (com DDD)'}</span>
        <input type="tel" id="selection-atelier-phone" autocomplete="off" value="${escapeHtml(phone)}" placeholder="(66) 99999-9999" class="w-full px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        <span class="block mt-1 text-[11px] text-emerald-800">É para ele que vão as respostas da cliente. Fica salvo nos Dados do ateliê.</span></label>`;
      return;
    }
    box.innerHTML = `As respostas ("Quero este") vão para o WhatsApp do ateliê <strong>${escapeHtml(phone)}</strong> · <button type="button" data-action="change-atelier-phone" class="font-semibold underline hover:text-emerald-700">alterar</button>`;
  }

  private setBusy(busy: boolean): void {
    this.busy = busy;
    const button = byId<HTMLButtonElement>('selection-generate');
    button.disabled = busy;
    button.textContent = busy ? 'Gerando…' : 'Gerar PDF';
  }

  private async generate(): Promise<void> {
    if (this.busy || !this.request) return;
    this.setBusy(true);
    try {
      if (this.editingPhone) {
        const profile = await attempt(() => api.atelier.saveWhatsApp(inputValue('selection-atelier-phone')));
        if (!profile) return;
        this.profile = profile;
        this.editingPhone = false;
        this.renderAtelier();
      }
      const recipient = inputValue('selection-recipient').trim();
      const result = await attempt(() =>
        api.selections.generate({
          selectionId: this.request!.adjustingId,
          productIds: this.items.map((p) => p.id),
          title: inputValue('selection-title'),
          customerId: this.customer?.id ?? null,
          recipientName: recipient,
          validUntil: inputValue('selection-valid-until'),
          orderBy: inputValue('selection-order-by') || null
        })
      );
      if (!result) return;
      this.generated = result;
      this.links.generated();
      this.renderReady(result);
    } finally {
      this.setBusy(false);
    }
  }

  private renderReady({ selection, file }: GeneratedSelectionDTO): void {
    byId('selection-title-heading').textContent = `Seleção ${selection.label} pronta`;
    byId('selection-subtitle').textContent = `${selection.title}${selection.recipientName ? ` · para ${selection.recipientName}` : ''} · válida até ${formatDateBR(selection.validUntil)}`;
    byId('selection-file-name').textContent = file.fileName;
    byId('selection-file-info').textContent = `${file.pages} páginas · ${fileSizeText(file.sizeBytes)}`;
    byId('selection-file-folder').textContent = file.folder;
    byId('selection-open-chat').textContent = selection.firstName ? `Abrir conversa com ${selection.firstName}` : 'Abrir conversa (escolher no WhatsApp)';
    this.showPanel('ready');
    byId('selection-open-chat').focus();
  }

  private adjust(): void {
    const selection = this.generated?.selection;
    if (!selection) return;
    this.close();
    this.links.adjust({
      productIds: selection.items.flatMap((i) => (i.productId && i.exists ? [i.productId] : [])),
      adjusting: { id: selection.id, label: selection.label }
    });
  }
}
