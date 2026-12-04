import type { IdGenerator } from '@shared/application/IdGenerator';
import { assertDomain, DomainError } from '@shared/domain/DomainError';
import { Money } from '@shared/domain/Money';
import type { CatalogCategoryRepository } from '../../domain/CatalogCategoryRepository';
import { Product } from '../../domain/Product';
import type { ProductRepository } from '../../domain/ProductRepository';
import type { ProductDTO, SaveProductInput } from '../CatalogService';
import { toProductDTO } from '../productMapper';

/** Cadastra um novo produto/kit ou edita um existente. */
export class SaveProduct {
  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CatalogCategoryRepository,
    private readonly ids: IdGenerator
  ) {}

  execute(input: SaveProductInput): ProductDTO {
    const data = {
      name: input.name,
      category: input.category,
      price: Money.fromCents(Number(input.priceCents)),
      image: input.image,
      description: input.description,
      internalNotes: input.internalNotes
    };

    let product: Product;
    if (input.id) {
      const existing = this.products.findById(input.id);
      if (!existing) throw new DomainError('Produto não encontrado. Ele pode ter sido excluído.');
      existing.update(data);
      product = existing;
    } else {
      product = Product.create({ id: this.ids.next(), ...data });
    }

    assertDomain(
      this.categories.findAll().some((c) => c.classifies(product)),
      'Categoria não encontrada. Escolha uma categoria da lista.'
    );
    this.products.save(product);
    return toProductDTO(product);
  }
}
