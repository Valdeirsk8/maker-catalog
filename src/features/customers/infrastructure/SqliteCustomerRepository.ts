import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { Customer } from '../domain/Customer';
import type { CustomerRepository } from '../domain/CustomerRepository';

interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  address: string;
}

export class SqliteCustomerRepository implements CustomerRepository {
  constructor(private readonly db: SqliteDatabase) {}

  findAll(): Customer[] {
    return this.db.all<CustomerRow>('SELECT id, name, phone, address FROM customers ORDER BY position').map(toEntity);
  }

  findById(id: string): Customer | null {
    const row = this.db.get<CustomerRow>('SELECT id, name, phone, address FROM customers WHERE id = ?', id);
    return row ? toEntity(row) : null;
  }

  save(customer: Customer): void {
    const c = customer.toProps();
    this.db.execute(
      `INSERT INTO customers (id, name, phone, address, position)
       VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM customers))
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, phone = excluded.phone, address = excluded.address`,
      c.id, c.name, c.phone, c.address
    );
  }

  delete(id: string): void {
    this.db.execute('DELETE FROM customers WHERE id = ?', id);
  }

  deleteAll(): void {
    this.db.execute('DELETE FROM customers');
  }
}

const toEntity = (row: CustomerRow) => Customer.restore({ id: row.id, name: row.name, phone: row.phone, address: row.address });
