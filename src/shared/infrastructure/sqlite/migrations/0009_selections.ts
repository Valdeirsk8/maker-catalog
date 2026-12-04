import type { Migration } from './Migration';

/**
 * Seleções de produtos enviadas em PDF (a "lista L12"). Só acrescenta tabelas:
 *  - `customer_id` e `product_id` sem FK, informativos como `order_items.product_id`:
 *    excluir a cliente ou o produto não quebra a seleção (ela guarda a cópia do nome e do preço);
 *  - o código nunca é reciclado: o próximo vem do contador `last_selection_code` em `app_settings`;
 *  - o caminho do PDF não é gravado: o nome sai do título, do primeiro nome e do código.
 */
export const selections: Migration = {
  version: 9,
  name: 'selections',
  up(db) {
    db.exec(`
  CREATE TABLE selections (
    id             TEXT    PRIMARY KEY,
    code           INTEGER NOT NULL UNIQUE,
    title          TEXT    NOT NULL,
    customer_id    TEXT    NULL,
    recipient_name TEXT    NOT NULL DEFAULT '',
    valid_until    TEXT    NOT NULL,
    order_by       TEXT    NULL,
    pinned         INTEGER NOT NULL DEFAULT 0,
    created_at     TEXT    NOT NULL
  );
  CREATE INDEX idx_selections_list ON selections (pinned DESC, code DESC);

  CREATE TABLE selection_items (
    id           TEXT    PRIMARY KEY,
    selection_id TEXT    NOT NULL REFERENCES selections (id) ON DELETE CASCADE,
    position     INTEGER NOT NULL,
    product_id   TEXT    NULL,
    product_name TEXT    NOT NULL,
    price_cents  INTEGER NOT NULL
  );
  CREATE INDEX idx_selection_items_selection ON selection_items (selection_id, position);
  `);
  }
};
