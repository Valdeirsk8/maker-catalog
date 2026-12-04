import { Product } from '../domain/Product';
import { tagKey, uniqueTags } from '../domain/ProductTag';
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

  renameTag(fromKey: string, to: string): void {
    const toKey = tagKey(to);
    this.items = this.items.map((p) => {
      if (!p.hasTag(fromKey) && !p.hasTag(toKey)) return p;
      // Como no SQLite: quem tem as duas perde a antiga e fica com a nova onde ela estava.
      const kept = p.hasTag(toKey) && toKey !== fromKey ? p.tags.filter((t) => tagKey(t) !== fromKey) : p.tags;
      const tags = uniqueTags(kept.map((t) => (tagKey(t) === fromKey || tagKey(t) === toKey ? to : t)));
      return Product.restore({ ...p.toProps(), tags });
    });
  }

  removeTag(key: string): void {
    this.items = this.items.map((p) => (p.hasTag(key) ? Product.restore({ ...p.toProps(), tags: p.tags.filter((t) => tagKey(t) !== key) }) : p));
  }
}
