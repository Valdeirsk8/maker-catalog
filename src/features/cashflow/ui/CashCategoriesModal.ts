import { api } from '@shared/ui/api';
import { categoryEditRow, categoryRow, countText, type CategoryRowView } from '@shared/ui/categoryList';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, delegate, hideModal, inputValue, setInputValue, showModal } from '@shared/ui/dom';
import { notifyDataChanged } from '@shared/ui/events';
import { attempt, showToast } from '@shared/ui/toast';
import type { CashCategoryDTO } from '../application/CashFlowService';
import { CATEGORY_NAME_MAX_LENGTH } from '../domain/CashCategory';
import type { TransactionType } from '../domain/TransactionCategory';

const MODAL = 'modal-cash-categories';
const TYPE_NAME: Record<TransactionType, string> = { entrada: 'entrada', saida: 'saída' };

const usage = (count: number) => countText(count, 'lançamento', 'lançamentos');

const view = (c: CashCategoryDTO): CategoryRowView => ({
  id: c.id,
  label: c.label,
  name: c.name,
  isDefault: c.isDefault,
  usage: usage(c.transactionCount),
  dotClass: c.type === 'entrada' ? 'bg-emerald-500' : 'bg-rose-500'
});

/** Cadastro das categorias financeiras de entrada e de saída. */
export class CashCategoriesModal {
  private visible = false;
  private categories: CashCategoryDTO[] = [];
  private editingId: string | null = null;

  init(): void {
    document.querySelectorAll<HTMLElement>('[data-action="open-cash-categories"]').forEach((b) =>
      b.addEventListener('click', () => void this.open(b.closest('#tx-form') ? this.formType() : undefined))
    );
    byId('cash-categories-close-btn').addEventListener('click', () => this.close());
    document.querySelector('[data-action="close-cash-categories"]')?.addEventListener('click', () => this.close());
    byId(MODAL).addEventListener('click', (event) => {
      if (event.target === event.currentTarget) this.close();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !this.visible || event.defaultPrevented) return;
      if (this.editingId) this.cancelEdit();
      else this.close();
    });

    document.querySelectorAll('input[name="category-type"]').forEach((r) =>
      r.addEventListener('change', () => {
        this.editingId = null;
        this.renderList();
        byId('cash-category-name').focus();
      })
    );
    byId<HTMLFormElement>('cash-category-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.add();
    });

    const list = byId('cash-categories-list');
    delegate(list, 'click', '[data-category-edit]', (btn) => this.startEdit(btn.dataset.categoryEdit!));
    delegate(list, 'click', '[data-category-delete]', (btn) => void this.remove(btn.dataset.categoryDelete!));
    delegate(list, 'click', '[data-category-cancel]', () => this.cancelEdit());
    delegate(list, 'submit', '[data-category-rename]', (form, event) => {
      event.preventDefault();
      void this.rename(form.dataset.categoryRename!, (form.querySelector('input') as HTMLInputElement).value);
    });
  }

  async open(type?: TransactionType): Promise<void> {
    if (type) this.setSelectedType(type);
    this.editingId = null;
    setInputValue('cash-category-name', '');
    if (!(await this.load())) return;
    showModal(MODAL);
    this.visible = true;
    byId('cash-category-name').focus();
  }

  close(): void {
    if (!this.visible) return;
    hideModal(MODAL);
    this.visible = false;
    this.editingId = null;
  }

  private selectedType(): TransactionType {
    return (document.querySelector<HTMLInputElement>('input[name="category-type"]:checked')?.value as TransactionType) ?? 'entrada';
  }

  private setSelectedType(type: TransactionType): void {
    const radio = document.querySelector<HTMLInputElement>(`input[name="category-type"][value="${type}"]`);
    if (radio) radio.checked = true;
  }

  /** Tipo marcado no lançamento rápido, para abrir o cadastro já na aba certa. */
  private formType(): TransactionType {
    return (document.querySelector<HTMLInputElement>('input[name="tx-type"]:checked')?.value as TransactionType) ?? 'entrada';
  }

  private async load(): Promise<boolean> {
    const categories = await attempt(() => api.cashflow.listCategories());
    if (!categories) return false;
    this.categories = categories;
    this.renderList();
    return true;
  }

  private renderList(): void {
    const type = this.selectedType();
    (['entrada', 'saida'] as const).forEach((t) => {
      byId(`cash-categories-count-${t}`).textContent = `(${this.categories.filter((c) => c.type === t).length})`;
    });
    byId<HTMLInputElement>('cash-category-name').placeholder = `Nova categoria de ${TYPE_NAME[type]}`;

    const items = this.categories.filter((c) => c.type === type);
    byId('cash-categories-list').innerHTML = items.map((c) => (c.id === this.editingId ? this.editRow(c) : this.row(c))).join('');
  }

  private row(c: CashCategoryDTO): string {
    return categoryRow(view(c));
  }

  private editRow(c: CashCategoryDTO): string {
    const n = c.transactionCount;
    const hint = n > 0 ? `${usage(n)} também ${n === 1 ? 'passará' : 'passarão'} a usar o novo nome.` : '';
    return categoryEditRow(view(c), CATEGORY_NAME_MAX_LENGTH, hint);
  }

  private startEdit(id: string): void {
    this.editingId = id;
    this.renderList();
    const input = document.querySelector<HTMLInputElement>(`[data-category-rename="${CSS.escape(id)}"] input`);
    input?.focus();
    input?.select();
  }

  private cancelEdit(): void {
    const id = this.editingId;
    this.editingId = null;
    this.renderList();
    if (id) document.querySelector<HTMLElement>(`[data-category-edit="${CSS.escape(id)}"]`)?.focus();
  }

  private async add(): Promise<void> {
    const type = this.selectedType();
    const saved = await attempt(() => api.cashflow.addCategory({ type, name: inputValue('cash-category-name') }));
    if (!saved) return;
    setInputValue('cash-category-name', '');
    showToast(`Categoria "${saved.label}" cadastrada!`, 'emerald');
    await this.changed();
    byId('cash-category-name').focus();
  }

  private async rename(id: string, name: string): Promise<void> {
    const saved = await attempt(() => api.cashflow.renameCategory(id, name));
    if (!saved) return;
    this.editingId = null;
    showToast(`Categoria renomeada para "${saved.label}".`, 'success');
    await this.changed();
  }

  private async remove(id: string): Promise<void> {
    const category = this.categories.find((c) => c.id === id);
    if (!category) return;
    const inUse =
      category.transactionCount > 0
        ? ` ${usage(category.transactionCount)} ${category.transactionCount === 1 ? 'continua' : 'continuam'} no histórico com este nome.`
        : '';
    const ok = await confirmAction({
      title: 'Excluir Categoria',
      message: `Excluir a categoria "${category.label}"? Ela deixa de aparecer no lançamento rápido.${inUse}`,
      confirmText: 'Excluir',
      confirmClass: 'bg-rose-600 hover:bg-rose-700'
    });
    if (!ok) return;
    // removeCategory não devolve nada: `attempt` não diferenciaria sucesso de erro.
    try {
      await api.cashflow.removeCategory(id);
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'rose');
      return;
    }
    showToast('Categoria excluída.', 'success');
    await this.changed();
  }

  /** Recarrega a lista e avisa as telas (o lançamento rápido atualiza as opções). */
  private async changed(): Promise<void> {
    await this.load();
    await notifyDataChanged();
  }
}
