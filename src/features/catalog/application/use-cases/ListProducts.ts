import type { ProductRepository } from '../../domain/ProductRepository';
import type { CatalogFilter, ProductDTO } from '../CatalogService';
import { toProductDTO } from '../productMapper';

export class ListProducts {
  constructor(private readonly products: ProductRepository) {}

  execute(filter: CatalogFilter = {}): ProductDTO[] {
    const search = filter.search ?? '';
    const category = filter.category ?? 'Todas';
    return this.products
      .findAll()
      .filter((p) => p.matches(search, category))
      .map(toProductDTO);
  }
}
