import { api } from '@shared/ui/api';
import { categoryEditRow, categoryRow, countText, type CategoryRowView } from '@shared/ui/categoryList';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, delegate, hideModal, inputValue, setInputValue, showModal } from '@shared/ui/dom';
import { notifyDataChanged } from '@shared/ui/events';
import { attempt, showToast } from '@shared/ui/toast';
import type { ProductCategoryDTO } from '../application/CatalogService';
import { PRODUCT_CATEGORY_NAME_MAX_LENGTH } from '../domain/CatalogCategory';
import { categoryStyle } from './categoryStyle';

const MODAL = 'modal-product-categories';
const usage = (count: number) => countText(count, 'produto', 'produtos');

const view = (c: ProductCategoryDTO): CategoryRowView => ({
  id: c.id,
  label: c.name,
  name: c.name,
  isDefault: c.isDefault,
  usage: usage(c.productCount),
  dotClass: categoryStyle(c.name).dot
});

/** Cadastro das categorias de produtos do catálogo. */
export class CatalogCategoriesModal {
  private visible = false;
  private categories: ProductCategoryDTO[] = [];
  private editingId: string | null = null;

  init(): void {
    document.querySelectorAll('[data-action="open-product-categories"]').forEach((b) => b.addEventListener('click', () => void this.open()));
    byId('product-categories-close-btn').addEventListener('click', () => this.close());
    document.querySelector('[data-action="close-product-categories"]')?.addEventListener('click', () => this.close());
    byId(MODAL).addEventListener('click', (event) => {
      if (event.target === event.currentTarget) this.close();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !this.visible || event.defaultPrevented) return;
      event.preventDefault(); // o cadastro de produto, por baixo, continua aberto
      if (this.editingId) this.cancelEdit();
      else this.close();
    });

    byId<HTMLFormElement>('product-category-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.add();
    });

    const list = byId('product-categories-list');
    delegate(list, 'click', '[data-category-edit]', (btn) => this.startEdit(btn.dataset.categoryEdit!));
    delegate(list, 'click', '[data-category-delete]', (btn) => void this.remove(btn.dataset.categoryDelete!));
    delegate(list, 'click', '[data-category-cancel]', () => this.cancelEdit());
    delegate(list, 'submit', '[data-category-rename]', (form, event) => {
      event.preventDefault();
      void this.rename(form.dataset.categoryRename!, (form.querySelector('input') as HTMLInputElement).value);
    });
  }

  async open(): Promise<void> {
    this.editingId = null;
    setInputValue('product-category-name', '');
    if (!(await this.load())) return;
    showModal(MODAL);
    this.visible = true;
    byId('product-category-name').focus();
  }

  close(): void {
    if (!this.visible) return;
    hideModal(MODAL);
    this.visible = false;
    this.editingId = null;
  }

  private async load(): Promise<boolean> {
    const categories = await attempt(() => api.catalog.categories());
    if (!categories) return false;
    this.categories = categories;
    this.renderList();
    return true;
  }

  private renderList(): void {
    byId('product-categories-list').innerHTML = this.categories
      .map((c) => {
        if (c.id !== this.editingId) return categoryRow(view(c));
        const n = c.productCount;
        const hint = n > 0 ? `${usage(n)} também ${n === 1 ? 'passará' : 'passarão'} a usar o novo nome.` : '';
        return categoryEditRow(view(c), PRODUCT_CATEGORY_NAME_MAX_LENGTH, hint);
      })
      .join('');
  }

  private startEdit(id: string): void {
    this.editingId = id;
    this.renderList();
    const input = document.querySelector<HTMLInputElement>(`#product-categories-list [data-category-rename="${CSS.escape(id)}"] input`);
    input?.focus();
    input?.select();
  }

  private cancelEdit(): void {
    const id = this.editingId;
    this.editingId = null;
    this.renderList();
    if (id) document.querySelector<HTMLElement>(`#product-categories-list [data-category-edit="${CSS.escape(id)}"]`)?.focus();
  }

  private async add(): Promise<void> {
    const saved = await attempt(() => api.catalog.addCategory(inputValue('product-category-name')));
    if (!saved) return;
    setInputValue('product-category-name', '');
    showToast(`Categoria "${saved.name}" cadastrada!`, 'emerald');
    await this.changed();
    byId('product-category-name').focus();
  }

  private async rename(id: string, name: string): Promise<void> {
    const saved = await attempt(() => api.catalog.renameCategory(id, name));
    if (!saved) return;
    this.editingId = null;
    showToast(`Categoria renomeada para "${saved.name}".`, 'success');
    await this.changed();
  }

  private async remove(id: string): Promise<void> {
    const category = this.categories.find((c) => c.id === id);
    if (!category) return;
    // Em uso: o processo principal recusa com a explicação; não vale pedir confirmação.
    if (category.productCount === 0) {
      const ok = await confirmAction({
        title: 'Excluir Categoria',
        message: `Excluir a categoria "${category.name}"? Ela deixa de aparecer no cadastro de produtos e nos filtros do catálogo.`,
        confirmText: 'Excluir',
        confirmClass: 'bg-rose-600 hover:bg-rose-700'
      });
      if (!ok) return;
    }
    // removeCategory não devolve nada: `attempt` não diferenciaria sucesso de erro.
    try {
      await api.catalog.removeCategory(id);
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'rose');
      return;
    }
    showToast('Categoria excluída.', 'success');
    await this.changed();
  }

  /** Recarrega a lista e avisa as telas (filtros do catálogo e cadastro de produto). */
  private async changed(): Promise<void> {
    await this.load();
    await notifyDataChanged();
  }
}
