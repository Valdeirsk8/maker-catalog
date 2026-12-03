import type { Migration } from './Migration';

/** Esquema publicado na versão 1.0.0 do app. Não altere: crie uma nova migração. */
export const initialSchema: Migration = {
  version: 1,
  name: 'initial_schema',
  up(db) {
    db.exec(`
  CREATE TABLE products (
    id             TEXT PRIMARY KEY,
    name           TEXT    NOT NULL,
    category       TEXT    NOT NULL,
    price_cents    INTEGER NOT NULL,
    image          TEXT    NOT NULL DEFAULT '',
    description    TEXT    NOT NULL DEFAULT '',
    internal_notes TEXT    NOT NULL DEFAULT '',
    position       INTEGER NOT NULL
  );

  CREATE TABLE orders (
    id                TEXT PRIMARY KEY,
    client            TEXT    NOT NULL,
    phone             TEXT    NOT NULL DEFAULT '',
    item              TEXT    NOT NULL,
    quantity          INTEGER NOT NULL,
    total_cents       INTEGER NOT NULL,
    due_date          TEXT    NOT NULL,
    production_status TEXT    NOT NULL,
    payment_status    TEXT    NOT NULL,
    notes             TEXT    NOT NULL DEFAULT '',
    position          INTEGER NOT NULL
  );
  CREATE INDEX idx_orders_due_date ON orders (due_date);

  CREATE TABLE cash_transactions (
    id           TEXT PRIMARY KEY,
    type         TEXT    NOT NULL CHECK (type IN ('entrada', 'saida')),
    category     TEXT    NOT NULL,
    description  TEXT    NOT NULL,
    amount_cents INTEGER NOT NULL,
    date         TEXT    NOT NULL,
    position     INTEGER NOT NULL
  );
  CREATE INDEX idx_cash_transactions_date ON cash_transactions (date);

  CREATE TABLE app_settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `);
  }
};
