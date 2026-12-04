import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { Order } from '../domain/Order';
import type { OrderItemProps } from '../domain/OrderItem';
import type { OrderRepository } from '../domain/OrderRepository';
import type { ProductionStatus } from '../domain/OrderStatus';

interface OrderRow {
  id: string;
  customer_id: string;
  due_date: string | null;
  production_status: string;
  paid_cents: number;
  notes: string;
}

interface ItemRow {
  id: string;
  order_id: string;
  product_id: string | null;
  description: string;
  quantity: number;
  amount_cents: number;
  added_on: string | null;
}

const ITEM_COLUMNS = 'id, order_id, product_id, description, quantity, amount_cents, added_on';

export class SqliteOrderRepository implements OrderRepository {
  constructor(private readonly db: SqliteDatabase) {}

  findAll(): Order[] {
    const rows = this.db.all<OrderRow>('SELECT * FROM orders ORDER BY position DESC');
    // Itens de todos os pedidos numa consulta só (sem uma consulta por pedido).
    const items = new Map<string, OrderItemProps[]>();
    for (const row of this.db.all<ItemRow>(`SELECT ${ITEM_COLUMNS} FROM order_items ORDER BY order_id, position`)) {
      items.set(row.order_id, [...(items.get(row.order_id) ?? []), toItem(row)]);
    }
    return rows.map((row) => toEntity(row, items.get(row.id) ?? []));
  }

  findById(id: string): Order | null {
    const row = this.db.get<OrderRow>('SELECT * FROM orders WHERE id = ?', id);
    if (!row) return null;
    const items = this.db.all<ItemRow>(`SELECT ${ITEM_COLUMNS} FROM order_items WHERE order_id = ? ORDER BY position`, id).map(toItem);
    return toEntity(row, items);
  }

  /** Pedido e itens juntos, na mesma transação (dentro de outra, vira SAVEPOINT). */
  save(order: Order): void {
    const o = order.toProps();
    this.db.run(() => {
      this.db.execute(
        `INSERT INTO orders (id, customer_id, due_date, production_status, paid_cents, notes, position)
         VALUES (?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM orders))
         ON CONFLICT (id) DO UPDATE SET
           customer_id = excluded.customer_id, due_date = excluded.due_date,
           production_status = excluded.production_status, paid_cents = excluded.paid_cents, notes = excluded.notes`,
        o.id, o.customerId, o.dueDate?.iso ?? null, o.status, o.paid.cents, o.notes
      );
      this.db.execute('DELETE FROM order_items WHERE order_id = ?', o.id);
      o.items.forEach((item, index) =>
        this.db.execute(
          `INSERT INTO order_items (id, order_id, position, product_id, description, quantity, amount_cents, added_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          item.id, o.id, index + 1, item.productId, item.description, item.quantity, item.amount.cents, item.addedOn?.iso ?? null
        )
      );
    });
  }

  delete(id: string): void {
    this.db.run(() => {
      this.db.execute('DELETE FROM order_items WHERE order_id = ?', id);
      this.db.execute('DELETE FROM orders WHERE id = ?', id);
    });
  }

  deleteAll(): void {
    this.db.run(() => {
      this.db.execute('DELETE FROM order_items');
      this.db.execute('DELETE FROM orders');
    });
  }
}

function toItem(row: ItemRow): OrderItemProps {
  return {
    id: row.id,
    productId: row.product_id,
    description: row.description,
    quantity: row.quantity,
    amount: Money.fromCents(row.amount_cents),
    addedOn: row.added_on ? LocalDate.parse(row.added_on) : null
  };
}

function toEntity(row: OrderRow, items: OrderItemProps[]): Order {
  return Order.restore({
    id: row.id,
    customerId: row.customer_id,
    items,
    dueDate: row.due_date ? LocalDate.parse(row.due_date) : null,
    status: row.production_status as ProductionStatus,
    paid: Money.fromCents(row.paid_cents),
    notes: row.notes
  });
}
