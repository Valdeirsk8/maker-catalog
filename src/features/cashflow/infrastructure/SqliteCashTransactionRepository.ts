import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { CashTransaction } from '../domain/CashTransaction';
import type { CashTransactionRepository } from '../domain/CashTransactionRepository';
import type { TransactionType } from '../domain/TransactionCategory';

interface TransactionRow {
  id: string;
  type: string;
  category: string;
  description: string;
  amount_cents: number;
  date: string;
}

export class SqliteCashTransactionRepository implements CashTransactionRepository {
  constructor(private readonly db: SqliteDatabase) {}

  findAll(): CashTransaction[] {
    return this.db.all<TransactionRow>('SELECT * FROM cash_transactions ORDER BY position DESC').map(toEntity);
  }

  save(t: CashTransaction): void {
    const p = t.toProps();
    this.db.execute(
      `INSERT INTO cash_transactions (id, type, category, description, amount_cents, date, position)
       VALUES (?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM cash_transactions))
       ON CONFLICT (id) DO UPDATE SET
         type = excluded.type, category = excluded.category, description = excluded.description,
         amount_cents = excluded.amount_cents, date = excluded.date`,
      p.id, p.type, p.category, p.description, p.amount.cents, p.date.iso
    );
  }

  delete(id: string): void {
    this.db.execute('DELETE FROM cash_transactions WHERE id = ?', id);
  }

  deleteAll(): void {
    this.db.execute('DELETE FROM cash_transactions');
  }

  renameCategory(type: TransactionType, from: string, to: string): void {
    this.db.execute('UPDATE cash_transactions SET category = ? WHERE type = ? AND category = ?', to, type, from);
  }
}

function toEntity(row: TransactionRow): CashTransaction {
  return CashTransaction.restore({
    id: row.id,
    type: row.type as TransactionType,
    category: row.category,
    description: row.description,
    amount: Money.fromCents(row.amount_cents),
    date: LocalDate.parse(row.date)
  });
}
