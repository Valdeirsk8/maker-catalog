import { randomUUID } from 'node:crypto';
import type { Migration } from './Migration';

/*
 * Cópia CONGELADA da regra de agrupamento (features/customers/domain/LegacyCustomers.ts
 * na versão 1.6.0). Uma migração publicada não pode mudar quando a regra do app mudar,
 * e o código compartilhado não importa features.
 */
const searchKey = (text: string) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/\s+/g, ' ')
    .trim();
const digits = (text: string) => String(text ?? '').replace(/\D/g, '');
const phoneKey = (text: string) => {
  const d = digits(text);
  return (d.length === 12 || d.length === 13) && d.startsWith('55') ? d.slice(2) : d;
};
const displayName = (text: string) => String(text ?? '').trim().replace(/\s+/g, ' ') || 'Cliente sem nome';

interface LegacyOrder {
  id: string;
  client: string;
  phone: string;
}

/**
 * Cadastro de clientes. Cada nome distinto dos pedidos vira uma cliente (sem
 * diferenciar maiúsculas, acentos e espaços); o mesmo nome com telefones
 * diferentes vira uma cliente por telefone; pedidos sem telefone ficam com a
 * cliente do pedido mais recente daquele nome que tem telefone. Dados fora do
 * padrão (telefone sem DDD, nome comprido) são gravados como estão.
 *
 * Depois a tabela `orders` é reconstruída com `customer_id` (obrigatório) no
 * lugar de `client` e `phone`, mantendo `due_date` opcional (migração 5).
 */
export const customers: Migration = {
  version: 6,
  name: 'customers',
  up(db) {
    db.exec(`
  CREATE TABLE customers (
    id       TEXT PRIMARY KEY,
    name     TEXT    NOT NULL,
    phone    TEXT    NOT NULL DEFAULT '',
    address  TEXT    NOT NULL DEFAULT '',
    position INTEGER NOT NULL
  );`);

    // Do mais recente para o mais antigo: o nome e o telefone gravados são os mais recentes.
    const orders = db.prepare('SELECT id, client, phone FROM orders ORDER BY position DESC').all() as unknown as LegacyOrder[];
    const created: { id: string; name: string; phone: string }[] = [];
    const customerOfOrder = new Map<string, string>();
    const byName = new Map<string, LegacyOrder[]>();
    for (const o of orders) byName.set(searchKey(o.client), [...(byName.get(searchKey(o.client)) ?? []), o]);

    for (const group of byName.values()) {
      const byPhone = new Map<string, string>();
      for (const o of group) {
        const key = phoneKey(o.phone);
        if (!key || byPhone.has(key)) continue;
        const id = randomUUID();
        byPhone.set(key, id);
        created.push({ id, name: displayName(o.client), phone: digits(o.phone) });
      }
      let fallback = byPhone.values().next().value as string | undefined;
      for (const o of group) {
        const key = phoneKey(o.phone);
        if (key) {
          customerOfOrder.set(o.id, byPhone.get(key)!);
          continue;
        }
        if (!fallback) {
          fallback = randomUUID();
          created.push({ id: fallback, name: displayName(o.client), phone: '' });
        }
        customerOfOrder.set(o.id, fallback);
      }
    }

    // Posição: a cliente mais antiga primeiro (a ordem de cadastro do app).
    const insertCustomer = db.prepare('INSERT INTO customers (id, name, phone, address, position) VALUES (?, ?, ?, \'\', ?)');
    [...created].reverse().forEach((c, i) => insertCustomer.run(c.id, c.name, c.phone, i + 1));

    db.exec(`
  CREATE TABLE orders_new (
    id                TEXT PRIMARY KEY,
    customer_id       TEXT    NOT NULL REFERENCES customers (id),
    item              TEXT    NOT NULL,
    quantity          INTEGER NOT NULL,
    total_cents       INTEGER NOT NULL,
    due_date          TEXT,
    production_status TEXT    NOT NULL,
    payment_status    TEXT    NOT NULL,
    notes             TEXT    NOT NULL DEFAULT '',
    position          INTEGER NOT NULL
  );`);
    const insertOrder = db.prepare(`
  INSERT INTO orders_new (id, customer_id, item, quantity, total_cents, due_date, production_status, payment_status, notes, position)
  SELECT id, ?, item, quantity, total_cents, due_date, production_status, payment_status, notes, position FROM orders WHERE id = ?`);
    for (const o of orders) insertOrder.run(customerOfOrder.get(o.id)!, o.id);

    db.exec(`
  DROP TABLE orders;
  ALTER TABLE orders_new RENAME TO orders;
  CREATE INDEX idx_orders_due_date ON orders (due_date);
  CREATE INDEX idx_orders_customer ON orders (customer_id);
  `);
  }
};
