import { CashCategory } from '../domain/CashCategory';
import type { CashCategoryRepository } from '../domain/CashCategoryRepository';

export class InMemoryCashCategoryRepository implements CashCategoryRepository {
  /** Começa com as categorias padrão, como um banco recém-criado. */
  private items: CashCategory[] = CashCategory.defaults();

  findAll(): CashCategory[] {
    return this.items.map((c) => CashCategory.restore(c.toProps()));
  }

  findById(id: string): CashCategory | undefined {
    const found = this.items.find((c) => c.id === id);
    return found && CashCategory.restore(found.toProps());
  }

  save(category: CashCategory): void {
    const copy = CashCategory.restore(category.toProps());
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
