import type { Migration } from './Migration';

/**
 * Categorias de produtos cadastráveis. Grava as categorias padrão (as mesmas
 * que o app oferecia até a 1.3.0) e registra como categorias da usuária as
 * que já aparecem em produtos e não são padrão.
 */
export const productCategories: Migration = {
  version: 4,
  name: 'product_categories',
  up(db) {
    db.exec(`
  CREATE TABLE product_categories (
    id         TEXT PRIMARY KEY,
    name       TEXT    NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
    position   INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX idx_product_categories_name ON product_categories (name COLLATE NOCASE);

  INSERT INTO product_categories (id, name, is_default, position) VALUES
    ('pcat_chaveiros',  'Chaveiros',  1, 1),
    ('pcat_kits',       'Kits',       1, 2),
    ('pcat_decoracao',  'Decoração',  1, 3),
    ('pcat_utilidades', 'Utilidades', 1, 4);

  INSERT INTO product_categories (id, name, is_default, position)
  SELECT 'pcat_' || lower(hex(randomblob(8))), category, 0, 4 + ROW_NUMBER() OVER (ORDER BY MIN(position))
  FROM products p
  WHERE NOT EXISTS (SELECT 1 FROM product_categories c WHERE c.name = p.category COLLATE NOCASE)
  GROUP BY category COLLATE NOCASE;
  `);
  }
};
