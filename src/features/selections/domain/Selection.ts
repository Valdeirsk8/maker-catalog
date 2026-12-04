import { assertDomain } from '@shared/domain/DomainError';
import type { LocalDate } from '@shared/domain/LocalDate';
import type { Money } from '@shared/domain/Money';
import { firstNameOf } from './SelectionText';

export const SELECTION_TITLE_MAX_LENGTH = 40;
export const SELECTION_RECIPIENT_MAX_LENGTH = 80;
export const MAX_SELECTION_ITEMS = 30;
/** Com 9 itens ou mais, o PDF põe 2 produtos por página. */
export const COMPACT_LAYOUT_FROM = 9;

/** Um item da seleção: o número na lista e a cópia do nome e do preço enviados. */
export interface SelectionItemProps {
  id: string;
  /** 1..N, a ordem em que os itens foram marcados. */
  position: number;
  /** Produto do catálogo (sem FK: pode ter sido excluído depois do envio). */
  productId: string | null;
  productName: string;
  price: Money;
}

export interface SelectionProps {
  id: string;
  /** Sequencial e nunca reciclado; aparece como "L12". */
  code: number;
  title: string;
  /** Cliente do cadastro (informativo, sem FK). */
  customerId: string | null;
  /** Nome completo ou digitado, só para a gaveta; o PDF e o arquivo usam o primeiro nome. */
  recipientName: string;
  validUntil: LocalDate;
  orderBy: LocalDate | null;
  pinned: boolean;
  createdAt: LocalDate;
  items: SelectionItemProps[];
}

export type SelectionLayout = 'one-per-page' | 'two-per-page';

/** Os dados que mudam ao "Ajustar seleção" (regera a mesma L12). */
export type SelectionRevision = Pick<SelectionProps, 'title' | 'customerId' | 'recipientName' | 'validUntil' | 'orderBy'> & {
  items: Omit<SelectionItemProps, 'position'>[];
};

/** Seleção de produtos enviada em PDF a uma cliente (a "lista L12"). */
export class Selection {
  private constructor(private readonly props: SelectionProps) {}

  /** Nova seleção: os itens chegam na ordem do PDF e são numerados de 1 a N. */
  static create(props: Omit<SelectionProps, 'items'> & { items: Omit<SelectionItemProps, 'position'>[] }): Selection {
    const normalized: SelectionProps = {
      ...props,
      title: String(props.title ?? '').trim(),
      recipientName: String(props.recipientName ?? '').trim(),
      customerId: props.customerId || null,
      items: props.items.map((item, i) => ({ ...item, productName: String(item.productName ?? '').trim(), position: i + 1 }))
    };
    Selection.validate(normalized);
    return new Selection(normalized);
  }

  /** Lida do banco: as posições gravadas valem (em ordem). */
  static restore(props: SelectionProps): Selection {
    return new Selection({ ...props, items: [...props.items].sort((a, b) => a.position - b.position) });
  }

  private static validate(p: SelectionProps): void {
    assertDomain(Number.isInteger(p.code) && p.code > 0, 'Código da seleção inválido.');
    assertDomain(p.title.length > 0, 'Dê um título para a seleção.');
    assertDomain(p.title.length <= SELECTION_TITLE_MAX_LENGTH, `O título pode ter até ${SELECTION_TITLE_MAX_LENGTH} caracteres.`);
    assertDomain(p.recipientName.length <= SELECTION_RECIPIENT_MAX_LENGTH, `O nome pode ter até ${SELECTION_RECIPIENT_MAX_LENGTH} caracteres.`);
    assertDomain(p.items.length > 0, 'Escolha pelo menos um produto para a seleção.');
    assertDomain(p.items.length <= MAX_SELECTION_ITEMS, `Uma seleção pode ter até ${MAX_SELECTION_ITEMS} produtos.`);
    for (const item of p.items) {
      assertDomain(item.productName.length > 0, 'Item da seleção sem nome.');
      assertDomain(!item.price.isNegative(), 'Item da seleção com preço negativo.');
    }
  }

  get id(): string {
    return this.props.id;
  }
  get code(): number {
    return this.props.code;
  }
  /** "L12". */
  get label(): string {
    return `L${this.props.code}`;
  }
  get title(): string {
    return this.props.title;
  }
  get customerId(): string | null {
    return this.props.customerId;
  }
  get recipientName(): string {
    return this.props.recipientName;
  }
  /** O único pedaço do nome que vai para o PDF e para o nome do arquivo. */
  get firstName(): string {
    return firstNameOf(this.props.recipientName);
  }
  get validUntil(): LocalDate {
    return this.props.validUntil;
  }
  get orderBy(): LocalDate | null {
    return this.props.orderBy;
  }
  get pinned(): boolean {
    return this.props.pinned;
  }
  get createdAt(): LocalDate {
    return this.props.createdAt;
  }
  get items(): readonly SelectionItemProps[] {
    return this.props.items;
  }

  /** Layout automático: até 8 itens, 1 produto por página; com 9 ou mais, 2 por página. */
  get layout(): SelectionLayout {
    return this.props.items.length >= COMPACT_LAYOUT_FROM ? 'two-per-page' : 'one-per-page';
  }

  /** Capa + páginas dos produtos + página final. */
  get pageCount(): number {
    const n = this.props.items.length;
    return 2 + (this.layout === 'two-per-page' ? Math.ceil(n / 2) : n);
  }

  /** Vencida depois do dia da validade (o próprio dia ainda vale). */
  isExpired(today: LocalDate): boolean {
    return this.props.validUntil.isBefore(today);
  }

  /**
   * Preço de um item num orçamento: até a validade (inclusive), o da lista; depois,
   * o atual do catálogo. Produto excluído (`current` nulo) usa sempre o da lista.
   */
  priceFor(item: SelectionItemProps, today: LocalDate, current: Money | null): Money {
    if (!current || !this.isExpired(today)) return item.price;
    return current;
  }

  /** Os produtos que ainda existem, na ordem da lista (para Reusar). */
  survivingProductIds(existing: ReadonlySet<string>): string[] {
    return this.props.items.flatMap((i) => (i.productId && existing.has(i.productId) ? [i.productId] : []));
  }

  /** Itens cujo produto saiu do catálogo. */
  missingCount(existing: ReadonlySet<string>): number {
    return this.props.items.filter((i) => !i.productId || !existing.has(i.productId)).length;
  }

  withPinned(pinned: boolean): Selection {
    return new Selection({ ...this.props, pinned });
  }

  /** "Ajustar seleção": a mesma seleção (id, código, criação, fixada) com os dados novos. */
  revise(revision: SelectionRevision): Selection {
    return Selection.create({ ...this.props, ...revision });
  }

  toProps(): SelectionProps {
    return { ...this.props, items: this.props.items.map((i) => ({ ...i })) };
  }
}
