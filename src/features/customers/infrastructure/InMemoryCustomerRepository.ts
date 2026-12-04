import { Customer } from '../domain/Customer';
import type { CustomerRepository } from '../domain/CustomerRepository';

export class InMemoryCustomerRepository implements CustomerRepository {
  private items: Customer[] = [];

  findAll(): Customer[] {
    return this.items.map((c) => Customer.restore(c.toProps()));
  }

  findById(id: string): Customer | null {
    const found = this.items.find((c) => c.id === id);
    return found ? Customer.restore(found.toProps()) : null;
  }

  save(customer: Customer): void {
    const copy = Customer.restore(customer.toProps());
    const index = this.items.findIndex((c) => c.id === customer.id);
    if (index >= 0) this.items[index] = copy;
    else this.items.push(copy);
  }

  delete(id: string): void {
    this.items = this.items.filter((c) => c.id !== id);
  }

  deleteAll(): void {
    this.items = [];
  }
}
