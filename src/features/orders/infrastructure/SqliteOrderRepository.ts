import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { Order } from '../domain/Order';
import type { OrderRepository } from '../domain/OrderRepository';
import type { PaymentStatus, ProductionStatus } from '../domain/OrderStatus';

interface OrderRow {
  id: string;
  client: string;
  phone: string;
  item: string;
  quantity: number;
  total_cents: number;
  due_date: string | null;
  production_status: string;
  payment_status: string;
  notes: string;
}

export class SqliteOrderRepository implements OrderRepository {
  constructor(private readonly db: SqliteDatabase) {}

  findAll(): Order[] {
    return this.db.all<OrderRow>('SELECT * FROM orders ORDER BY position DESC').map(toEntity);
  }

  findById(id: string): Order | null {
    const row = this.db.get<OrderRow>('SELECT * FROM orders WHERE id = ?', id);
    return row ? toEntity(row) : null;
  }

  save(order: Order): void {
    const o = order.toProps();
    this.db.execute(
      `INSERT INTO orders (id, client, phone, item, quantity, total_cents, due_date, production_status, payment_status, notes, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM orders))
       ON CONFLICT (id) DO UPDATE SET
         client = excluded.client, phone = excluded.phone, item = excluded.item, quantity = excluded.quantity,
         total_cents = excluded.total_cents, due_date = excluded.due_date,
         production_status = excluded.production_status, payment_status = excluded.payment_status, notes = excluded.notes`,
      o.id, o.client, o.phone, o.item, o.quantity, o.total.cents, o.dueDate?.iso ?? null, o.status, o.payment, o.notes
    );
  }

  delete(id: string): void {
    this.db.execute('DELETE FROM orders WHERE id = ?', id);
  }

  deleteAll(): void {
    this.db.execute('DELETE FROM orders');
  }
}

function toEntity(row: OrderRow): Order {
  return Order.restore({
    id: row.id,
    client: row.client,
    phone: row.phone,
    item: row.item,
    quantity: row.quantity,
    total: Money.fromCents(row.total_cents),
    dueDate: row.due_date ? LocalDate.parse(row.due_date) : null,
    status: row.production_status as ProductionStatus,
    payment: row.payment_status as PaymentStatus,
    notes: row.notes
  });
}
