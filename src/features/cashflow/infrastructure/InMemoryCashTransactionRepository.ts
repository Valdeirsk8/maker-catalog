import { CashTransaction } from '../domain/CashTransaction';
import type { CashTransactionRepository } from '../domain/CashTransactionRepository';

export class InMemoryCashTransactionRepository implements CashTransactionRepository {
  private items: CashTransaction[] = [];

  findAll(): CashTransaction[] {
    return this.items.map((t) => CashTransaction.restore(t.toProps()));
  }

  save(t: CashTransaction): void {
    const copy = CashTransaction.restore(t.toProps());
    const index = this.items.findIndex((x) => x.id === t.id);
    if (index >= 0) this.items[index] = copy;
    else this.items.unshift(copy);
  }

  delete(id: string): void {
    this.items = this.items.filter((t) => t.id !== id);
  }

  deleteAll(): void {
    this.items = [];
  }
}
