import { byId, delegate, escapeHtml } from '@shared/ui/dom';
import type { ProductTagDTO } from '../application/CatalogService';
import {
  fitTags,
  MAX_TAGS_PER_PRODUCT,
  PRODUCT_TAG_MAX_LENGTH,
  resolveTagSpelling,
  SUGGESTED_PRODUCT_TAGS,
  tagKey
} from '../domain/ProductTag';
import { TagAutocomplete } from './TagAutocomplete';

const SUGGESTION_PILLS = 5;
const quoted = (names: string[]) => names.map((n) => `“${n}”`).join(', ');

/** Aviso das etiquetas que ficaram de fora (acima de 8 ou longas demais). Vazio quando todas entraram. */
export function leftOutMessage(overLimit: string[], tooLong: string[]): string {
  const parts: string[] = [];
  if (overLimit.length > 0) {
    parts.push(`Até ${MAX_TAGS_PER_PRODUCT} etiquetas por produto: ${quoted(overLimit)} ${overLimit.length === 1 ? 'ficou' : 'ficaram'} de fora.`);
  }
  if (tooLong.length > 0) {
    parts.push(`${quoted(tooLong)} ${tooLong.length === 1 ? 'passa' : 'passam'} de ${PRODUCT_TAG_MAX_LENGTH} caracteres e ${tooLong.length === 1 ? 'ficou' : 'ficaram'} de fora.`);
  }
  return parts.join(' ');
}

/**
 * Campo de chips "Etiquetas" do cadastro do produto: × tira um chip, Backspace
 * com o campo vazio tira o último, e as sugestões em um clique ficam embaixo.
 */
export class TagField {
  private tags: string[] = [];
  private catalogTags: ProductTagDTO[] = [];
  /** Grafia de cada etiqueta usada em OUTROS produtos (o produto editado não conta). */
  private known = new Map<string, string>();
  private warning = '';
  private autocomplete!: TagAutocomplete;

  init(): void {
    const input = byId<HTMLInputElement>('prod-tags-input');
    this.autocomplete = new TagAutocomplete({
      input,
      list: byId('prod-tags-options'),
      catalogTags: () => this.catalogTags,
      exclude: () => new Set(this.tags.map(tagKey)),
      onApply: (names) => this.add(names),
      onBackspaceEmpty: () => this.removeAt(this.tags.length - 1)
    });
    const box = byId('prod-tags-box');
    box.addEventListener('click', (e) => {
      if (e.target === box) input.focus();
    });
    delegate(box, 'click', '[data-tag-remove]', (btn) => {
      this.removeAt(Number(btn.dataset.tagRemove));
      input.focus();
    });
    delegate(byId('prod-tags-suggestions'), 'click', '[data-tag-suggestion]', (btn) => this.add([btn.dataset.tagSuggestion!]));
  }

  /** Prepara o campo para um produto (as etiquetas dele e as do catálogo). */
  load(tags: readonly string[], catalogTags: readonly ProductTagDTO[]): void {
    this.tags = [...tags];
    // O produto editado não conta: uma etiqueta que só ele usa não aparece como "existente",
    // e corrigir a grafia dela ("natalino" → "Natalino") vale.
    const own = new Set(tags.map(tagKey));
    this.catalogTags = catalogTags
      .map((t) => (own.has(t.key) ? { ...t, productCount: t.productCount - 1 } : t))
      .filter((t) => t.productCount > 0);
    this.known = new Map(this.catalogTags.map((t) => [t.key, t.name]));
    this.warning = '';
    byId<HTMLInputElement>('prod-tags-input').value = '';
    this.render();
  }

  /** As etiquetas do produto, já com o texto digitado e não confirmado. */
  value(): { tags: string[]; warning: string } {
    this.warning = '';
    this.autocomplete.flush();
    return { tags: [...this.tags], warning: this.warning };
  }

  private add(names: string[]): void {
    const fitted = fitTags(this.tags, names.map((n) => resolveTagSpelling(n, this.known)));
    this.tags = fitted.tags;
    this.warning = leftOutMessage(fitted.overLimit, fitted.tooLong);
    this.render();
  }

  private removeAt(index: number): void {
    if (index < 0 || index >= this.tags.length) return;
    this.tags.splice(index, 1);
    this.warning = '';
    this.render();
  }

  private render(): void {
    const box = byId('prod-tags-box');
    box.querySelectorAll('[data-tag-chip]').forEach((chip) => chip.remove());
    const chips = this.tags
      .map(
        (t, i) => `<span data-tag-chip class="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700">
          ${escapeHtml(t)}<button type="button" data-tag-remove="${i}" aria-label="Tirar a etiqueta ${escapeHtml(t)}" class="w-4 h-4 rounded text-slate-400 hover:bg-slate-200 hover:text-slate-700 leading-none">×</button></span>`
      )
      .join('');
    byId('prod-tags-input').insertAdjacentHTML('beforebegin', chips);

    const used = new Set(this.tags.map(tagKey));
    const inCatalog = this.catalogTags.map((t) => t.name);
    const pills = [...inCatalog, ...SUGGESTED_PRODUCT_TAGS.filter((s) => !this.catalogTags.some((t) => t.key === tagKey(s)))]
      .filter((name) => !used.has(tagKey(name)))
      .slice(0, SUGGESTION_PILLS);
    const full = this.tags.length >= MAX_TAGS_PER_PRODUCT;
    byId('prod-tags-suggestions').innerHTML = full
      ? `<span class="text-[11px] text-slate-400">Este produto já tem ${MAX_TAGS_PER_PRODUCT} etiquetas.</span>`
      : pills.length === 0
        ? ''
        : `<span class="text-[11px] text-slate-400">Sugestões:</span>` +
          pills
            .map(
              (name) =>
                `<button type="button" data-tag-suggestion="${escapeHtml(name)}" class="px-2 py-0.5 rounded-full border border-slate-200 bg-white text-[11px] font-medium text-slate-600 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 transition">+ ${escapeHtml(name)}</button>`
            )
            .join('');

    const warning = byId('prod-tags-warning');
    warning.textContent = this.warning;
    warning.classList.toggle('hidden', !this.warning);
  }
}
