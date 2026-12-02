import { Order } from '../domain/Order';
import type { OrderRepository } from '../domain/OrderRepository';

export class InMemoryOrderRepository implements OrderRepository {
  private items: Order[] = [];

  findAll(): Order[] {
    return this.items.map((o) => Order.restore(o.toProps()));
  }

  findById(id: string): Order | null {
    const found = this.items.find((o) => o.id === id);
    return found ? Order.restore(found.toProps()) : null;
  }

  save(order: Order): void {
    const copy = Order.restore(order.toProps());
    const index = this.items.findIndex((o) => o.id === order.id);
    if (index >= 0) this.items[index] = copy;
    else this.items.unshift(copy);
  }

  delete(id: string): void {
    this.items = this.items.filter((o) => o.id !== id);
  }

  deleteAll(): void {
    this.items = [];
  }
}
