import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import { DomainError } from '@shared/domain/DomainError';
import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import { Order } from '../../domain/Order';
import type { OrderRepository } from '../../domain/OrderRepository';
import type { OrderDTO, SaveOrderInput } from '../OrdersService';
import { toOrderDTO } from '../orderMapper';

export class SaveOrder {
  constructor(
    private readonly orders: OrderRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock
  ) {}

  execute(input: SaveOrderInput): OrderDTO {
    const due = String(input.dueDate ?? '').trim();
    if (due && !LocalDate.isValid(due)) throw new DomainError('Informe um prazo de entrega válido ou marque "A definir".');
    const data = {
      client: input.client,
      phone: input.phone,
      item: input.item,
      quantity: Number(input.quantity),
      total: Money.fromCents(Number(input.totalCents)),
      dueDate: due ? LocalDate.parse(due) : null,
      status: input.status,
      payment: input.payment,
      notes: input.notes
    };

    let order: Order;
    if (input.id) {
      const existing = this.orders.findById(input.id);
      if (!existing) throw new DomainError('Pedido não encontrado. Ele pode ter sido excluído.');
      existing.update(data);
      order = existing;
    } else {
      order = Order.create({ id: this.ids.next(), ...data });
    }

    this.orders.save(order);
    return toOrderDTO(order, this.clock.today());
  }
}
