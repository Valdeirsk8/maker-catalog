import { api } from '@shared/ui/api';
import { byId, escapeHtml, hideModal, inputValue, setInputValue, showModal } from '@shared/ui/dom';
import { onDataChanged } from '@shared/ui/events';
import { centsToInput, reaisToCents } from '@shared/ui/format';
import { attempt, showToast } from '@shared/ui/toast';
import { compressImageFile } from './imageCompression';
import { TagField } from './TagField';

export interface ProductDraft {
  priceCents?: number;
  internalNotes?: string;
}

/** Modal de cadastro/edição de Produto ou Kit. */
export class ProductModal {
  private currentImage = '';
  private readonly tags = new TagField();

  constructor(private readonly onSaved: () => void) {}

  init(): void {
    document.querySelectorAll('[data-action="close-product-modal"]').forEach((b) => b.addEventListener('click', () => this.close()));
    byId<HTMLFormElement>('product-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.save();
    });
    byId<HTMLInputElement>('prod-image-file').addEventListener('change', (e) => void this.handleUpload(e));
    byId<HTMLInputElement>('prod-image-url').addEventListener('input', (e) => this.preview((e.target as HTMLInputElement).value));
    byId('prod-image-clear').addEventListener('click', () => this.clearImage());
    this.tags.init();
    // Categorias criadas ou renomeadas no cadastro (aberto por cima deste modal) já aparecem na lista.
    onDataChanged(() => this.loadCategories());
  }

  /**
   * Preenche a lista com as categorias cadastradas. Mantém a escolhida pelo id,
   * para continuar marcada mesmo se tiver sido renomeada no cadastro.
   */
  private async loadCategories(keepSelection = true): Promise<void> {
    const select = byId<HTMLSelectElement>('prod-category');
    const selectedId = keepSelection ? select.selectedOptions[0]?.dataset.categoryId : undefined;
    const categories = await attempt(() => api.catalog.categories());
    if (!categories) return;
    select.innerHTML = categories
      .map((c) => `<option value="${escapeHtml(c.name)}" data-category-id="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
      .join('');
    const kept = categories.find((c) => c.id === selectedId);
    if (kept) select.value = kept.name;
  }

  async open(id: string | null = null, draft: ProductDraft = {}): Promise<void> {
    setInputValue('prod-id', '');
    setInputValue('prod-name', '');
    await this.loadCategories(false);
    setInputValue('prod-price', draft.priceCents !== undefined ? centsToInput(draft.priceCents) : '');
    setInputValue('prod-image-url', '');
    setInputValue('prod-desc', '');
    setInputValue('prod-internal', draft.internalNotes ?? '');
    this.clearImage();
    byId('modal-product-title').textContent = 'Novo Produto / Kit';
    const catalogTags = (await attempt(() => api.catalog.tags()))?.tags ?? [];
    this.tags.load([], catalogTags);

    if (id) {
      const prod = await attempt(() => api.catalog.get(id));
      if (prod) {
        this.tags.load(prod.tags, catalogTags);
        byId('modal-product-title').textContent = 'Editar Produto / Kit';
        setInputValue('prod-id', prod.id);
        setInputValue('prod-name', prod.name);
        setInputValue('prod-category', prod.category);
        setInputValue('prod-price', centsToInput(prod.priceCents));
        setInputValue('prod-desc', prod.description);
        setInputValue('prod-internal', prod.internalNotes);
        if (prod.image) {
          if (!prod.image.startsWith('data:')) setInputValue('prod-image-url', prod.image);
          this.preview(prod.image);
        }
      }
    }
    showModal('modal-product');
    byId<HTMLInputElement>('prod-name').focus();
  }

  close(): void {
    hideModal('modal-product');
  }

  private async handleUpload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const dataUrl = await attempt(() => compressImageFile(file));
    if (!dataUrl) return;
    setInputValue('prod-image-url', '');
    this.preview(dataUrl);
  }

  private preview(src: string): void {
    const box = byId('prod-img-preview-box');
    if (!src) {
      this.clearImage();
      return;
    }
    this.currentImage = src;
    byId<HTMLImageElement>('prod-img-preview').src = src;
    box.classList.remove('hidden');
    box.classList.add('flex');
  }

  private clearImage(): void {
    this.currentImage = '';
    const box = byId('prod-img-preview-box');
    box.classList.add('hidden');
    box.classList.remove('flex');
  }

  private async save(): Promise<void> {
    const id = inputValue('prod-id');
    // O texto digitado no campo de etiquetas e não confirmado também entra.
    const tags = this.tags.value();
    const saved = await attempt(() =>
      api.catalog.save({
        id: id || null,
        name: inputValue('prod-name'),
        category: inputValue('prod-category'),
        priceCents: reaisToCents(inputValue('prod-price')),
        image: this.currentImage || inputValue('prod-image-url').trim(),
        description: inputValue('prod-desc'),
        internalNotes: inputValue('prod-internal'),
        tags: tags.tags
      })
    );
    if (!saved) return;
    showToast(id ? 'Produto atualizado com sucesso!' : 'Produto adicionado ao catálogo!', 'emerald');
    if (tags.warning) showToast(tags.warning, 'amber');
    this.close();
    this.onSaved();
  }
}
