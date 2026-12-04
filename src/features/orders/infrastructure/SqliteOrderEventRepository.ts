import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { OrderEvent, type OrderEventKind } from '../domain/OrderEvent';
import type { OrderEventRepository } from '../domain/OrderEventRepository';

interface EventRow {
  id: string;
  order_id: string;
  at: string;
  kind: string;
  stage: string | null;
  amount_cents: number | null;
  valid_until: string | null;
}

const COLUMNS = 'id, order_id, at, kind, stage, amount_cents, valid_until';

export class SqliteOrderEventRepository implements OrderEventRepository {
  constructor(private readonly db: SqliteDatabase) {}

  add(event: OrderEvent): void {
    const e = event.toProps();
    this.db.execute(
      `INSERT INTO order_events (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      e.id, e.orderId, e.at, e.kind, e.stage, e.amount?.cents ?? null, e.validUntil?.iso ?? null
    );
  }

  forOrder(orderId: string): OrderEvent[] {
    return this.db.all<EventRow>(`SELECT ${COLUMNS} FROM order_events WHERE order_id = ? ORDER BY at, rowid`, orderId).map(toEntity);
  }

  findAll(): OrderEvent[] {
    return this.db.all<EventRow>(`SELECT ${COLUMNS} FROM order_events ORDER BY at, rowid`).map(toEntity);
  }

  deleteForOrder(orderId: string): void {
    this.db.execute('DELETE FROM order_events WHERE order_id = ?', orderId);
  }

  deleteAll(): void {
    this.db.execute('DELETE FROM order_events');
  }
}

function toEntity(row: EventRow): OrderEvent {
  return OrderEvent.restore({
    id: row.id,
    orderId: row.order_id,
    at: row.at,
    kind: row.kind as OrderEventKind,
    stage: row.stage,
    amount: row.amount_cents === null ? null : Money.fromCents(row.amount_cents),
    validUntil: row.valid_until && LocalDate.isValid(row.valid_until) ? LocalDate.parse(row.valid_until) : null
  });
}
