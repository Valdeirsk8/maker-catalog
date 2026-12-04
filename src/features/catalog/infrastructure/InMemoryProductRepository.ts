import { Product } from '../domain/Product';
import type { ProductRepository } from '../domain/ProductRepository';

/** Adaptador em memória, útil para testes dos casos de uso. */
export class InMemoryProductRepository implements ProductRepository {
  private items: Product[] = [];

  findAll(): Product[] {
    return this.items.map((p) => Product.restore(p.toProps()));
  }

  findById(id: string): Product | null {
    const found = this.items.find((p) => p.id === id);
    return found ? Product.restore(found.toProps()) : null;
  }

  save(product: Product): void {
    const copy = Product.restore(product.toProps());
    const index = this.items.findIndex((p) => p.id === product.id);
    if (index >= 0) this.items[index] = copy;
    else this.items.unshift(copy);
  }

  delete(id: string): void {
    this.items = this.items.filter((p) => p.id !== id);
  }

  deleteAll(): void {
    this.items = [];
  }

  renameCategory(from: string, to: string): void {
    this.items = this.items.map((p) => (p.category === from ? Product.restore({ ...p.toProps(), category: to }) : p));
  }
}
