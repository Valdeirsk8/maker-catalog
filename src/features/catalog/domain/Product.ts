import { assertDomain } from '@shared/domain/DomainError';
import { Money } from '@shared/domain/Money';
import { normalizeCategoryName } from '@shared/domain/CategoryName';
import { normalizeSearchText } from '@shared/domain/SearchText';
import type { ProductCategory } from './ProductCategory';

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
}

const ALLOWED_IMAGE = /^(data:image\/[a-z0-9.+-]+;base64,|https?:\/\/)/i;

/** Entidade raiz do agregado Produto/Kit do catálogo. */
export class Product {
  private constructor(private props: ProductProps) {}

  static create(props: ProductProps): Product {
    const normalized = Product.normalize(props);
    Product.validate(normalized);
    return new Product(normalized);
  }

  /** Reidrata a partir da persistência, sem revalidar. */
  static restore(props: ProductProps): Product {
    return new Product({ ...props });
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

  update(changes: Omit<ProductProps, 'id'>): void {
    const next = Product.normalize({ ...changes, id: this.props.id });
    Product.validate(next);
    this.props = next;
  }

  /** Regra de busca do catálogo: categoria exata + texto no nome ou na descrição. */
  matches(search: string, category: ProductCategory | 'Todas'): boolean {
    const matchCategory = category === 'Todas' || this.props.category === category;
    const term = normalizeSearchText(search);
    const matchSearch =
      normalizeSearchText(this.props.name).includes(term) || normalizeSearchText(this.props.description).includes(term);
    return matchCategory && matchSearch;
  }

  toProps(): ProductProps {
    return { ...this.props };
  }

  private static normalize(props: ProductProps): ProductProps {
    return {
      ...props,
      name: String(props.name ?? '').trim(),
      category: normalizeCategoryName(props.category),
      image: String(props.image ?? '').trim(),
      description: String(props.description ?? '').trim(),
      internalNotes: String(props.internalNotes ?? '').trim()
    };
  }

  private static validate(props: ProductProps): void {
    assertDomain(props.id, 'Produto sem identificador.');
    assertDomain(props.name.length > 0, 'Informe o nome do produto ou kit.');
    assertDomain(props.category.length > 0, 'Escolha uma categoria.');
    assertDomain(!props.price.isNegative(), 'O preço não pode ser negativo.');
    assertDomain(props.image === '' || ALLOWED_IMAGE.test(props.image), 'A foto deve ser um arquivo de imagem ou um link http(s).');
  }
}
