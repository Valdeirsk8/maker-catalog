import { api } from '@shared/ui/api';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, delegate, escapeHtml, inputValue } from '@shared/ui/dom';
import { notifyDataChanged } from '@shared/ui/events';
import { formatBRL } from '@shared/ui/format';
import { switchTab } from '@shared/ui/tabs';
import { attempt, showToast } from '@shared/ui/toast';
import type { ProductDTO } from '../application/CatalogService';
import type { ProductCategory } from '../domain/ProductCategory';
import { generateProductCard } from './productCardImage';
import type { ProductModal } from './ProductModal';

const PLACEHOLDER: Record<ProductCategory, { bg: string; stroke: string; label: string }> = {
  Chaveiros: { bg: '#EEF2FF', stroke: '#4F46E5', label: 'Chaveiro 3D' },
  Kits: { bg: '#ECFDF5', stroke: '#059669', label: 'Kit Exclusivo' },
  Decoração: { bg: '#FFFBEB', stroke: '#D97706', label: 'Decoração 3D' },
  Utilidades: { bg: '#F1F5F9', stroke: '#475569', label: 'Utilidade 3D' }
};

const BADGE: Record<ProductCategory, string> = {
  Chaveiros: 'bg-indigo-50 text-indigo-700 border-indigo-100',
  Kits: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  Decoração: 'bg-amber-50 text-amber-700 border-amber-100',
  Utilidades: 'bg-slate-100 text-slate-700 border-slate-200'
};

const CAT_ACTIVE = 'cat-filter-btn px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white transition';
const CAT_IDLE = 'cat-filter-btn px-3.5 py-2 rounded-xl text-xs font-semibold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition';

function placeholder(category: ProductCategory): string {
  const c = PLACEHOLDER[category] ?? PLACEHOLDER.Utilidades;
  return `
    <div class="w-full h-44 flex flex-col items-center justify-center rounded-t-2xl border-b border-slate-100" style="background-color: ${c.bg}">
      <svg class="w-12 h-12 mb-1.5 opacity-80" fill="none" stroke="${c.stroke}" stroke-width="1.75" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z" />
        <polyline stroke-linecap="round" stroke-linejoin="round" points="3.27 6.96 12 12.01 20.73 6.96" />
        <line stroke-linecap="round" stroke-linejoin="round" x1="12" y1="22.08" x2="12" y2="12" />
      </svg>
      <span class="text-xs font-semibold" style="color: ${c.stroke}">${c.label}</span>
    </div>`;
}

function productCard(prod: ProductDTO): string {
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
          <span class="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[11px] font-bold border shadow-2xs backdrop-blur-xs ${BADGE[prod.category] ?? 'bg-slate-100 text-slate-700'}">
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
  private category: ProductCategory | 'Todas' = 'Todas';
  private products: ProductDTO[] = [];

  constructor(private readonly modal: ProductModal) {}

  init(): void {
    byId('catalog-search').addEventListener('input', () => void this.render());
    document.querySelectorAll<HTMLElement>('.cat-filter-btn').forEach((btn) =>
      btn.addEventListener('click', () => this.setCategory(btn.dataset.cat as ProductCategory | 'Todas'))
    );
    document.querySelectorAll('[data-action="new-product"]').forEach((b) => b.addEventListener('click', () => void this.modal.open()));
    document.querySelectorAll('[data-action="copy-catalog"]').forEach((b) => b.addEventListener('click', () => void this.copyFullCatalog()));
    document.querySelectorAll('[data-action="toggle-vitrine"]').forEach((b) => b.addEventListener('click', () => this.toggleVitrine()));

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
  }

  async render(): Promise<void> {
    const products = await attempt(() => api.catalog.list({ search: inputValue('catalog-search'), category: this.category }));
    if (!products) return;
    this.products = products;
    const grid = byId('catalog-grid');

    if (products.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <p class="text-slate-600 font-semibold">Nenhum produto encontrado nesta busca.</p>
          <p class="text-xs text-slate-400 mt-1">Clique em "+ Novo Produto / Kit" para adicionar itens ao seu catálogo.</p>
        </div>`;
      return;
    }
    grid.innerHTML = products.map(productCard).join('');
  }

  private setCategory(category: ProductCategory | 'Todas'): void {
    this.category = category;
    document.querySelectorAll<HTMLElement>('.cat-filter-btn').forEach((btn) => {
      btn.className = btn.dataset.cat === category ? CAT_ACTIVE : CAT_IDLE;
    });
    void this.render();
  }

  private toggleVitrine(): void {
    document.body.classList.toggle('vitrine-mode');
    if (document.body.classList.contains('vitrine-mode')) {
      // O Modo Vitrine fica no menu de Configurações: pode ser ligado de qualquer aba.
      switchTab('catalogo');
      window.scrollTo({ top: 0 });
      showToast('Modo Vitrine ativado! Tire print da tela para postar no Stories.', 'amber');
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
      const png = await generateProductCard(prod);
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
