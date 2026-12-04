import { assertDomain } from '@shared/domain/DomainError';
import type { ProductRepository } from '../../domain/ProductRepository';
import type { CatalogFilter, ProductDTO } from '../CatalogService';
import { toProductDTO } from '../productMapper';

export class ListProducts {
  constructor(private readonly products: ProductRepository) {}

  execute(filter: CatalogFilter = {}): ProductDTO[] {
    assertDomain(!(filter.untaggedOnly && filter.tags?.length), 'Escolha etiquetas ou "Sem etiqueta", não os dois.');
    return this.products
      .findAll()
      .filter((p) => p.matches(filter))
      .map(toProductDTO);
  }
}
