import { Money } from '@shared/domain/Money';
import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { Product } from '../domain/Product';
import type { ProductRepository } from '../domain/ProductRepository';

interface ProductRow {
  id: string;
  name: string;
  category: string;
  price_cents: number;
  image: string;
  description: string;
  internal_notes: string;
}

/** Adaptador de saída: persiste produtos na tabela `products` do SQLite. */
export class SqliteProductRepository implements ProductRepository {
  constructor(private readonly db: SqliteDatabase) {}

  findAll(): Product[] {
    return this.db.all<ProductRow>('SELECT * FROM products ORDER BY position DESC').map(toEntity);
  }

  findById(id: string): Product | null {
    const row = this.db.get<ProductRow>('SELECT * FROM products WHERE id = ?', id);
    return row ? toEntity(row) : null;
  }

  save(product: Product): void {
    const p = product.toProps();
    this.db.execute(
      `INSERT INTO products (id, name, category, price_cents, image, description, internal_notes, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM products))
       ON CONFLICT (id) DO UPDATE SET
         name = excluded.name, category = excluded.category, price_cents = excluded.price_cents,
         image = excluded.image, description = excluded.description, internal_notes = excluded.internal_notes`,
      p.id, p.name, p.category, p.price.cents, p.image, p.description, p.internalNotes
    );
  }

  delete(id: string): void {
    this.db.execute('DELETE FROM products WHERE id = ?', id);
  }

  deleteAll(): void {
    this.db.execute('DELETE FROM products');
  }

  renameCategory(from: string, to: string): void {
    this.db.execute('UPDATE products SET category = ? WHERE category = ?', to, from);
  }
}

function toEntity(row: ProductRow): Product {
  return Product.restore({
    id: row.id,
    name: row.name,
    category: row.category,
    price: Money.fromCents(row.price_cents),
    image: row.image,
    description: row.description,
    internalNotes: row.internal_notes
  });
}
