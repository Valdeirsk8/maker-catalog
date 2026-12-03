import { api } from '@shared/ui/api';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, delegate, escapeHtml, hideModal, inputValue, setInputValue, showModal } from '@shared/ui/dom';
import { notifyDataChanged } from '@shared/ui/events';
import { attempt, showToast } from '@shared/ui/toast';
import type { CashCategoryDTO } from '../application/CashFlowService';
import type { TransactionType } from '../domain/TransactionCategory';

const MODAL = 'modal-cash-categories';
const TYPE_NAME: Record<TransactionType, string> = { entrada: 'entrada', saida: 'saída' };

const ICON_EDIT =
  '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>';
const ICON_DELETE =
  '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>';
const ICON_LOCK =
  '<svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>';

const usage = (count: number) => (count === 0 ? 'Sem lançamentos' : count === 1 ? '1 lançamento' : `${count} lançamentos`);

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
    const actions = c.isDefault
      ? `<span title="Categoria padrão do app: não pode ser alterada nem excluída" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] font-bold">${ICON_LOCK} Padrão</span>`
      : `<button type="button" data-category-edit="${escapeHtml(c.id)}" title="Renomear" aria-label="Renomear ${escapeHtml(c.label)}" class="p-1.5 rounded-lg text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition">${ICON_EDIT}</button>
         <button type="button" data-category-delete="${escapeHtml(c.id)}" title="Excluir" aria-label="Excluir ${escapeHtml(c.label)}" class="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition">${ICON_DELETE}</button>`;
    return `
      <li data-category-id="${escapeHtml(c.id)}" class="flex items-center gap-3 px-3 py-2 rounded-xl border border-slate-200 bg-white">
        <span class="w-2 h-2 shrink-0 rounded-full ${c.type === 'entrada' ? 'bg-emerald-500' : 'bg-rose-500'}"></span>
        <span class="flex-1 min-w-0">
          <span class="block text-sm font-semibold text-slate-800 truncate">${escapeHtml(c.label)}</span>
          <span class="block text-[11px] text-slate-400">${usage(c.transactionCount)}</span>
        </span>
        <span class="flex items-center gap-1 shrink-0">${actions}</span>
      </li>`;
  }

  private editRow(c: CashCategoryDTO): string {
    return `
      <li data-category-id="${escapeHtml(c.id)}" class="px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50/40">
        <form data-category-rename="${escapeHtml(c.id)}" class="flex gap-2">
          <input type="text" maxlength="40" value="${escapeHtml(c.name)}" aria-label="Novo nome da categoria" class="flex-1 min-w-0 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          <button type="submit" class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700">Salvar</button>
          <button type="button" data-category-cancel class="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200">Cancelar</button>
        </form>
        ${c.transactionCount > 0 ? `<p class="mt-1.5 text-[11px] text-slate-500">${usage(c.transactionCount)} também ${c.transactionCount === 1 ? 'passará' : 'passarão'} a usar o novo nome.</p>` : ''}
      </li>`;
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
