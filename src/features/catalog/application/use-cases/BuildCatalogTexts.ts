import { DomainError } from '@shared/domain/DomainError';
import type { AtelierProfileRepository } from '@features/atelier/domain/AtelierProfileRepository';
import type { CatalogCategoryRepository } from '../../domain/CatalogCategoryRepository';
import { CatalogMessages } from '../../domain/CatalogMessages';
import type { ProductRepository } from '../../domain/ProductRepository';

/** Gera o texto de um produto para envio individual no WhatsApp, com o nome do ateliê. */
export class BuildProductShareText {
  constructor(
    private readonly products: ProductRepository,
    private readonly atelier: AtelierProfileRepository
  ) {}

  execute(id: string): string {
    const product = this.products.findById(id);
    if (!product) throw new DomainError('Produto não encontrado.');
    return CatalogMessages.singleProduct(product, this.atelier.get().brandName);
  }
}

/** Gera a "tabela de preços" completa, agrupada por categoria, com o nome do ateliê. */
export class BuildFullCatalogText {
  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CatalogCategoryRepository,
    private readonly atelier: AtelierProfileRepository
  ) {}

  execute(): string {
    const all = this.products.findAll();
    if (all.length === 0) throw new DomainError('Seu catálogo ainda está vazio!');
    return CatalogMessages.fullCatalog(all, this.categories.findAll().map((c) => c.name), this.atelier.get().brandName);
  }
}
