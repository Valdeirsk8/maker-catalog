import { api } from '@shared/ui/api';
import { byId, delegate, escapeHtml, hideModal, showModal } from '@shared/ui/dom';
import { notifyDataChanged } from '@shared/ui/events';
import { attempt, showToast } from '@shared/ui/toast';
import type { ProductDTO, ProductTagDTO } from '../application/CatalogService';
import { applyTagChanges, MAX_TAGS_PER_PRODUCT, PRODUCT_TAG_MAX_LENGTH, resolveTagSpelling, tagKey } from '../domain/ProductTag';
import { nextTagState, type TagState } from './bulkTagState';
import { TagAutocomplete } from './TagAutocomplete';
import { leftOutMessage } from './TagField';

const MODAL = 'modal-bulk-tags';

interface Row {
  name: string;
  key: string;
  /** Quantos selecionados já têm a etiqueta. */
  count: number;
  initial: TagState;
  state: TagState;
}

const products = (n: number) => (n === 1 ? '1 produto' : `${n} produtos`);

/** "Etiquetar (N)" do modo seleção: põe e tira etiquetas de vários produtos de uma vez. */
export class BulkTagPanel {
  private products: ProductDTO[] = [];
  private catalogTags: ProductTagDTO[] = [];
  private rows: Row[] = [];
  private visible = false;
  private warning = '';
  private autocomplete!: TagAutocomplete;

  init(): void {
    this.autocomplete = new TagAutocomplete({
      input: byId<HTMLInputElement>('bulk-tags-input'),
      list: byId('bulk-tags-options'),
      catalogTags: () => this.catalogTags,
      exclude: () => new Set(this.rows.filter((r) => r.state === 'all').map((r) => r.key)),
      onApply: (names) => this.add(names)
    });
    // Com texto digitado, "Aplicar" já vale (o texto entra como etiqueta, como no cadastro do produto).
    byId('bulk-tags-input').addEventListener('input', () => this.renderApply());
    delegate(byId('bulk-tags-list'), 'click', '[data-bulk-tag]', (btn) => {
      const row = this.rows.find((r) => r.key === btn.dataset.bulkTag);
      if (!row) return;
      row.state = nextTagState(row);
      this.render();
    });
    byId('bulk-tags-apply').addEventListener('click', () => void this.apply());
    document.querySelectorAll('[data-action="close-bulk-tags"]').forEach((b) => b.addEventListener('click', () => this.close()));
    byId(MODAL).addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.visible || e.defaultPrevented) return;
      e.preventDefault();
      this.close();
    });
  }

  /** Lista só as etiquetas que os selecionados já têm (mais as adicionadas pelo campo). */
  open(selected: ProductDTO[], catalogTags: readonly ProductTagDTO[]): void {
    this.products = selected;
    this.catalogTags = [...catalogTags];
    this.warning = '';
    const counts = new Map<string, Row>();
    for (const p of selected) {
      for (const name of p.tags) {
        const key = tagKey(name);
        const row = counts.get(key) ?? { name: catalogTags.find((t) => t.key === key)?.name ?? name, key, count: 0, initial: 'none', state: 'none' };
        row.count += 1;
        counts.set(key, row);
      }
    }
    this.rows = [...counts.values()]
      .map((r) => {
        const initial: TagState = r.count === selected.length ? 'all' : 'some';
        return { ...r, initial, state: initial };
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR'));
    byId<HTMLInputElement>('bulk-tags-input').value = '';
    this.render();
    showModal(MODAL);
    this.visible = true;
    byId('bulk-tags-input').focus();
  }

  close(): void {
    if (!this.visible) return;
    hideModal(MODAL);
    this.visible = false;
  }

  private add(names: string[]): void {
    const known = new Map(this.catalogTags.map((t) => [t.key, t.name]));
    const tooLong: string[] = [];
    for (const raw of names) {
      const name = resolveTagSpelling(raw, known);
      const key = tagKey(name);
      if (!key) continue;
      if (name.length > PRODUCT_TAG_MAX_LENGTH) {
        tooLong.push(name);
        continue;
      }
      const existing = this.rows.find((r) => r.key === key);
      if (existing) existing.state = 'all';
      else this.rows.push({ name, key, count: 0, initial: 'none', state: 'all' });
    }
    this.warning = leftOutMessage([], tooLong);
    this.render();
  }

  private changes(): { add: string[]; remove: string[] } {
    return {
      add: this.rows.filter((r) => r.state === 'all' && r.initial !== 'all').map((r) => r.name),
      remove: this.rows.filter((r) => r.state === 'none' && r.initial !== 'none').map((r) => r.key)
    };
  }

  private render(): void {
    const n = this.products.length;
    byId('bulk-tags-title').textContent = n === 1 ? 'Etiquetas do produto selecionado' : `Etiquetas dos ${n} selecionados`;
    const list = byId('bulk-tags-list');
    list.innerHTML =
      this.rows.length === 0
        ? `<li class="text-xs text-slate-400 py-2">${n === 1 ? 'Este produto ainda não tem etiquetas' : 'Os selecionados ainda não têm etiquetas'}. Adicione pelo campo acima.</li>`
        : this.rows
            .map((r) => {
              const checked = r.state === 'all' ? 'true' : r.state === 'some' ? 'mixed' : 'false';
              const box =
                r.state === 'all'
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : r.state === 'some'
                    ? 'bg-indigo-100 border-indigo-300 text-indigo-700'
                    : 'bg-white border-slate-300 text-transparent';
              return `<li><button type="button" role="checkbox" aria-checked="${checked}" data-bulk-tag="${escapeHtml(r.key)}" class="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left hover:bg-slate-50">
                <span aria-hidden="true" class="w-4 h-4 shrink-0 rounded border-2 flex items-center justify-center text-[10px] font-bold ${box}">${r.state === 'some' ? '–' : '✓'}</span>
                <span class="text-sm font-medium text-slate-800">${escapeHtml(r.name)}</span>
                <span data-bulk-tag-state class="text-[11px] text-slate-500">${escapeHtml(this.stateText(r))}</span>
              </button></li>`;
            })
            .join('');

    const { add, remove } = this.changes();
    const skipped = this.products.filter((p) => applyTagChanges(p.tags, { add, remove }).length > MAX_TAGS_PER_PRODUCT).length;
    const limitWarning =
      skipped === 0
        ? ''
        : `${products(skipped)} ${skipped === 1 ? 'ficaria' : 'ficariam'} com mais de ${MAX_TAGS_PER_PRODUCT} etiquetas e não ${skipped === 1 ? 'será alterado' : 'serão alterados'}.`;
    const warning = byId('bulk-tags-warning');
    warning.textContent = [this.warning, limitWarning].filter(Boolean).join(' ');
    warning.classList.toggle('hidden', !warning.textContent);

    this.renderApply();
  }

  private renderApply(): void {
    const n = this.products.length;
    const { add, remove } = this.changes();
    const pending = byId<HTMLInputElement>('bulk-tags-input').value.trim() !== '';
    const apply = byId<HTMLButtonElement>('bulk-tags-apply');
    apply.textContent = n === 1 ? 'Aplicar ao selecionado' : `Aplicar aos ${n}`;
    apply.disabled = add.length === 0 && remove.length === 0 && !pending;
  }

  private stateText(r: Row): string {
    const n = this.products.length;
    const all = n === 1 ? 'o selecionado' : `todos os ${n}`;
    if (r.state === 'all') return r.initial === 'all' ? `· ${n === 1 ? 'já tem' : all}` : r.initial === 'none' ? `· nova: entra ${n === 1 ? 'no selecionado' : `nos ${n}`}` : `· entra em ${all}`;
    if (r.state === 'some') return `· ${r.count} de ${n} (fica como está)`;
    if (r.initial === 'none') return '· não entra';
    return n === 1 ? '· sai do selecionado' : `· sai de ${r.count === n ? all : `${r.count}`}`;
  }

  private async apply(): Promise<void> {
    // Texto digitado e não confirmado também entra (nada se perde).
    const pending = byId<HTMLInputElement>('bulk-tags-input').value.trim() !== '';
    const before = this.rows.length;
    this.warning = '';
    this.autocomplete.flush();
    const { add, remove } = this.changes();
    // O texto digitado era só uma etiqueta longa demais (ou nada aproveitável): o aviso fica na tela.
    if ((pending && this.warning && this.rows.length === before) || (add.length === 0 && remove.length === 0)) {
      this.render();
      return;
    }
    const leftOut = this.warning;
    const result = await attempt(() => api.catalog.bulkTag({ productIds: this.products.map((p) => p.id), add, remove }));
    if (!result) return;
    const updated = result.updated === 1 ? '1 produto atualizado' : `${result.updated} produtos atualizados`;
    const skipped = result.skipped === 0 ? '' : ` · ${result.skipped} ${result.skipped === 1 ? 'ficou' : 'ficaram'} de fora`;
    showToast(`${updated}${skipped}`, result.skipped > 0 ? 'amber' : 'emerald');
    if (leftOut) showToast(leftOut, 'amber');
    this.close();
    await notifyDataChanged();
  }
}
