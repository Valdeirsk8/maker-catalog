import { assertDomain } from '@shared/domain/DomainError';
import { Money } from '@shared/domain/Money';
import { normalizeCategoryName } from '@shared/domain/CategoryName';
import { normalizeSearchText } from '@shared/domain/SearchText';
import type { ProductCategory } from './ProductCategory';
import { MAX_TAGS_PER_PRODUCT, normalizeTagName, PRODUCT_TAG_MAX_LENGTH, tagKey, uniqueTags } from './ProductTag';

export interface ProductProps {
  id: string;
  name: string;
  category: ProductCategory;
  price: Money;
  /** Foto otimizada (data URL) ou link http(s). Vazio quando não há foto. */
  image: string;
  /** Descrição curta que vai na mensagem do WhatsApp. */
  description: string;
  /** Tempo/filamento estimado — controle interno, nunca aparece para a cliente. */
  internalNotes: string;
  /** Etiquetas (para quem ou quando): organização interna, nunca vão para a cliente. */
  tags: readonly string[];
}

/** Dados para criar ou editar: sem etiquetas, o produto fica sem nenhuma. */
export type ProductInput = Omit<ProductProps, 'tags'> & { tags?: readonly string[] };

/** Filtro do catálogo. As etiquetas vão pela chave (sem acento e sem maiúscula). */
export interface ProductFilter {
  search?: string;
  category?: ProductCategory | 'Todas';
  /** Basta ter uma destas etiquetas (OU). */
  tags?: readonly string[];
  /** Só os produtos sem nenhuma etiqueta. */
  untaggedOnly?: boolean;
  /** Só os produtos até este preço, em centavos (inclusive). */
  maxPriceCents?: number | null;
}

const ALLOWED_IMAGE = /^(data:image\/[a-z0-9.+-]+;base64,|https?:\/\/)/i;

/** Entidade raiz do agregado Produto/Kit do catálogo. */
export class Product {
  private constructor(private props: ProductProps) {}

  static create(props: ProductInput): Product {
    const normalized = Product.normalize(props);
    Product.validate(normalized);
    return new Product(normalized);
  }

  /** Reidrata a partir da persistência, sem revalidar. */
  static restore(props: ProductInput): Product {
    return new Product({ ...props, tags: [...(props.tags ?? [])] });
  }

  get id(): string {
    return this.props.id;
  }
  get name(): string {
    return this.props.name;
  }
  get category(): ProductCategory {
    return this.props.category;
  }
  get price(): Money {
    return this.props.price;
  }
  get image(): string {
    return this.props.image;
  }
  get description(): string {
    return this.props.description;
  }
  get internalNotes(): string {
    return this.props.internalNotes;
  }
  get tags(): readonly string[] {
    return this.props.tags;
  }

  /** Tem a etiqueta (pela chave, sem acento e sem maiúscula)? */
  hasTag(key: string): boolean {
    return this.props.tags.some((t) => tagKey(t) === key);
  }

  update(changes: Omit<ProductInput, 'id'>): void {
    const next = Product.normalize({ ...changes, id: this.props.id });
    Product.validate(next);
    this.props = next;
  }

  /** Troca só as etiquetas (etiquetar em lote, renomear, tirar de todos). */
  retag(tags: readonly string[]): void {
    this.update({ ...this.props, tags });
  }

  /**
   * Regra de busca do catálogo: categoria exata, texto no nome, na descrição ou
   * nas etiquetas, pelo menos uma das etiquetas pedidas (ou nenhuma, em "Sem etiqueta").
   * Os filtros diferentes somam entre si (E).
   */
  matches(filter: ProductFilter = {}): boolean {
    const category = filter.category ?? 'Todas';
    if (category !== 'Todas' && this.props.category !== category) return false;
    if (filter.untaggedOnly && this.props.tags.length > 0) return false;
    if (typeof filter.maxPriceCents === 'number' && this.props.price.cents > filter.maxPriceCents) return false;
    if (filter.tags?.length && !filter.tags.some((key) => this.hasTag(key))) return false;
    const term = normalizeSearchText(filter.search ?? '');
    return [this.props.name, this.props.description, ...this.props.tags].some((text) => normalizeSearchText(text).includes(term));
  }

  toProps(): ProductProps {
    return { ...this.props, tags: [...this.props.tags] };
  }

  private static normalize(props: ProductInput): ProductProps {
    return {
      ...props,
      name: String(props.name ?? '').trim(),
      category: normalizeCategoryName(props.category),
      image: String(props.image ?? '').trim(),
      description: String(props.description ?? '').trim(),
      internalNotes: String(props.internalNotes ?? '').trim(),
      tags: uniqueTags((props.tags ?? []).map(normalizeTagName))
    };
  }

  private static validate(props: ProductProps): void {
    assertDomain(props.id, 'Produto sem identificador.');
    assertDomain(props.name.length > 0, 'Informe o nome do produto ou kit.');
    assertDomain(props.category.length > 0, 'Escolha uma categoria.');
    assertDomain(!props.price.isNegative(), 'O preço não pode ser negativo.');
    assertDomain(props.image === '' || ALLOWED_IMAGE.test(props.image), 'A foto deve ser um arquivo de imagem ou um link http(s).');
    assertDomain(props.tags.length <= MAX_TAGS_PER_PRODUCT, `Um produto pode ter até ${MAX_TAGS_PER_PRODUCT} etiquetas.`);
    const long = props.tags.find((t) => t.length > PRODUCT_TAG_MAX_LENGTH);
    assertDomain(!long, `A etiqueta "${long}" passa de ${PRODUCT_TAG_MAX_LENGTH} caracteres.`);
  }
}
