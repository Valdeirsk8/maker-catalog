import { randomUUID } from 'node:crypto';
import type { Migration } from './Migration';

/** Percentual pago de cada status antigo (congelado aqui: o app não usa mais percentuais). */
const LEGACY_PAID_PERCENT: Record<string, number> = { Pendente: 0, 'Sinal 50% Pago': 50, 'Pago Total': 100 };

interface LegacyOrder {
  id: string;
  item: string;
  quantity: number;
  total_cents: number;
  payment_status: string;
}

/**
 * Pedidos com vários itens e pagamento por valor recebido.
 *  - Cada pedido antigo vira um item: descrição = item, quantidade, subtotal = total, sem data de inclusão.
 *  - O recebido vem do status antigo: round(total × percentual / 100). Status desconhecido = nada recebido.
 *  - A tabela `orders` é reconstruída sem item, quantity, total_cents e payment_status, e com
 *    paid_cents; mantém customer_id obrigatório (migração 6) e due_date opcional (migração 5).
 *  - product_id é só informativo: sem chave estrangeira, o produto pode sair do catálogo.
 */
export const orderItems: Migration = {
  version: 7,
  name: 'order_items',
  up(db) {
    db.exec(`
  CREATE TABLE order_items (
    id           TEXT PRIMARY KEY,
    order_id     TEXT    NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    position     INTEGER NOT NULL,
    product_id   TEXT,
    description  TEXT    NOT NULL,
    quantity     INTEGER NOT NULL,
    amount_cents INTEGER NOT NULL,
    added_on     TEXT
  );`);

    const orders = db.prepare('SELECT id, item, quantity, total_cents, payment_status FROM orders').all() as unknown as LegacyOrder[];
    const insertItem = db.prepare(
      'INSERT INTO order_items (id, order_id, position, product_id, description, quantity, amount_cents, added_on) VALUES (?, ?, 1, NULL, ?, ?, ?, NULL)'
    );
    for (const o of orders) insertItem.run(randomUUID(), o.id, o.item, o.quantity, o.total_cents);

    db.exec(`
  CREATE TABLE orders_new (
    id                TEXT PRIMARY KEY,
    customer_id       TEXT    NOT NULL REFERENCES customers (id),
    due_date          TEXT,
    production_status TEXT    NOT NULL,
    paid_cents        INTEGER NOT NULL DEFAULT 0,
    notes             TEXT    NOT NULL DEFAULT '',
    position          INTEGER NOT NULL
  );`);
    const insertOrder = db.prepare(`
  INSERT INTO orders_new (id, customer_id, due_date, production_status, paid_cents, notes, position)
  SELECT id, customer_id, due_date, production_status, ?, notes, position FROM orders WHERE id = ?`);
    for (const o of orders) {
      const percent = Object.hasOwn(LEGACY_PAID_PERCENT, o.payment_status) ? LEGACY_PAID_PERCENT[o.payment_status]! : 0;
      insertOrder.run(Math.round((o.total_cents * percent) / 100), o.id);
    }

    db.exec(`
  DROP TABLE orders;
  ALTER TABLE orders_new RENAME TO orders;
  CREATE INDEX idx_orders_due_date ON orders (due_date);
  CREATE INDEX idx_orders_customer ON orders (customer_id);
  CREATE INDEX idx_order_items_order ON order_items (order_id, position);
  `);
  }
};
