import type { Migration } from './Migration';

/**
 * Prazo de entrega opcional: orçamentos ainda sem data ficam com `due_date`
 * nulo ("A Definir"). O SQLite não remove um NOT NULL com ALTER TABLE, então a
 * tabela `orders` é reconstruída com as mesmas colunas, dados e índice.
 */
export const optionalDueDate: Migration = {
  version: 5,
  name: 'optional_due_date',
  up(db) {
    db.exec(`
  CREATE TABLE orders_new (
    id                TEXT PRIMARY KEY,
    client            TEXT    NOT NULL,
    phone             TEXT    NOT NULL DEFAULT '',
    item              TEXT    NOT NULL,
    quantity          INTEGER NOT NULL,
    total_cents       INTEGER NOT NULL,
    due_date          TEXT,
    production_status TEXT    NOT NULL,
    payment_status    TEXT    NOT NULL,
    notes             TEXT    NOT NULL DEFAULT '',
    position          INTEGER NOT NULL
  );

  INSERT INTO orders_new (id, client, phone, item, quantity, total_cents, due_date, production_status, payment_status, notes, position)
  SELECT id, client, phone, item, quantity, total_cents, due_date, production_status, payment_status, notes, position
  FROM orders;

  DROP TABLE orders;
  ALTER TABLE orders_new RENAME TO orders;
  CREATE INDEX idx_orders_due_date ON orders (due_date);
  `);
  }
};
