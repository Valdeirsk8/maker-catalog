import { OrderEvent } from '../domain/OrderEvent';
import type { OrderEventRepository } from '../domain/OrderEventRepository';

export class InMemoryOrderEventRepository implements OrderEventRepository {
  private items: OrderEvent[] = [];

  add(event: OrderEvent): void {
    this.items.push(OrderEvent.restore(event.toProps()));
  }

  forOrder(orderId: string): OrderEvent[] {
    return this.findAll().filter((e) => e.orderId === orderId);
  }

  findAll(): OrderEvent[] {
    // Ordem estável: pela hora e, na mesma hora, pela ordem de gravação.
    return this.items
      .map((e, i) => ({ e, i }))
      .sort((a, b) => a.e.at.localeCompare(b.e.at) || a.i - b.i)
      .map(({ e }) => OrderEvent.restore(e.toProps()));
  }

  deleteForOrder(orderId: string): void {
    this.items = this.items.filter((e) => e.orderId !== orderId);
  }

  deleteAll(): void {
    this.items = [];
  }
}
