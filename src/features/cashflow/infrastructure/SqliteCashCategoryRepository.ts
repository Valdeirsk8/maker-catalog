import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { CashCategory } from '../domain/CashCategory';
import type { CashCategoryRepository } from '../domain/CashCategoryRepository';
import type { TransactionType } from '../domain/TransactionCategory';

interface CategoryRow {
  id: string;
  type: string;
  name: string;
  label: string;
  is_default: number;
}

export class SqliteCashCategoryRepository implements CashCategoryRepository {
  constructor(private readonly db: SqliteDatabase) {}

  findAll(): CashCategory[] {
    return this.db.all<CategoryRow>('SELECT * FROM cash_categories ORDER BY is_default DESC, position').map(toEntity);
  }

  findById(id: string): CashCategory | undefined {
    const row = this.db.get<CategoryRow>('SELECT * FROM cash_categories WHERE id = ?', id);
    return row && toEntity(row);
  }

  save(c: CashCategory): void {
    const p = c.toProps();
    this.db.execute(
      `INSERT INTO cash_categories (id, type, name, label, is_default, position)
       VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM cash_categories))
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, label = excluded.label`,
      p.id, p.type, p.name, p.label, p.isDefault ? 1 : 0
    );
  }

  delete(id: string): void {
    this.db.execute('DELETE FROM cash_categories WHERE id = ? AND is_default = 0', id);
  }

  deleteCustom(): void {
    this.db.execute('DELETE FROM cash_categories WHERE is_default = 0');
  }
}

function toEntity(row: CategoryRow): CashCategory {
  return CashCategory.restore({
    id: row.id,
    type: row.type as TransactionType,
    name: row.name,
    label: row.label,
    isDefault: row.is_default === 1
  });
}
