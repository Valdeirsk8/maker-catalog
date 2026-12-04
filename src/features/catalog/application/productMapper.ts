import type { Product } from '../domain/Product';
import type { ProductDTO } from './CatalogService';

export function toProductDTO(product: Product): ProductDTO {
  const p = product.toProps();
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    priceCents: p.price.cents,
    image: p.image,
    description: p.description,
    internalNotes: p.internalNotes,
    tags: [...p.tags]
  };
}
