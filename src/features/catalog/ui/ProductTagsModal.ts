import { api } from '@shared/ui/api';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, delegate, escapeHtml, hideModal, showModal } from '@shared/ui/dom';
import { notifyDataChanged } from '@shared/ui/events';
import { attempt, showToast } from '@shared/ui/toast';
import type { ProductTagDTO } from '../application/CatalogService';
import { normalizeTagName, PRODUCT_TAG_MAX_LENGTH, tagKey } from '../domain/ProductTag';

const MODAL = 'modal-product-tags';
const products = (n: number) => (n === 1 ? '1 produto' : `${n} produtos`);

/**
 * "Etiquetas de Produtos" (Configurações → Catálogo): renomear, juntar e tirar de
 * todos. Não há "nova" nem "excluir": as etiquetas nascem no produto e somem sozinhas.
 */
export class ProductTagsModal {
  private visible = false;
  private tags: ProductTagDTO[] = [];
  private editingKey: string | null = null;

  init(): void {
    document.querySelectorAll('[data-action="open-product-tags"]').forEach((b) => b.addEventListener('click', () => void this.open()));
    document.querySelectorAll('[data-action="close-product-tags"]').forEach((b) => b.addEventListener('click', () => this.close()));
    byId(MODAL).addEventListener('click', (event) => {
      if (event.target === event.currentTarget) this.close();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !this.visible || event.defaultPrevented) return;
      event.preventDefault();
      if (this.editingKey) this.cancelEdit();
      else this.close();
    });

    const list = byId('product-tags-list');
    delegate(list, 'click', '[data-tag-rename]', (btn) => this.startEdit(btn.dataset.tagRename!));
    delegate(list, 'click', '[data-tag-remove-all]', (btn) => void this.removeAll(btn.dataset.tagRemoveAll!));
    delegate(list, 'click', '[data-tag-cancel]', () => this.cancelEdit());
    delegate(list, 'submit', '[data-tag-rename-form]', (form, event) => {
      event.preventDefault();
      void this.rename(form.dataset.tagRenameForm!, (form.querySelector('input') as HTMLInputElement).value);
    });
  }

  async open(): Promise<void> {
    this.editingKey = null;
    if (!(await this.load())) return;
    showModal(MODAL);
    this.visible = true;
  }

  close(): void {
    if (!this.visible) return;
    hideModal(MODAL);
    this.visible = false;
    this.editingKey = null;
  }

  private async load(): Promise<boolean> {
    const info = await attempt(() => api.catalog.tags());
    if (!info) return false;
    this.tags = info.tags;
    if (this.editingKey && !this.tags.some((t) => t.key === this.editingKey)) this.editingKey = null;
    this.render();
    return true;
  }

  private render(): void {
    const list = byId('product-tags-list');
    if (this.tags.length === 0) {
      list.innerHTML = '<li class="text-sm text-slate-500 py-6 text-center">Nenhuma etiqueta em uso. Elas nascem no cadastro do produto.</li>';
      return;
    }
    list.innerHTML = this.tags
      .map((t) => {
        const key = escapeHtml(t.key);
        const name = escapeHtml(t.name);
        if (t.key === this.editingKey) {
          return `
          <li data-tag-key="${key}" class="px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50/40">
            <form data-tag-rename-form="${key}" class="flex items-center gap-2">
              <input type="text" maxlength="${PRODUCT_TAG_MAX_LENGTH}" value="${name}" aria-label="Novo nome da etiqueta" class="flex-1 min-w-0 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              <button type="submit" class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700">Salvar</button>
              <button type="button" data-tag-cancel class="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200">Cancelar</button>
            </form>
            <p class="mt-1.5 text-[11px] text-slate-500">era “${name}” · ${products(t.productCount)}</p>
          </li>`;
        }
        return `
          <li data-tag-key="${key}" class="flex items-center gap-3 px-3 py-2 rounded-xl border border-slate-200 bg-white">
            <span class="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700 truncate">${name}</span>
            <span class="flex-1 text-[11px] text-slate-400">${products(t.productCount)}</span>
            <button type="button" data-tag-rename="${key}" class="text-xs font-semibold text-indigo-600 hover:underline">Renomear</button>
            <button type="button" data-tag-remove-all="${key}" class="text-xs font-semibold text-rose-600 hover:underline">Tirar de todos</button>
          </li>`;
      })
      .join('');
  }

  private startEdit(key: string): void {
    this.editingKey = key;
    this.render();
    const input = document.querySelector<HTMLInputElement>(`#product-tags-list [data-tag-rename-form="${CSS.escape(key)}"] input`);
    input?.focus();
    input?.select();
  }

  private cancelEdit(): void {
    const key = this.editingKey;
    this.editingKey = null;
    this.render();
    if (key) document.querySelector<HTMLElement>(`#product-tags-list [data-tag-rename="${CSS.escape(key)}"]`)?.focus();
  }

  /** Renomear para um nome que já existe junta as duas, depois de confirmar. */
  private async rename(key: string, name: string): Promise<void> {
    const current = this.tags.find((t) => t.key === key);
    if (!current) return;
    const newKey = tagKey(name);
    const target = newKey !== key ? this.tags.find((t) => t.key === newKey) : undefined;
    if (target) {
      const ok = await confirmAction({
        title: 'Juntar etiquetas',
        message: `Juntar ${current.productCount === 1 ? 'o produto' : `os ${products(current.productCount)}`} de “${current.name}” em “${target.name}”? Quem já tinha as duas fica só com “${target.name}”.`,
        confirmText: 'Juntar',
        confirmClass: 'bg-amber-600 hover:bg-amber-700'
      });
      if (!ok) return;
    }
    const saved = await attempt(() => api.catalog.renameTag(key, normalizeTagName(name)));
    if (!saved) return;
    this.editingKey = null;
    showToast(target ? `Etiquetas juntadas em “${saved.name}”.` : `Etiqueta renomeada para “${saved.name}”.`, 'success');
    await this.changed();
  }

  private async removeAll(key: string): Promise<void> {
    const tag = this.tags.find((t) => t.key === key);
    if (!tag) return;
    const ok = await confirmAction({
      title: 'Tirar etiqueta de todos',
      message: `Tirar “${tag.name}” de ${tag.productCount === 1 ? 'um produto' : `todos os ${tag.productCount} produtos`}? Os produtos continuam no catálogo; só a etiqueta some.`,
      confirmText: 'Tirar de todos',
      confirmClass: 'bg-rose-600 hover:bg-rose-700'
    });
    if (!ok) return;
    const removed = await attempt(() => api.catalog.removeTag(key));
    if (removed === undefined) return;
    showToast(`Etiqueta “${tag.name}” tirada de ${products(removed)}.`, 'success');
    await this.changed();
  }

  /** Recarrega a lista e avisa as telas (faixa de filtro e cards do catálogo). */
  private async changed(): Promise<void> {
    await this.load();
    await notifyDataChanged();
  }
}
