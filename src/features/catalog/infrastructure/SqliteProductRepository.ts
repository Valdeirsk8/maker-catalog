import { Money } from '@shared/domain/Money';
import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { Product } from '../domain/Product';
import { tagKey } from '../domain/ProductTag';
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

interface TagRow {
  product_id: string;
  tag: string;
}

/** Adaptador de saída: persiste produtos na tabela `products` e as etiquetas em `product_tags`. */
export class SqliteProductRepository implements ProductRepository {
  constructor(private readonly db: SqliteDatabase) {}

  /** Duas consultas fixas (produtos e etiquetas), agrupadas em memória. */
  findAll(): Product[] {
    const rows = this.db.all<ProductRow>('SELECT * FROM products ORDER BY position DESC');
    const tags = new Map<string, string[]>();
    for (const row of this.db.all<TagRow>('SELECT product_id, tag FROM product_tags ORDER BY product_id, position')) {
      tags.set(row.product_id, [...(tags.get(row.product_id) ?? []), row.tag]);
    }
    return rows.map((row) => toEntity(row, tags.get(row.id) ?? []));
  }

  findById(id: string): Product | null {
    const row = this.db.get<ProductRow>('SELECT * FROM products WHERE id = ?', id);
    if (!row) return null;
    const tags = this.db.all<TagRow>('SELECT product_id, tag FROM product_tags WHERE product_id = ? ORDER BY position', id);
    return toEntity(row, tags.map((t) => t.tag));
  }

  /**
   * Produto e etiquetas na mesma transação (dentro de outra, vira SAVEPOINT).
   * `ON CONFLICT DO UPDATE`, nunca `INSERT OR REPLACE`: o REPLACE apagaria a linha
   * e o cascade levaria as etiquetas.
   */
  save(product: Product): void {
    const p = product.toProps();
    this.db.run(() => {
      this.db.execute(
        `INSERT INTO products (id, name, category, price_cents, image, description, internal_notes, position)
         VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM products))
         ON CONFLICT (id) DO UPDATE SET
           name = excluded.name, category = excluded.category, price_cents = excluded.price_cents,
           image = excluded.image, description = excluded.description, internal_notes = excluded.internal_notes`,
        p.id, p.name, p.category, p.price.cents, p.image, p.description, p.internalNotes
      );
      this.db.execute('DELETE FROM product_tags WHERE product_id = ?', p.id);
      p.tags.forEach((tag, index) =>
        this.db.execute('INSERT INTO product_tags (product_id, tag, tag_key, position) VALUES (?, ?, ?, ?)', p.id, tag, tagKey(tag), index + 1)
      );
    });
  }

  /** As etiquetas saem junto (ON DELETE CASCADE). */
  delete(id: string): void {
    this.db.execute('DELETE FROM products WHERE id = ?', id);
  }

  deleteAll(): void {
    this.db.execute('DELETE FROM products');
  }

  renameCategory(from: string, to: string): void {
    this.db.execute('UPDATE products SET category = ? WHERE category = ?', to, from);
  }

  /**
   * 1. Apaga a etiqueta antiga nos produtos que já têm a nova (senão o UPDATE violaria a chave primária).
   * 2. Troca grafia e chave nas demais. Com a mesma chave (só acento ou maiúscula), troca só a grafia.
   */
  renameTag(fromKey: string, to: string): void {
    const toKey = tagKey(to);
    this.db.run(() => {
      if (toKey !== fromKey) {
        this.db.execute(
          'DELETE FROM product_tags WHERE tag_key = ? AND product_id IN (SELECT product_id FROM product_tags WHERE tag_key = ?)',
          fromKey, toKey
        );
        // A grafia da etiqueta que já existe passa a ser a mesma em todos os produtos.
        this.db.execute('UPDATE product_tags SET tag = ? WHERE tag_key = ?', to, toKey);
      }
      this.db.execute('UPDATE product_tags SET tag = ?, tag_key = ? WHERE tag_key = ?', to, toKey, fromKey);
    });
  }

  removeTag(key: string): void {
    this.db.execute('DELETE FROM product_tags WHERE tag_key = ?', key);
  }
}

function toEntity(row: ProductRow, tags: string[]): Product {
  return Product.restore({
    id: row.id,
    name: row.name,
    category: row.category,
    price: Money.fromCents(row.price_cents),
    image: row.image,
    description: row.description,
    internalNotes: row.internal_notes,
    tags
  });
}
