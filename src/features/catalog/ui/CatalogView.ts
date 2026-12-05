import { api } from '@shared/ui/api';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, delegate, escapeHtml, inputValue } from '@shared/ui/dom';
import { notifyDataChanged } from '@shared/ui/events';
import { formatBRL } from '@shared/ui/format';
import { switchTab } from '@shared/ui/tabs';
import { attempt, showToast } from '@shared/ui/toast';
import type { CatalogFilter, ProductCategoryDTO, ProductDTO, ProductTagsDTO } from '../application/CatalogService';
import { tagKey } from '../domain/ProductTag';
import type { BulkTagPanel } from './BulkTagPanel';
import { categoryStyle } from './categoryStyle';
import { generateProductCard } from './productCardImage';
import type { ProductModal } from './ProductModal';

const CAT_ACTIVE = 'cat-filter-btn px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white transition';
const CAT_IDLE = 'cat-filter-btn px-3.5 py-2 rounded-xl text-xs font-semibold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition';

function placeholder(category: string): string {
  const c = categoryStyle(category);
  return `
    <div class="w-full h-44 flex flex-col items-center justify-center rounded-t-2xl border-b border-slate-100" style="background-color: ${c.bg}">
      <svg class="w-12 h-12 mb-1.5 opacity-80" fill="none" stroke="${c.stroke}" stroke-width="1.75" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z" />
        <polyline stroke-linecap="round" stroke-linejoin="round" points="3.27 6.96 12 12.01 20.73 6.96" />
        <line stroke-linecap="round" stroke-linejoin="round" x1="12" y1="22.08" x2="12" y2="12" />
      </svg>
      <span class="text-xs font-semibold" style="color: ${c.stroke}">${escapeHtml(c.label)}</span>
    </div>`;
}

const CARD_TAGS = 3;
const TAG_CHIP = 'px-2 py-0.5 rounded-md border text-[11px] font-medium transition';
const tagChipClass = (active: boolean) =>
  `${TAG_CHIP} ${active ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'}`;
const STRIP_CHIP = 'shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition';
const stripChipClass = (active: boolean) =>
  `${STRIP_CHIP} ${active ? 'bg-indigo-50 border-indigo-400 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`;
const productsText = (n: number) => (n === 1 ? '1 produto' : `${n} produtos`);
const PRICE_ACTIVE = 'px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white transition';
const PRICE_IDLE = 'px-3 py-2 rounded-xl text-xs font-semibold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition';
/** O PDF pode ter até 30 produtos (o modo seleção em si não tem limite). */
export const MAX_PDF_ITEMS = 30;
const SELECTION_TITLE_MAX = 40;
/** "R$ 14", "R$ 1.200" ou "R$ 14,50". */
const reais = (cents: number) => formatBRL(cents).replace(/,00$/, '');

/** O que o modo seleção pede às Seleções em PDF (ligado em renderer/main.ts). */
export interface CatalogSelectionLinks {
  /** "Gerar PDF (N)": os produtos na ordem em que foram marcados e o título sugerido. `adjustingId`: "Ajustar seleção". */
  generatePdf(request: { productIds: string[]; suggestedTitle: string; adjustingId: string | null }): void;
  /** Botão "Seleções": abre a gaveta. */
  openSelections(): void;
}

/** Chips cinza abaixo da descrição: até 3, mais "+N" (as outras no tooltip). Clicar liga ou desliga o filtro. */
function cardTags(tags: readonly string[], active: readonly string[]): string {
  if (tags.length === 0) return '';
  const shown = tags.slice(0, CARD_TAGS);
  const rest = tags.slice(CARD_TAGS);
  const chips = shown
    .map((t) => {
      const on = active.includes(tagKey(t));
      return `<button type="button" data-tag-filter="${escapeHtml(tagKey(t))}" aria-pressed="${on}" title="${on ? 'Tirar do filtro' : 'Filtrar por esta etiqueta'}" class="${tagChipClass(on)}">${escapeHtml(t)}</button>`;
    })
    .join('');
  const more = rest.length
    ? `<span data-card-tags-more title="${escapeHtml(rest.join(', '))}" class="${TAG_CHIP} bg-slate-50 border-slate-200 text-slate-500 cursor-default">+${rest.length}</span>`
    : '';
  return `<div data-card-tags class="flex flex-wrap gap-1 mt-2.5 no-vitrine">${chips}${more}</div>`;
}

/** Card compacto do modo seleção: o card todo marca e desmarca. */
function compactCard(prod: ProductDTO, order: number | null): string {
  const selected = order !== null;
  const c = categoryStyle(prod.category);
  const swatch = `<div class="w-full h-24" style="background-color: ${c.bg}"></div>`;
  const photo = prod.image
    ? `<img src="${escapeHtml(prod.image)}" alt="" data-fallback class="w-full h-24 object-cover" /><div style="display:none">${swatch}</div>`
    : swatch;
  return `
    <button type="button" role="checkbox" aria-checked="${selected}" data-select-product="${escapeHtml(prod.id)}" data-product-id="${escapeHtml(prod.id)}"
      class="relative text-left bg-white rounded-2xl border-2 ${selected ? 'border-indigo-500 ring-2 ring-indigo-200' : 'border-slate-200 hover:border-indigo-300'} shadow-sm overflow-hidden transition">
      ${photo}
      <span data-select-order class="absolute top-2 left-2 min-w-5 h-5 px-1 rounded-md border-2 flex items-center justify-center text-xs font-bold ${selected ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white/90 border-slate-300 text-transparent'}">${selected ? order : '✓'}</span>
      <span class="block px-3 py-2">
        <span class="block text-sm font-bold text-slate-900 truncate">${escapeHtml(prod.name)}</span>
        <span class="block text-xs font-semibold text-indigo-600">${formatBRL(prod.priceCents)}</span>
      </span>
    </button>`;
}

function productCard(prod: ProductDTO, activeTags: readonly string[]): string {
  const id = escapeHtml(prod.id);
  const image = prod.image
    ? `<img src="${escapeHtml(prod.image)}" alt="${escapeHtml(prod.name)}" data-fallback class="w-full h-44 object-cover rounded-t-2xl border-b border-slate-100" />
       <div style="display:none">${placeholder(prod.category)}</div>`
    : placeholder(prod.category);

  return `
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between overflow-hidden" data-product-id="${id}">
      <div>
        <div class="relative">
          ${image}
          <span class="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[11px] font-bold border shadow-2xs backdrop-blur-xs ${categoryStyle(prod.category).badge}">
            ${escapeHtml(prod.category)}
          </span>
          <div class="absolute top-2.5 right-2.5 flex gap-1 no-vitrine">
            <button data-product-action="edit" title="Editar" class="p-1.5 rounded-lg bg-white/90 text-slate-700 hover:bg-indigo-600 hover:text-white shadow-xs border border-slate-200 transition">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </button>
            <button data-product-action="delete" title="Excluir" class="p-1.5 rounded-lg bg-white/90 text-rose-600 hover:bg-rose-600 hover:text-white shadow-xs border border-slate-200 transition">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </div>

        <div class="p-4">
          <div class="flex items-start justify-between gap-2">
            <h3 class="font-bold text-slate-900 text-base leading-snug">${escapeHtml(prod.name)}</h3>
          </div>
          <p class="text-xl font-extrabold text-indigo-600 mt-1.5">${formatBRL(prod.priceCents)}</p>
          ${prod.description ? `<p class="text-xs text-slate-500 mt-2 line-clamp-2 leading-relaxed">${escapeHtml(prod.description)}</p>` : ''}
          ${cardTags(prod.tags, activeTags)}
          ${prod.internalNotes ? `<p class="text-[11px] text-slate-400 mt-2 font-medium no-vitrine">Interno: ${escapeHtml(prod.internalNotes)}</p>` : ''}
        </div>
      </div>

      <div class="p-3 bg-slate-50 border-t border-slate-100 space-y-2 no-vitrine">
        <button data-product-action="share" class="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-700 hover:to-teal-700 text-xs font-bold shadow-xs transition">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
          </svg>
          Enviar Foto + Texto (Zap/Insta)
        </button>
        <div class="grid grid-cols-3 gap-1.5">
          <button data-product-action="copy-photo" title="Copia a imagem do card para dar Ctrl+V no WhatsApp Web" class="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 text-[11px] font-semibold transition">
            Copiar Foto
          </button>
          <button data-product-action="download" title="Baixa o card pronto com foto e preço" class="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 text-[11px] font-semibold transition">
            Baixar Card
          </button>
          <button data-product-action="text" title="Envia apenas o texto formatado no WhatsApp" class="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white border border-slate-200 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-200 text-[11px] font-semibold transition">
            Só Texto
          </button>
        </div>
      </div>
    </div>`;
}

/** Tela 1: Catálogo & Vitrine. */
export class CatalogView {
  private category = 'Todas';
  /** Chaves das etiquetas marcadas no filtro (basta o produto ter uma delas). */
  private selectedTags: string[] = [];
  private untaggedOnly = false;
  private tagInfo: ProductTagsDTO = { tags: [], untaggedCount: 0 };
  private products: ProductDTO[] = [];
  /** "Até R$ 20" / "Até R$ 50" (em centavos); null = qualquer preço. */
  private maxPrice: number | null = null;
  /** Modo seleção (compartilhado por "Etiquetar" e "Gerar PDF"): `null` quando desligado. A ordem de inserção é a numeração do PDF. */
  private selection: Set<string> | null = null;
  /** Todos os produtos do catálogo (para a faixa de preço dos marcados, que podem estar fora do filtro). */
  private known = new Map<string, ProductDTO>();
  /** "Ajustar seleção": regerar a mesma lista. Sair do modo, Limpar e Reusar descartam. */
  private adjusting: { id: string; label: string } | null = null;

  constructor(
    private readonly modal: ProductModal,
    private readonly bulkTags: BulkTagPanel,
    private readonly selectionLinks: CatalogSelectionLinks
  ) {}

  init(): void {
    byId('catalog-search').addEventListener('input', () => void this.render());
    delegate(byId('catalog-category-filters'), 'click', '.cat-filter-btn', (btn) => this.setCategory(btn.dataset.cat!));
    delegate(byId('catalog-price-filters'), 'click', '[data-price]', (btn) => this.setMaxPrice(btn.dataset.price ? Number(btn.dataset.price) : null));
    document.querySelectorAll('[data-action="open-selections"]').forEach((b) => b.addEventListener('click', () => this.selectionLinks.openSelections()));
    document.querySelectorAll('[data-action="new-product"]').forEach((b) => b.addEventListener('click', () => void this.modal.open()));
    document.querySelectorAll('[data-action="copy-catalog"]').forEach((b) => b.addEventListener('click', () => void this.copyFullCatalog()));
    document.querySelectorAll('[data-action="toggle-vitrine"]').forEach((b) => b.addEventListener('click', () => this.toggleVitrine()));

    const view = byId('view-catalogo');
    // Etiqueta no card, na faixa ou no "Mais": liga ou desliga o filtro.
    delegate(view, 'click', '[data-tag-filter]', (btn) => this.toggleTag(btn.dataset.tagFilter!));
    delegate(view, 'click', '[data-tag-untagged]', () => this.toggleUntagged());
    delegate(view, 'click', '[data-tag-more]', (btn) => this.toggleMore(btn));
    delegate(view, 'click', '[data-action="clear-catalog-filters"]', () => this.clearFilters());
    document.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('[data-tag-more], #catalog-tag-more-panel')) this.closeMore();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !byId('catalog-tag-more-panel').classList.contains('hidden')) this.closeMore();
    });
    window.addEventListener('resize', () => this.fitTagStrip());

    // Modo seleção
    document.querySelectorAll('[data-action="toggle-selection"]').forEach((b) => b.addEventListener('click', () => this.toggleSelection()));
    byId('catalog-select-visible').addEventListener('click', () => this.selectVisible());
    byId('catalog-selection-clear').addEventListener('click', () =>
      this.updateSelection(() => {
        this.selection?.clear();
        this.adjusting = null;
      })
    );
    byId('catalog-selection-pdf').addEventListener('click', () => this.generatePdf());
    byId('catalog-selection-exit').addEventListener('click', () => this.exitSelection());
    byId('catalog-selection-tag').addEventListener('click', () => void this.openBulkTags());

    const grid = byId('catalog-grid');
    // Foto quebrada (link fora do ar): mostra o placeholder da categoria
    grid.addEventListener(
      'error',
      (e) => {
        const img = e.target as HTMLElement;
        if (img.tagName !== 'IMG' || !img.hasAttribute('data-fallback')) return;
        img.style.display = 'none';
        (img.nextElementSibling as HTMLElement | null)?.style.setProperty('display', 'block');
      },
      true
    );
    delegate(grid, 'click', '[data-product-action]', (btn) => {
      const id = btn.closest<HTMLElement>('[data-product-id]')?.dataset.productId;
      if (id) void this.handleAction(btn.dataset.productAction!, id, btn as HTMLButtonElement);
    });
    delegate(grid, 'click', '[data-select-product]', (card) => {
      const id = card.dataset.selectProduct!;
      this.updateSelection(() => (this.selection?.has(id) ? this.selection.delete(id) : this.selection?.add(id)));
    });
  }

  async render(): Promise<void> {
    await this.renderFilters();
    const tagInfo = await attempt(() => api.catalog.tags());
    if (!tagInfo) return;
    this.tagInfo = tagInfo;
    // Uma etiqueta que saiu do último produto sai do filtro sozinha (a chave sobrevive a mudanças de grafia).
    this.selectedTags = this.selectedTags.filter((key) => tagInfo.tags.some((t) => t.key === key));
    if (tagInfo.untaggedCount === 0) this.untaggedOnly = false;

    this.renderPriceFilters();
    const products = await attempt(() => api.catalog.list(this.filter()));
    if (!products) return;
    this.products = products;
    if (!this.hasFilters) this.known = new Map(products.map((p) => [p.id, p]));
    else for (const p of products) this.known.set(p.id, p);
    await this.pruneSelection();
    // O resumo primeiro: ele ocupa espaço na linha da faixa, que é medida depois.
    this.renderSummary();
    byId('catalog-tag-row').classList.toggle('hidden', this.tagInfo.tags.length === 0 && !this.hasFilters);
    this.renderTagStrip();
    this.renderGrid();
    this.renderSelectionBar();
  }

  /** Produtos excluídos (ou trocados por um backup) saem da seleção. */
  private async pruneSelection(): Promise<void> {
    if (!this.selection || this.selection.size === 0) return;
    const all = this.hasFilters ? await attempt(() => api.catalog.list()) : this.products;
    if (!all || !this.selection) return; // a seleção pode ter sido fechada durante a consulta
    this.known = new Map(all.map((p) => [p.id, p]));
    const existing = new Set(all.map((p) => p.id));
    for (const id of [...this.selection]) if (!existing.has(id)) this.selection.delete(id);
  }

  private filter(): CatalogFilter {
    return {
      search: inputValue('catalog-search'),
      category: this.category,
      maxPriceCents: this.maxPrice,
      ...(this.untaggedOnly ? { untaggedOnly: true } : { tags: [...this.selectedTags] })
    };
  }

  private get hasFilters(): boolean {
    return (
      inputValue('catalog-search').trim() !== '' || this.category !== 'Todas' || this.selectedTags.length > 0 || this.untaggedOnly || this.maxPrice !== null
    );
  }

  private renderGrid(): void {
    const grid = byId('catalog-grid');
    grid.classList.toggle('pb-24', this.selection !== null);
    if (this.products.length === 0) {
      grid.innerHTML = this.hasFilters
        ? `
        <div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <p class="text-slate-600 font-semibold">Nenhum produto combina com esses filtros.</p>
          <button type="button" data-action="clear-catalog-filters" class="mt-2 text-xs font-semibold text-indigo-600 hover:underline">Limpar filtros</button>
        </div>`
        : `
        <div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <p class="text-slate-600 font-semibold">Nenhum produto encontrado no catálogo.</p>
          <p class="text-xs text-slate-400 mt-1">Clique em "+ Novo Produto / Kit" para adicionar itens ao seu catálogo.</p>
        </div>`;
      return;
    }
    const selection = this.selection;
    grid.innerHTML = selection
      ? (() => {
          const order = new Map([...selection].map((id, i) => [id, i + 1]));
          return this.products.map((p) => compactCard(p, order.get(p.id) ?? null)).join('');
        })()
      : this.products.map((p) => productCard(p, this.selectedTags)).join('');
  }

  /** "N produtos · Limpar filtros", quando há algum filtro ligado. */
  private renderSummary(): void {
    const summary = byId('catalog-filter-summary');
    summary.classList.toggle('hidden', !this.hasFilters);
    summary.innerHTML = `<span data-filter-count>${productsText(this.products.length)}</span> · <button type="button" data-action="clear-catalog-filters" class="font-semibold text-indigo-600 hover:underline">Limpar filtros</button>`;
  }

  /**
   * Faixa "Etiquetas" numa linha só: as mais usadas (com a contagem do catálogo
   * inteiro), "Mais (N)" com as que não couberem e "Sem etiqueta · N" no fim.
   * As marcadas ficam sempre à vista, para poderem ser desmarcadas.
   */
  private renderTagStrip(): void {
    const strip = byId('catalog-tag-filters');
    const { tags, untaggedCount } = this.tagInfo;
    strip.classList.toggle('hidden', tags.length === 0);
    this.closeMore();
    if (tags.length === 0) {
      strip.innerHTML = '';
      return;
    }
    const chips = tags
      .map((t) => {
        const on = this.selectedTags.includes(t.key);
        return `<button type="button" data-tag-filter="${escapeHtml(t.key)}" data-tag-strip aria-pressed="${on}" class="${stripChipClass(on)}">${on ? '✓ ' : ''}${escapeHtml(t.name)} · ${t.productCount}</button>`;
      })
      .join('');
    const untagged =
      untaggedCount > 0
        ? `<button type="button" data-tag-untagged aria-pressed="${this.untaggedOnly}" class="${stripChipClass(this.untaggedOnly)} border-dashed">${this.untaggedOnly ? '✓ ' : ''}Sem etiqueta · ${untaggedCount}</button>`
        : '';
    strip.innerHTML = `<span class="shrink-0 text-[11px] font-semibold text-slate-500">Etiquetas:</span>${chips}
      <button type="button" data-tag-more aria-haspopup="true" aria-expanded="false" class="${stripChipClass(false)}">Mais</button>${untagged}`;
    this.fitTagStrip();
  }

  /**
   * Esconde as etiquetas não marcadas, das menos usadas para as mais usadas, até a faixa caber numa linha.
   * As marcadas nunca se escondem: se só elas já não cabem, a faixa quebra em mais linhas (nada fica cortado).
   */
  private fitTagStrip(): void {
    const strip = byId('catalog-tag-filters');
    const chips = [...strip.querySelectorAll<HTMLElement>('[data-tag-strip]')];
    const more = strip.querySelector<HTMLElement>('[data-tag-more]');
    // Sem largura (outra aba ou Modo Vitrine) não dá para medir: fica como está até a próxima vez.
    if (!more || strip.clientWidth === 0) return;
    const wrap = (on: boolean) => {
      strip.classList.toggle('flex-wrap', on);
      strip.classList.toggle('whitespace-nowrap', !on);
      strip.classList.toggle('overflow-hidden', !on);
    };
    wrap(false);
    chips.forEach((c) => c.classList.remove('hidden'));
    more.classList.add('hidden');
    const overflows = () => strip.scrollWidth > strip.clientWidth;
    if (!overflows()) return;
    // Não coube: o "Mais" aparece, já com a contagem, e as menos usadas saem até caber.
    const hideable = chips.filter((c) => c.getAttribute('aria-pressed') !== 'true');
    let hidden = 0;
    if (hideable.length > 0) more.classList.remove('hidden');
    while (hideable.length > 0 && overflows()) {
      hideable.pop()!.classList.add('hidden');
      hidden += 1;
      more.textContent = `Mais (${hidden}) ▾`;
    }
    if (overflows()) wrap(true);
  }

  private toggleMore(button: HTMLElement): void {
    const panel = byId('catalog-tag-more-panel');
    if (!panel.classList.contains('hidden')) return this.closeMore();
    const hidden = this.tagInfo.tags.filter((t) =>
      byId('catalog-tag-filters').querySelector(`[data-tag-strip][data-tag-filter="${CSS.escape(t.key)}"]`)?.classList.contains('hidden')
    );
    panel.innerHTML = hidden
      .map(
        (t) =>
          `<li><button type="button" data-tag-filter="${escapeHtml(t.key)}" class="w-full flex justify-between gap-3 px-3 py-1.5 text-left text-xs hover:bg-slate-50"><span class="font-medium text-slate-700">${escapeHtml(t.name)}</span><span class="text-slate-400">${t.productCount}</span></button></li>`
      )
      .join('');
    panel.classList.remove('hidden');
    // Junto do botão, sem passar da borda direita da linha.
    const row = byId('catalog-tag-row');
    panel.style.left = `${Math.max(0, Math.min(button.offsetLeft, row.clientWidth - panel.offsetWidth))}px`;
    button.setAttribute('aria-expanded', 'true');
  }

  private closeMore(): void {
    byId('catalog-tag-more-panel').classList.add('hidden');
    document.querySelector('[data-tag-more]')?.setAttribute('aria-expanded', 'false');
  }

  /** Liga ou desliga uma etiqueta no filtro. Etiquetas e "Sem etiqueta" se excluem. */
  private toggleTag(key: string): void {
    this.selectedTags = this.selectedTags.includes(key) ? this.selectedTags.filter((k) => k !== key) : [...this.selectedTags, key];
    this.untaggedOnly = false;
    void this.render();
  }

  private toggleUntagged(): void {
    this.untaggedOnly = !this.untaggedOnly;
    if (this.untaggedOnly) this.selectedTags = [];
    void this.render();
  }

  private clearFilters(): void {
    byId<HTMLInputElement>('catalog-search').value = '';
    this.category = 'Todas';
    this.selectedTags = [];
    this.untaggedOnly = false;
    this.maxPrice = null;
    void this.render();
  }

  /** "Até R$ 20 · Até R$ 50 · Qualquer": vale também fora do modo seleção. */
  private renderPriceFilters(): void {
    byId('catalog-price-filters')
      .querySelectorAll<HTMLElement>('[data-price]')
      .forEach((btn) => {
        const on = (btn.dataset.price ? Number(btn.dataset.price) : null) === this.maxPrice;
        btn.className = on ? PRICE_ACTIVE : PRICE_IDLE;
        btn.setAttribute('aria-pressed', String(on));
      });
  }

  private setMaxPrice(cents: number | null): void {
    this.maxPrice = cents;
    void this.render();
  }

  /** Botões de filtro: "Todas" + uma por categoria cadastrada, na ordem do cadastro. */
  private async renderFilters(): Promise<void> {
    const categories = await attempt(() => api.catalog.categories());
    if (!categories) return;
    // A categoria escolhida pode ter sido renomeada ou excluída no cadastro.
    if (this.category !== 'Todas' && !categories.some((c) => c.name === this.category)) this.category = 'Todas';
    const names = ['Todas', ...categories.map((c: ProductCategoryDTO) => c.name)];
    byId('catalog-category-filters').innerHTML = names
      .map((name) => `<button type="button" data-cat="${escapeHtml(name)}" class="${name === this.category ? CAT_ACTIVE : CAT_IDLE}">${escapeHtml(name)}</button>`)
      .join('');
  }

  private setCategory(category: string): void {
    this.category = category;
    void this.render();
  }

  // ---------------------------------------------------------------- modo seleção

  private toggleSelection(): void {
    if (this.selection) return this.exitSelection();
    this.selection = new Set();
    this.renderGrid();
    this.renderSelectionBar();
  }

  /** Sai do modo seleção (e descarta o "Ajustando L12"). */
  exitSelection(): void {
    this.adjusting = null;
    if (!this.selection) return this.renderSelectionBar();
    this.selection = null;
    this.renderGrid();
    this.renderSelectionBar();
  }

  /** "Ajustar seleção": volta ao catálogo com os itens marcados, na ordem da lista. */
  async enterSelectionMode(request: { productIds: string[]; adjusting: { id: string; label: string } | null }): Promise<void> {
    this.selection = new Set(request.productIds);
    this.adjusting = request.adjusting;
    await this.render();
  }

  /** "Reusar" gera uma lista nova (e excluir a lista em ajuste): o "Ajustando L12" deixa de valer. */
  cancelAdjusting(selectionId?: string): void {
    if (selectionId && this.adjusting?.id !== selectionId) return;
    this.adjusting = null;
    this.renderSelectionBar();
  }

  /**
   * Título sugerido: "Ideias de {etiqueta}" com uma etiqueta filtrada, "Ideias de {a} e {b}" com duas
   * (se couber); senão a categoria filtrada.
   */
  private suggestedTitle(): string {
    const names = this.selectedTags.map((key) => this.tagInfo.tags.find((t) => t.key === key)?.name).filter((n): n is string => !!n);
    const two = names.length === 2 ? `Ideias de ${names.join(' e ')}` : '';
    const byTags = names.length === 1 ? `Ideias de ${names[0]}` : two.length <= SELECTION_TITLE_MAX ? two : '';
    const title = byTags || (this.category !== 'Todas' ? this.category : 'Seleção de produtos');
    return title.slice(0, SELECTION_TITLE_MAX);
  }

  private generatePdf(): void {
    if (!this.selection || this.selection.size === 0) return;
    const count = this.selection.size;
    if (count > MAX_PDF_ITEMS) {
      const extra = count - MAX_PDF_ITEMS;
      showToast(`O PDF pode ter até ${MAX_PDF_ITEMS} produtos. Desmarque ${extra === 1 ? '1 produto' : `${extra} produtos`} para gerar.`, 'amber');
      return;
    }
    this.selectionLinks.generatePdf({ productIds: [...this.selection], suggestedTitle: this.suggestedTitle(), adjustingId: this.adjusting?.id ?? null });
  }

  /** "R$ 14 a R$ 42" (ou um preço só) dos produtos marcados. */
  private selectedRange(): string {
    const prices = [...(this.selection ?? [])].flatMap((id) => (this.known.has(id) ? [this.known.get(id)!.priceCents] : []));
    if (prices.length === 0) return '';
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return min === max ? reais(min) : `${reais(min)} a ${reais(max)}`;
  }

  private selectVisible(): void {
    this.updateSelection(() => this.products.forEach((p) => this.selection?.add(p.id)));
  }

  private updateSelection(change: () => void): void {
    if (!this.selection) return;
    change();
    this.renderGrid();
    this.renderSelectionBar();
  }

  private renderSelectionBar(): void {
    const active = this.selection !== null;
    const count = this.selection?.size ?? 0;
    byId('catalog-selection-tools').classList.toggle('hidden', !active);
    // A dica de "Enviar Foto + Texto" não vale no modo seleção: some para caber mais produtos na tela.
    byId('catalog-share-tip').classList.toggle('hidden', active);
    byId('catalog-selection-bar').classList.toggle('hidden', !active);
    document.querySelectorAll<HTMLElement>('[data-action="toggle-selection"]').forEach((b) => b.setAttribute('aria-pressed', String(active)));
    byId('catalog-select-visible').textContent = `Selecionar todos os visíveis (${this.products.length})`;
    byId('catalog-selection-count').textContent = count === 1 ? '1 selecionado' : `${count} selecionados`;
    const range = this.selectedRange();
    byId('catalog-selection-range').textContent = count > 1 ? `na ordem em que foram marcados${range ? ` · ${range}` : ''}` : range;
    const tag = byId<HTMLButtonElement>('catalog-selection-tag');
    tag.disabled = count === 0;
    byId('catalog-selection-tag-label').textContent = `Etiquetar (${count})`;
    byId<HTMLButtonElement>('catalog-selection-pdf').disabled = count === 0;
    byId('catalog-selection-pdf-label').textContent = `Gerar PDF (${count})`;
    const adjusting = byId('catalog-adjusting');
    adjusting.classList.toggle('hidden', !this.adjusting);
    adjusting.textContent = this.adjusting ? `Ajustando ${this.adjusting.label}: ao gerar, a mesma lista é refeita` : '';
  }

  /** "Etiquetar (N)": painel com as etiquetas dos selecionados. Etiquetar não tem limite de itens. */
  private async openBulkTags(): Promise<void> {
    if (!this.selection || this.selection.size === 0) return;
    const all = await attempt(() => api.catalog.list());
    if (!all) return;
    // Na ordem em que foram marcados (é a numeração do PDF); excluídos enquanto selecionados saem.
    const byProduct = new Map(all.map((p) => [p.id, p]));
    const chosen = [...this.selection].flatMap((id) => (byProduct.has(id) ? [byProduct.get(id)!] : []));
    this.selection = new Set(chosen.map((p) => p.id));
    this.renderSelectionBar();
    if (chosen.length > 0) this.bulkTags.open(chosen, this.tagInfo.tags);
  }

  private toggleVitrine(): void {
    document.body.classList.toggle('vitrine-mode');
    if (document.body.classList.contains('vitrine-mode')) {
      this.exitSelection(); // o Modo Vitrine é para a cliente: sai do modo seleção
      // O Modo Vitrine fica no menu de Configurações: pode ser ligado de qualquer aba.
      switchTab('catalogo');
      window.scrollTo({ top: 0 });
      showToast('Modo Vitrine ativado! Tire print da tela para postar no Stories.', 'amber');
    } else {
      this.fitTagStrip(); // a faixa não pôde ser medida enquanto estava escondida
    }
  }

  private async copyFullCatalog(): Promise<void> {
    const text = await attempt(() => api.catalog.fullCatalogText());
    if (!text) return;
    await api.sharing.copyText(text);
    showToast('Lista completa do catálogo copiada para o WhatsApp!', 'emerald');
  }

  private async handleAction(action: string, id: string, button: HTMLButtonElement): Promise<void> {
    const prod = this.products.find((p) => p.id === id);
    if (!prod) return;

    switch (action) {
      case 'edit':
        return this.modal.open(id);
      case 'delete':
        return this.remove(prod);
      case 'text': {
        const text = await attempt(() => api.catalog.productShareText(id));
        if (text) await attempt(() => api.sharing.openWhatsApp(text));
        return;
      }
    }

    button.disabled = true;
    try {
      if (action === 'share') showToast('Gerando card promocional com foto...', 'success');
      const png = await generateProductCard(prod, (await api.atelier.profile()).brandName);
      if (action === 'share') {
        const text = await api.catalog.productShareText(id);
        await api.sharing.copyImage(png);
        await api.sharing.openWhatsApp(text);
        showToast('Card copiado! Na conversa do WhatsApp, aperte Ctrl+V para colar a foto.', 'emerald');
      } else if (action === 'copy-photo') {
        await api.sharing.copyImage(png);
        showToast('Foto do Card copiada! Aperte Ctrl+V direto no WhatsApp Web.', 'emerald');
      } else if (action === 'download') {
        const path = await api.sharing.saveCardImage(prod.name, png);
        if (path) showToast('Card promocional salvo! Pronto para postar no WhatsApp/Instagram.', 'emerald');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível gerar o card.', 'rose');
    } finally {
      button.disabled = false;
    }
  }

  private async remove(prod: ProductDTO): Promise<void> {
    const ok = await confirmAction({
      title: 'Excluir Produto',
      message: `Deseja remover "${prod.name}" do seu catálogo?`,
      confirmText: 'Excluir',
      confirmClass: 'bg-rose-600 hover:bg-rose-700'
    });
    if (!ok) return;
    await attempt(() => api.catalog.remove(prod.id));
    showToast('Produto removido.', 'success');
    await notifyDataChanged();
  }
}
