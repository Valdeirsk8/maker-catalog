import { normalizeCategoryName, sameCategoryName } from '@shared/domain/CategoryName';
import { assertDomain } from '@shared/domain/DomainError';
import type { Product } from './Product';
import { DEFAULT_PRODUCT_CATEGORIES } from './ProductCategory';

/** Curto, porque aparece no selo do card e nos botões de filtro. */
export const PRODUCT_CATEGORY_NAME_MAX_LENGTH = 30;

export interface CatalogCategoryProps {
  id: string;
  name: string;
  /** Categoria padrão da instalação: não pode ser alterada nem excluída. */
  isDefault: boolean;
}

/** Categoria de produtos do catálogo (Chaveiros, Kits...). */
export class CatalogCategory {
  private constructor(private readonly props: CatalogCategoryProps) {}

  /** Nova categoria cadastrada pela usuária. */
  static create(props: { id: string; name: string }): CatalogCategory {
    const name = normalizeCategoryName(props.name);
    assertDomain(props.id, 'Categoria sem identificador.');
    assertName(name);
    return new CatalogCategory({ id: props.id, name, isDefault: false });
  }

  static restore(props: CatalogCategoryProps): CatalogCategory {
    return new CatalogCategory({ ...props });
  }

  static defaults(): CatalogCategory[] {
    return DEFAULT_PRODUCT_CATEGORIES.map((c) => CatalogCategory.restore({ ...c, isDefault: true }));
  }

  get id(): string {
    return this.props.id;
  }
  get name(): string {
    return this.props.name;
  }
  get isDefault(): boolean {
    return this.props.isDefault;
  }

  rename(newName: string): CatalogCategory {
    this.assertEditable();
    const name = normalizeCategoryName(newName);
    assertName(name);
    return new CatalogCategory({ ...this.props, name });
  }

  assertEditable(): void {
    assertDomain(!this.props.isDefault, 'As categorias padrão não podem ser alteradas nem excluídas.');
  }

  /** Mesmo nome, sem diferenciar maiúsculas de minúsculas. */
  conflictsWith(name: string): boolean {
    return sameCategoryName(this.props.name, name);
  }

  /** O produto está nesta categoria? */
  classifies(product: Product): boolean {
    return product.category === this.props.name;
  }

  toProps(): CatalogCategoryProps {
    return { ...this.props };
  }
}

function assertName(name: string): void {
  assertDomain(name.length > 0, 'Informe o nome da categoria.');
  assertDomain(
    name.length <= PRODUCT_CATEGORY_NAME_MAX_LENGTH,
    `O nome da categoria deve ter até ${PRODUCT_CATEGORY_NAME_MAX_LENGTH} caracteres.`
  );
}

/** Garante que o nome ainda não existe entre as categorias de produtos. */
export function assertUniqueCatalogCategory(registered: readonly CatalogCategory[], candidate: CatalogCategory): void {
  const clash = registered.find((c) => c.id !== candidate.id && c.conflictsWith(candidate.name));
  assertDomain(!clash, `Já existe a categoria "${clash?.name}".`);
}

/** A categoria só sai do cadastro quando nenhum produto a usa. */
export function assertCategoryNotInUse(category: CatalogCategory, products: readonly Product[]): void {
  const count = products.filter((p) => category.classifies(p)).length;
  assertDomain(
    count === 0,
    `A categoria "${category.name}" tem ${count === 1 ? '1 produto' : `${count} produtos`}. Mude a categoria deles antes de excluir.`
  );
}

/**
 * Categorias usadas pelos produtos que ainda não estão cadastradas
 * (por exemplo, vindas de um backup). Uma por nome.
 */
export function catalogCategoriesMissingFor(
  products: readonly Product[],
  registered: readonly CatalogCategory[],
  newId: () => string
): CatalogCategory[] {
  const known = [...registered];
  const missing: CatalogCategory[] = [];
  for (const p of products) {
    if (known.some((c) => c.classifies(p) || c.conflictsWith(p.category))) continue;
    const category = CatalogCategory.restore({ id: newId(), name: p.category, isDefault: false });
    known.push(category);
    missing.push(category);
  }
  return missing;
}
