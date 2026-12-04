import { api } from '@shared/ui/api';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, delegate, escapeHtml } from '@shared/ui/dom';
import { formatBRL, formatDateBR } from '@shared/ui/format';
import { attempt, showToast } from '@shared/ui/toast';
import type { ProductDTO } from '@features/catalog/application/CatalogService';
import type { QuoteDraftDTO, SelectionDTO } from '../application/SelectionsService';

const DRAWER = 'drawer-selections';
const THUMBS = 6;

/** O que a gaveta pede às outras telas (ligado em renderer/main.ts). */
export interface SelectionsDrawerLinks {
  /** "Reusar": abre o modal Gerar com os itens que sobraram, título herdado e "Para" vazio. */
  reuse(request: { productIds: string[]; title: string; orderBy: string | null; removedCount: number; label: string }): void;
  /** "Abrir orçamento": troca para Pedidos e abre um pedido novo já preenchido. */
  openQuote(draft: QuoteDraftDTO): void;
  /** A seleção foi excluída (se estava em ajuste, o aviso "Ajustando" sai). */
  removed(selectionId: string): void;
}

const itemsText = (n: number) => (n === 1 ? '1 item' : `${n} itens`);
const quoteButtonText = (n: number) => (n === 0 ? 'Abrir orçamento' : `Abrir orçamento (${itemsText(n)})`);

/** Gaveta "Seleções" do Catálogo: fixadas, recentes, busca, Reusar, Criar orçamento, Fixar e Excluir. */
export class SelectionsDrawer {
  private visible = false;
  private selections: SelectionDTO[] = [];
  private products = new Map<string, ProductDTO>();
  /** Seleção com o painel "Criar orçamento" aberto, e os itens marcados nele. */
  private quoting: { id: string; positions: Set<number> } | null = null;
  private request = 0;

  constructor(private readonly links: SelectionsDrawerLinks) {}

  init(): void {
    document.querySelectorAll('[data-action="close-selections"]').forEach((b) => b.addEventListener('click', () => this.close()));
    byId(DRAWER).addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.visible || e.defaultPrevented) return;
      e.preventDefault();
      this.close();
    });
    byId('selections-search').addEventListener('input', () => void this.render());
    const list = byId('selections-list');
    // Foto que não carrega (link quebrado) vira o marcador neutro.
    list.addEventListener(
      'error',
      (e) => {
        const img = e.target as HTMLElement;
        if (img.tagName === 'IMG') img.replaceWith(Object.assign(document.createElement('span'), { className: placeholderClass, textContent: img.dataset.fallback ?? '' }));
      },
      true
    );
    delegate(list, 'click', '[data-selection-action]', (btn) => void this.act(btn.dataset.selectionAction!, btn.closest<HTMLElement>('[data-selection]')!.dataset.selection!));
    delegate(list, 'change', '[data-quote-position]', (box) => {
      if (!this.quoting) return;
      const position = Number(box.dataset.quotePosition);
      if ((box as HTMLInputElement).checked) this.quoting.positions.add(position);
      else this.quoting.positions.delete(position);
      this.renderQuoteButton();
    });
  }

  get isOpen(): boolean {
    return this.visible;
  }

  async open(): Promise<void> {
    this.visible = true;
    this.quoting = null;
    byId<HTMLInputElement>('selections-search').value = '';
    const drawer = byId(DRAWER);
    drawer.classList.remove('hidden');
    drawer.classList.add('flex');
    await this.render();
    byId<HTMLInputElement>('selections-search').focus();
  }

  close(): void {
    this.visible = false;
    const drawer = byId(DRAWER);
    drawer.classList.add('hidden');
    drawer.classList.remove('flex');
  }

  async render(): Promise<void> {
    if (!this.visible) return;
    const request = ++this.request;
    const [selections, products] = await Promise.all([
      attempt(() => api.selections.list(byId<HTMLInputElement>('selections-search').value)),
      attempt(() => api.catalog.list())
    ]);
    if (!selections || !products || request !== this.request) return;
    this.selections = selections;
    this.products = new Map(products.map((p) => [p.id, p]));
    if (this.quoting && !selections.some((s) => s.id === this.quoting!.id)) this.quoting = null;

    const pinned = selections.filter((s) => s.pinned);
    const recent = selections.filter((s) => !s.pinned);
    const searching = byId<HTMLInputElement>('selections-search').value.trim() !== '';
    const section = (title: string, list: SelectionDTO[]) =>
      list.length ? `<h4 class="pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">${title}</h4>${list.map((s) => this.card(s)).join('')}` : '';
    byId('selections-list').innerHTML =
      selections.length === 0
        ? `<p class="py-10 text-center text-sm text-slate-500">${
            searching
              ? 'Nenhuma seleção encontrada.'
              : 'Nenhuma seleção ainda.<br><span class="text-xs">No catálogo, clique em <strong>Selecionar</strong>, marque os produtos e use <strong>Gerar PDF</strong>.</span>'
          }</p>`
        : section('Fixadas', pinned) + section('Recentes', recent);
  }

  private card(s: SelectionDTO): string {
    const thumbs = s.items
      .slice(0, THUMBS)
      .map((item) => {
        const product = item.productId ? this.products.get(item.productId) : undefined;
        const fallback = product?.category ?? item.productName;
        return product?.image
          ? `<img src="${escapeHtml(product.image)}" alt="" data-fallback="${escapeHtml(fallback)}" class="w-11 h-11 shrink-0 rounded-lg object-cover bg-slate-100" />`
          : `<span class="${placeholderClass}">${escapeHtml(fallback)}</span>`;
      })
      .join('');
    const more = s.items.length > THUMBS ? `<span class="w-11 h-11 shrink-0 rounded-lg bg-slate-100 text-xs font-bold text-slate-500 flex items-center justify-center">+${s.items.length - THUMBS}</span>` : '';
    const allGone = s.missingCount === s.items.length;
    const warnings = [
      s.expired ? `<span class="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 font-semibold">vencida</span>` : '',
      s.missingCount
        ? `<span class="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-semibold">${s.missingCount === 1 ? '1 item não existe' : `${s.missingCount} itens não existem`} mais no catálogo</span>`
        : ''
    ].join('');
    const created = formatDateBR(s.createdAt.slice(0, 10));
    const details = [itemsText(s.items.length), `enviada ${created}`, `válida até ${formatDateBR(s.validUntil)}`, s.orderBy ? `peça até ${formatDateBR(s.orderBy)}` : '']
      .filter(Boolean)
      .join(' · ');
    const button = 'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition';
    return `<article data-selection="${escapeHtml(s.id)}" class="rounded-2xl border ${s.pinned ? 'border-violet-200 bg-violet-50/40' : 'border-slate-200 bg-white'} p-3.5 space-y-2.5">
      <div class="flex gap-1.5 overflow-hidden">${thumbs}${more}</div>
      <div>
        <p class="text-sm font-bold text-slate-900"><span class="text-violet-700">${escapeHtml(s.label)}</span> · ${escapeHtml(s.title)}</p>
        <p class="text-xs text-slate-600">${s.recipientName ? `para <strong>${escapeHtml(s.recipientName)}</strong>` : '<span class="text-slate-400">sem destinatário</span>'}</p>
        <p class="text-[11px] text-slate-500 mt-0.5">${details}</p>
        ${warnings ? `<p class="flex flex-wrap gap-1.5 mt-1.5 text-[11px]">${warnings}</p>` : ''}
        ${allGone ? '<p data-reuse-blocked class="mt-1 text-[11px] text-slate-500">Todos os itens saíram do catálogo: não dá para reusar esta lista.</p>' : ''}
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button type="button" data-selection-action="reuse" ${allGone ? 'disabled title="Nenhum produto desta lista está mais no catálogo: não dá para reusar."' : 'title="Gerar uma lista nova com estes itens, preços e fotos atuais"'} class="${button} bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed">Reusar</button>
        <button type="button" data-selection-action="quote" aria-expanded="${this.quoting?.id === s.id}" class="${button} bg-white border border-slate-200 text-slate-700 hover:bg-slate-50">Criar orçamento</button>
        <button type="button" data-selection-action="pin" class="${button} bg-white border border-slate-200 text-slate-700 hover:bg-slate-50">${s.pinned ? '📌 Desafixar' : '📌 Fixar'}</button>
        <button type="button" data-selection-action="remove" title="Excluir a seleção (o PDF continua na pasta)" class="${button} ml-auto text-rose-600 hover:bg-rose-50">🗑 Excluir</button>
      </div>
      ${this.quoting?.id === s.id ? this.quotePanel(s) : ''}
    </article>`;
  }

  private quotePanel(s: SelectionDTO): string {
    const who = s.firstName || 'a cliente';
    const rows = s.items
      .map(
        (i) => `<label class="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white cursor-pointer">
          <input type="checkbox" data-quote-position="${i.position}" ${this.quoting!.positions.has(i.position) ? 'checked' : ''} class="w-4 h-4 accent-indigo-600" />
          <span class="w-5 text-right font-extrabold text-indigo-600">${i.position}</span>
          <span class="flex-1 min-w-0 truncate ${i.exists ? 'text-slate-800' : 'text-slate-500 italic'}">${escapeHtml(i.productName)}</span>
          <span class="shrink-0 text-xs text-slate-600">${formatBRL(i.priceCents)}</span>
        </label>`
      )
      .join('');
    return `<div class="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-1">
      <p class="px-2 text-xs font-semibold text-slate-700">Quais itens ${escapeHtml(who)} escolheu?</p>
      <div class="max-h-52 overflow-y-auto text-sm">${rows}</div>
      <div class="flex justify-end pt-1">
        <button type="button" data-selection-action="open-quote" ${this.quoting!.positions.size === 0 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed">${quoteButtonText(this.quoting!.positions.size)}</button>
      </div>
    </div>`;
  }

  private renderQuoteButton(): void {
    const button = byId('selections-list').querySelector<HTMLButtonElement>('[data-selection-action="open-quote"]');
    if (!button || !this.quoting) return;
    const n = this.quoting.positions.size;
    button.disabled = n === 0;
    button.textContent = quoteButtonText(n);
  }

  private async act(action: string, id: string): Promise<void> {
    const selection = this.selections.find((s) => s.id === id);
    if (!selection) return;
    switch (action) {
      case 'reuse': {
        const draft = await attempt(() => api.selections.reuse(id));
        if (!draft) return;
        this.close();
        this.links.reuse({ ...draft, label: selection.label });
        return;
      }
      case 'quote':
        this.quoting = this.quoting?.id === id ? null : { id, positions: new Set() };
        await this.render();
        this.renderQuoteButton();
        return;
      case 'open-quote': {
        if (!this.quoting || this.quoting.positions.size === 0) return;
        const positions = selection.items.map((i) => i.position).filter((p) => this.quoting!.positions.has(p));
        const draft = await attempt(() => api.selections.quoteDraft(id, positions));
        if (!draft) return;
        this.close();
        this.links.openQuote(draft);
        return;
      }
      case 'pin':
        if (await attempt(() => api.selections.setPinned(id, !selection.pinned))) await this.render();
        return;
      case 'remove': {
        const ok = await confirmAction({
          title: `Excluir a seleção ${selection.label}?`,
          message: `"${selection.title}" sai da lista de seleções. O PDF continua na pasta de seleções.`,
          confirmText: 'Excluir',
          confirmClass: 'bg-rose-600 hover:bg-rose-700'
        });
        if (!ok || !(await attempt(async () => (await api.selections.remove(id), true)))) return;
        showToast(`Seleção ${selection.label} excluída.`);
        this.links.removed(id);
        await this.render();
        return;
      }
    }
  }
}

const placeholderClass =
  'w-11 h-11 shrink-0 rounded-lg bg-gradient-to-br from-slate-100 to-slate-200 text-[8px] leading-tight font-semibold text-slate-500 flex items-center justify-center text-center p-1 overflow-hidden';
