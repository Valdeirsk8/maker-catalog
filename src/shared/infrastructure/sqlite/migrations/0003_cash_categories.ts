import type { Migration } from './Migration';

/**
 * Categorias financeiras cadastráveis. Grava as categorias padrão (as mesmas
 * que o app oferecia até a 1.2.0) e registra como categorias da usuária as
 * que já aparecem em lançamentos antigos e não são padrão (vindas de backup).
 */
export const cashCategories: Migration = {
  version: 3,
  name: 'cash_categories',
  up(db) {
    db.exec(`
  CREATE TABLE cash_categories (
    id         TEXT PRIMARY KEY,
    type       TEXT    NOT NULL CHECK (type IN ('entrada', 'saida')),
    name       TEXT    NOT NULL,
    label      TEXT    NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
    position   INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX idx_cash_categories_type_name ON cash_categories (type, name COLLATE NOCASE);

  INSERT INTO cash_categories (id, type, name, label, is_default, position) VALUES
    ('cat_venda_peca',       'entrada', 'Venda de Peça',              'Venda de Peça / Kit',                   1, 1),
    ('cat_sinal_encomenda',  'entrada', 'Sinal / Encomenda',          'Sinal / Encomenda',                     1, 2),
    ('cat_outras_entradas',  'entrada', 'Outras Entradas',            'Outras Entradas',                       1, 3),
    ('cat_filamento',        'saida',   'Filamento PLA/PETG',         'Filamento PLA/PETG',                    1, 4),
    ('cat_pecas_manutencao', 'saida',   'Peças & Manutenção',         'Peças & Manutenção (Bico / Placa PEI)', 1, 5),
    ('cat_insumos',          'saida',   'Argolas/Embalagens/Insumos', 'Argolas / Embalagens / Insumos',        1, 6),
    ('cat_energia_outros',   'saida',   'Energia/Outros',             'Energia / Outros',                      1, 7);

  INSERT INTO cash_categories (id, type, name, label, is_default, position)
  SELECT 'cat_' || lower(hex(randomblob(8))), type, category, category, 0, 7 + ROW_NUMBER() OVER (ORDER BY MIN(position))
  FROM cash_transactions t
  WHERE NOT EXISTS (
    SELECT 1 FROM cash_categories c
    WHERE c.type = t.type AND (c.name = t.category COLLATE NOCASE OR c.label = t.category COLLATE NOCASE)
  )
  GROUP BY type, category COLLATE NOCASE;
  `);
  }
};
