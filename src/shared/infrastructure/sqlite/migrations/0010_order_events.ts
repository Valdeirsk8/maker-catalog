import type { Migration } from './Migration';

/**
 * Linha do tempo de contato dos pedidos (atendimento guiado no WhatsApp). Só acrescenta uma tabela:
 *  - `at` em data e hora local `AAAA-MM-DDTHH:mm:ss` (ordena como texto);
 *  - `stage`: etapa da mensagem aberta no WhatsApp, ou o status novo (aprovação e troca de status);
 *  - `valid_until`: validade prometida no envio do orçamento (a configuração mudada depois não a altera);
 *  - excluir o pedido apaga a linha do tempo dele (ON DELETE CASCADE).
 */
export const orderEvents: Migration = {
  version: 10,
  name: 'order_events',
  up(db) {
    db.exec(`
  CREATE TABLE order_events (
    id           TEXT    PRIMARY KEY,
    order_id     TEXT    NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    at           TEXT    NOT NULL,
    kind         TEXT    NOT NULL CHECK (kind IN ('whatsapp_opened', 'approved', 'status_changed')),
    stage        TEXT    NULL,
    amount_cents INTEGER NULL,
    valid_until  TEXT    NULL
  );
  CREATE INDEX idx_order_events_order ON order_events (order_id, at);
  `);
  }
};
