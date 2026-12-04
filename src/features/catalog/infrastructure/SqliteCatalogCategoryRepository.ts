import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { CatalogCategory } from '../domain/CatalogCategory';
import type { CatalogCategoryRepository } from '../domain/CatalogCategoryRepository';

interface CategoryRow {
  id: string;
  name: string;
  is_default: number;
}

export class SqliteCatalogCategoryRepository implements CatalogCategoryRepository {
  constructor(private readonly db: SqliteDatabase) {}

  findAll(): CatalogCategory[] {
    return this.db.all<CategoryRow>('SELECT * FROM product_categories ORDER BY is_default DESC, position').map(toEntity);
  }

  findById(id: string): CatalogCategory | undefined {
    const row = this.db.get<CategoryRow>('SELECT * FROM product_categories WHERE id = ?', id);
    return row && toEntity(row);
  }

  save(c: CatalogCategory): void {
    const p = c.toProps();
    this.db.execute(
      `INSERT INTO product_categories (id, name, is_default, position)
       VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM product_categories))
       ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
      p.id, p.name, p.isDefault ? 1 : 0
    );
  }

  delete(id: string): void {
    this.db.execute('DELETE FROM product_categories WHERE id = ? AND is_default = 0', id);
  }

  deleteCustom(): void {
    this.db.execute('DELETE FROM product_categories WHERE is_default = 0');
  }
}

function toEntity(row: CategoryRow): CatalogCategory {
  return CatalogCategory.restore({ id: row.id, name: row.name, isDefault: row.is_default === 1 });
}
