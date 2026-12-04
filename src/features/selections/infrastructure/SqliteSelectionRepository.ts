import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { Selection, type SelectionItemProps } from '../domain/Selection';
import type { SelectionRepository } from '../domain/SelectionRepository';

interface SelectionRow {
  id: string;
  code: number;
  title: string;
  customer_id: string | null;
  recipient_name: string;
  valid_until: string;
  order_by: string | null;
  pinned: number;
  created_at: string;
}

interface ItemRow {
  id: string;
  selection_id: string;
  position: number;
  product_id: string | null;
  product_name: string;
  price_cents: number;
}

const COUNTER_KEY = 'last_selection_code';

/** Adaptador de saída: seleções em `selections` e `selection_items`; o contador do código em `app_settings`. */
export class SqliteSelectionRepository implements SelectionRepository {
  constructor(private readonly db: SqliteDatabase) {}

  /** Duas consultas fixas (seleções e itens), agrupadas em memória. */
  findAll(): Selection[] {
    const rows = this.db.all<SelectionRow>('SELECT * FROM selections ORDER BY pinned DESC, code DESC');
    const items = new Map<string, ItemRow[]>();
    for (const item of this.db.all<ItemRow>('SELECT * FROM selection_items ORDER BY selection_id, position')) {
      items.set(item.selection_id, [...(items.get(item.selection_id) ?? []), item]);
    }
    return rows.map((row) => toEntity(row, items.get(row.id) ?? []));
  }

  findById(id: string): Selection | null {
    const row = this.db.get<SelectionRow>('SELECT * FROM selections WHERE id = ?', id);
    if (!row) return null;
    return toEntity(row, this.db.all<ItemRow>('SELECT * FROM selection_items WHERE selection_id = ? ORDER BY position', id));
  }

  /** Seleção e itens na mesma transação; o contador nunca desce. */
  save(selection: Selection): void {
    const s = selection.toProps();
    this.db.run(() => {
      this.db.execute(
        `INSERT INTO selections (id, code, title, customer_id, recipient_name, valid_until, order_by, pinned, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           code = excluded.code, title = excluded.title, customer_id = excluded.customer_id,
           recipient_name = excluded.recipient_name, valid_until = excluded.valid_until,
           order_by = excluded.order_by, pinned = excluded.pinned, created_at = excluded.created_at`,
        s.id, s.code, s.title, s.customerId, s.recipientName, s.validUntil.iso, s.orderBy?.iso ?? null, s.pinned ? 1 : 0, s.createdAt.iso
      );
      this.db.execute('DELETE FROM selection_items WHERE selection_id = ?', s.id);
      for (const item of s.items) {
        this.db.execute(
          'INSERT INTO selection_items (id, selection_id, position, product_id, product_name, price_cents) VALUES (?, ?, ?, ?, ?, ?)',
          item.id, s.id, item.position, item.productId, item.productName, item.price.cents
        );
      }
      if (s.code > this.lastCode()) this.setLastCode(s.code);
    });
  }

  /** Os itens saem junto (ON DELETE CASCADE). O contador fica. */
  delete(id: string): void {
    this.db.execute('DELETE FROM selections WHERE id = ?', id);
  }

  deleteAll(): void {
    this.db.execute('DELETE FROM selections');
  }

  lastCode(): number {
    const value = Number(this.db.get<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', COUNTER_KEY)?.value);
    return Number.isInteger(value) && value > 0 ? value : 0;
  }

  setLastCode(code: number): void {
    this.db.execute(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      COUNTER_KEY,
      String(code)
    );
  }
}

function toEntity(row: SelectionRow, items: ItemRow[]): Selection {
  return Selection.restore({
    id: row.id,
    code: row.code,
    title: row.title,
    customerId: row.customer_id,
    recipientName: row.recipient_name,
    validUntil: LocalDate.parse(row.valid_until),
    orderBy: row.order_by ? LocalDate.parse(row.order_by) : null,
    pinned: row.pinned === 1,
    createdAt: LocalDate.parse(row.created_at),
    items: items.map(
      (i): SelectionItemProps => ({
        id: i.id,
        position: i.position,
        productId: i.product_id,
        productName: i.product_name,
        price: Money.fromCents(i.price_cents)
      })
    )
  });
}
