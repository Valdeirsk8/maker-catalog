import type { LocalDate } from '@shared/domain/LocalDate';
import type { Order, OrderContact } from '../domain/Order';
import type { OrderDTO } from './OrdersService';

export function toOrderDTO(order: Order, today: LocalDate, contact: OrderContact): OrderDTO {
  const p = order.toProps();
  return {
    id: p.id,
    customerId: p.customerId,
    client: contact.name,
    phone: contact.phone,
    items: p.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      description: i.description,
      quantity: i.quantity,
      amountCents: i.amount.cents,
      addedOn: i.addedOn?.iso ?? null
    })),
    totalCents: order.total().cents,
    paidCents: p.paid.cents,
    pendingCents: order.pendingAmount().cents,
    overpaidCents: order.overpaidAmount().cents,
    paymentStatus: order.paymentStatus(),
    dueDate: p.dueDate?.iso ?? null,
    status: p.status,
    notes: p.notes,
    dueState: order.dueState(today)
  };
}
