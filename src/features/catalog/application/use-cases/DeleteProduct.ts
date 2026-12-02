import type { ProductRepository } from '../../domain/ProductRepository';

export class DeleteProduct {
  constructor(private readonly products: ProductRepository) {}

  execute(id: string): void {
    this.products.delete(id);
  }
}
