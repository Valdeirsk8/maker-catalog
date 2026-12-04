import { DomainError } from '@shared/domain/DomainError';
import type { CatalogCategoryRepository } from '../../domain/CatalogCategoryRepository';
import { CatalogMessages } from '../../domain/CatalogMessages';
import type { ProductRepository } from '../../domain/ProductRepository';

/** Gera o texto de um produto para envio individual no WhatsApp. */
export class BuildProductShareText {
  constructor(private readonly products: ProductRepository) {}

  execute(id: string): string {
    const product = this.products.findById(id);
    if (!product) throw new DomainError('Produto não encontrado.');
    return CatalogMessages.singleProduct(product);
  }
}

/** Gera a "tabela de preços" completa, agrupada por categoria. */
export class BuildFullCatalogText {
  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CatalogCategoryRepository
  ) {}

  execute(): string {
    const all = this.products.findAll();
    if (all.length === 0) throw new DomainError('Seu catálogo ainda está vazio!');
    return CatalogMessages.fullCatalog(all, this.categories.findAll().map((c) => c.name));
  }
}
