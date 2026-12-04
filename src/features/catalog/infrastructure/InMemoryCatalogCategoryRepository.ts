import { CatalogCategory } from '../domain/CatalogCategory';
import type { CatalogCategoryRepository } from '../domain/CatalogCategoryRepository';

export class InMemoryCatalogCategoryRepository implements CatalogCategoryRepository {
  /** Começa com as categorias padrão, como um banco recém-criado. */
  private items: CatalogCategory[] = CatalogCategory.defaults();

  findAll(): CatalogCategory[] {
    return this.items.map((c) => CatalogCategory.restore(c.toProps()));
  }

  findById(id: string): CatalogCategory | undefined {
    const found = this.items.find((c) => c.id === id);
    return found && CatalogCategory.restore(found.toProps());
  }

  save(category: CatalogCategory): void {
    const copy = CatalogCategory.restore(category.toProps());
    const index = this.items.findIndex((c) => c.id === category.id);
    if (index >= 0) this.items[index] = copy;
    else this.items.push(copy);
  }

  delete(id: string): void {
    this.items = this.items.filter((c) => c.id !== id);
  }

  deleteCustom(): void {
    this.items = this.items.filter((c) => c.isDefault);
  }
}
