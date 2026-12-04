import { Combobox } from '@shared/ui/combobox';
import { escapeHtml } from '@shared/ui/dom';
import type { ProductTagDTO } from '../application/CatalogService';
import { parseTagList, SUGGESTED_PRODUCT_TAGS, tagKey } from '../domain/ProductTag';

interface TagOption {
  name: string;
  /** Produtos que usam a etiqueta; `null` = sugestão pronta ainda sem uso. */
  count: number | null;
}

export interface TagAutocompleteOptions {
  input: HTMLInputElement;
  list: HTMLElement;
  /** Etiquetas em uso no catálogo (com a contagem). */
  catalogTags(): readonly ProductTagDTO[];
  /** Chaves que não devem aparecer na lista (as que já estão aplicadas). */
  exclude(): ReadonlySet<string>;
  /** Etiquetas escolhidas ou digitadas (texto colado pode trazer várias). */
  onApply(names: string[]): void;
  /** Backspace com o campo vazio (o campo de chips tira a última). */
  onBackspaceEmpty?(): void;
}

const MAX_OPTIONS = 8;
const plural = (n: number) => (n === 1 ? '1 produto' : `${n} produtos`);

/**
 * Campo "Adicionar ou criar etiqueta" com autocompletar, usado no cadastro do
 * produto e no "Etiquetar" em lote:
 *  - ignora acentos e maiúsculas; mostra primeiro as etiquetas em uso, depois as sugestões;
 *  - termina com "+ Criar etiqueta “…”" quando não existe nenhuma igual;
 *  - Enter aplica a opção destacada (sem lista, o texto digitado) e nunca envia o formulário;
 *  - vírgula e ponto e vírgula aplicam o texto digitado; colar uma lista cria várias.
 */
export class TagAutocomplete {
  private readonly combobox: Combobox<TagOption>;

  constructor(private readonly o: TagAutocompleteOptions) {
    this.combobox = new Combobox<TagOption>({
      input: o.input,
      list: o.list,
      search: async (term) => this.search(term),
      render: (item) =>
        `<span class="flex items-center justify-between gap-3"><span class="font-medium text-slate-800">${escapeHtml(item.name)}</span>` +
        `<span class="text-[11px] text-slate-400">${item.count === null ? 'sugestão' : plural(item.count)}</span></span>`,
      onPick: (item) => this.apply([item.name]),
      create: {
        label: (term) => `+ Criar etiqueta “${parseTagList(term)[0] ?? term}”`,
        show: (term) => {
          const key = tagKey(term);
          const exists = this.o.catalogTags().some((t) => t.key === key) || SUGGESTED_PRODUCT_TAGS.some((t) => tagKey(t) === key);
          return key.length > 0 && !exists && !this.o.exclude().has(key);
        },
        onCreate: (term) => this.apply(parseTagList(term))
      }
    });
    // Registrado depois do Combobox: quando ele já tratou a tecla (lista aberta), não faz nada.
    o.input.addEventListener('keydown', (e) => this.onKey(e));
    o.input.addEventListener('paste', (e) => {
      const pasted = e.clipboardData?.getData('text') ?? '';
      if (!/[,;\r\n]/.test(pasted)) return;
      e.preventDefault();
      this.apply(parseTagList(`${o.input.value},${pasted}`));
    });
  }

  /** Aplica o texto digitado e ainda não confirmado (ao salvar, nada se perde). */
  flush(): void {
    if (this.o.input.value.trim()) this.apply(parseTagList(this.o.input.value));
  }

  private search(term: string): TagOption[] {
    const key = tagKey(term);
    if (!key) return [];
    const excluded = this.o.exclude();
    const used = this.o.catalogTags().filter((t) => !excluded.has(t.key) && t.key.includes(key));
    const usedKeys = new Set(this.o.catalogTags().map((t) => t.key));
    const suggested = SUGGESTED_PRODUCT_TAGS.filter((t) => !excluded.has(tagKey(t)) && !usedKeys.has(tagKey(t)) && tagKey(t).includes(key));
    const options: TagOption[] = [
      ...used.map((t) => ({ name: t.name, count: t.productCount })),
      ...suggested.map((name) => ({ name, count: null }))
    ];
    // A igual ao texto digitado vem primeiro (em uso ou sugestão), depois as que começam com ele, depois o resto;
    // em cada nível, as em uso antes das sugestões, na ordem de uso (o sort é estável).
    const rank = (o: TagOption) => {
      const k = tagKey(o.name);
      return (k === key ? 0 : k.startsWith(key) ? 2 : 4) + (o.count === null ? 1 : 0);
    };
    return options.sort((a, b) => rank(a) - rank(b)).slice(0, MAX_OPTIONS);
  }

  private onKey(e: KeyboardEvent): void {
    if (e.defaultPrevented) return;
    if (e.key === 'Enter') {
      e.preventDefault(); // nunca envia o formulário
      this.flush();
    } else if (e.key === ',' || e.key === ';') {
      e.preventDefault();
      this.flush();
    } else if (e.key === 'Backspace' && this.o.input.value === '') {
      this.o.onBackspaceEmpty?.();
    }
  }

  private apply(names: string[]): void {
    this.o.input.value = '';
    this.combobox.close();
    if (names.length > 0) this.o.onApply(names);
  }
}
