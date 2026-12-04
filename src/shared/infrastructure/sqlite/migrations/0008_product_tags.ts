import type { Migration } from './Migration';

/**
 * Etiquetas dos produtos (para quem ou quando). Só acrescenta uma tabela:
 *  - sem tabela de etiquetas: uma etiqueta existe enquanto houver uma linha com ela;
 *  - excluir o produto leva as etiquetas junto (cascade);
 *  - a unicidade é pela chave sem acento e sem maiúscula, calculada no domínio
 *    (o COLLATE NOCASE do SQLite não trata acentos).
 */
export const productTags: Migration = {
  version: 8,
  name: 'product_tags',
  up(db) {
    db.exec(`
  CREATE TABLE product_tags (
    product_id TEXT    NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    tag        TEXT    NOT NULL,
    tag_key    TEXT    NOT NULL,
    position   INTEGER NOT NULL,
    PRIMARY KEY (product_id, tag_key)
  );
  CREATE INDEX idx_product_tags_key ON product_tags (tag_key);
  `);
  }
};
