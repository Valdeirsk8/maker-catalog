import { escapeHtml } from './dom';

export interface ComboboxOptions<T> {
  input: HTMLInputElement;
  list: HTMLElement;
  /** Busca as opções para o texto digitado (pode consultar o processo principal). */
  search(term: string): Promise<T[]>;
  /** HTML de uma opção (o texto vindo da usuária deve ser escapado). */
  render(item: T): string;
  onPick(item: T): void;
  /** Última opção, "+ Cadastrar “X”...": aparece quando há texto digitado (e `show` permite, se informado). */
  create?: { label(term: string): string; onCreate(term: string): void; show?(term: string, items: readonly T[]): boolean };
}

type Entry<T> = { kind: 'item'; item: T } | { kind: 'create'; term: string };

/**
 * Campo de texto com lista de sugestões (padrão ARIA "combobox"): setas
 * navegam, Enter escolhe, Esc fecha só a lista. A busca mais recente vence,
 * e uma lista de um termo antigo nunca é escolhida (Enter espera a busca nova).
 */
export class Combobox<T> {
  private entries: Entry<T>[] = [];
  private active = -1;
  private request = 0;
  /** Termo que gerou a lista mostrada. */
  private shownTerm: string | null = null;

  constructor(private readonly o: ComboboxOptions<T>) {
    o.input.addEventListener('input', () => void this.refresh());
    o.input.addEventListener('focus', () => void this.refresh());
    // Fechou com Esc e clicou de novo no campo (que já tinha o foco): reabre.
    o.input.addEventListener('click', () => {
      if (!this.isOpen) void this.refresh();
    });
    o.input.addEventListener('blur', () => this.close());
    o.input.addEventListener('keydown', (e) => this.onKey(e));
    // mousedown (e não click) para escolher antes de o campo perder o foco.
    o.list.addEventListener('mousedown', (e) => {
      e.preventDefault(); // inclusive na barra de rolagem da lista: o campo continua com o foco
      const li = (e.target as HTMLElement).closest<HTMLElement>('[data-index]');
      if (li) this.choose(Number(li.dataset.index));
    });
  }

  get isOpen(): boolean {
    return !this.o.list.classList.contains('hidden');
  }

  async refresh(): Promise<void> {
    const term = this.o.input.value.trim();
    const request = ++this.request;
    const items = await this.o.search(term);
    if (request !== this.request || document.activeElement !== this.o.input) return;
    this.shownTerm = term;
    this.entries = items.map((item) => ({ kind: 'item', item }) as Entry<T>);
    if (this.o.create && term && (this.o.create.show?.(term, items) ?? true)) this.entries.push({ kind: 'create', term });
    this.active = this.entries.length > 0 ? 0 : -1;
    this.draw();
  }

  close(): void {
    this.request++;
    this.shownTerm = null;
    this.o.list.classList.add('hidden');
    this.o.input.setAttribute('aria-expanded', 'false');
    this.o.input.removeAttribute('aria-activedescendant');
  }

  private draw(): void {
    const id = this.o.list.id;
    this.o.list.innerHTML = this.entries
      .map((entry, i) => {
        const selected = i === this.active;
        const base = `id="${id}-${i}" role="option" data-index="${i}" aria-selected="${selected}"`;
        const bg = selected ? 'bg-indigo-50' : 'hover:bg-slate-50';
        if (entry.kind === 'create') {
          return `<li ${base} class="px-3 py-2 cursor-pointer border-t border-slate-100 text-indigo-700 font-semibold ${bg}">${escapeHtml(this.o.create!.label(entry.term))}</li>`;
        }
        return `<li ${base} class="px-3 py-2 cursor-pointer ${bg}">${this.o.render(entry.item)}</li>`;
      })
      .join('');
    const open = this.entries.length > 0;
    this.o.list.classList.toggle('hidden', !open);
    this.o.input.setAttribute('aria-expanded', String(open));
    if (open && this.active >= 0) {
      this.o.input.setAttribute('aria-activedescendant', `${id}-${this.active}`);
      document.getElementById(`${id}-${this.active}`)?.scrollIntoView({ block: 'nearest' });
    } else {
      this.o.input.removeAttribute('aria-activedescendant');
    }
  }

  /** A lista na tela ainda é de outro texto (a busca do texto atual não respondeu). */
  private get stale(): boolean {
    return this.shownTerm !== this.o.input.value.trim();
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'Enter' && this.stale && this.request > 0 && document.activeElement === this.o.input && this.o.input.value.trim()) {
      e.preventDefault(); // nem escolhe da lista antiga nem envia o formulário: espera a busca
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.isOpen) return void this.refresh();
      const n = this.entries.length;
      if (n === 0) return;
      this.active = (this.active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      this.draw();
    } else if (e.key === 'Enter' && this.isOpen && this.active >= 0) {
      e.preventDefault(); // não envia o formulário
      this.choose(this.active);
    } else if (e.key === 'Escape' && this.isOpen) {
      e.preventDefault(); // fecha só a lista, não a janela por baixo
      e.stopPropagation();
      this.close();
    }
  }

  private choose(index: number): void {
    const entry = this.entries[index];
    if (!entry) return;
    this.close();
    if (entry.kind === 'create') this.o.create!.onCreate(entry.term);
    else this.o.onPick(entry.item);
  }
}
