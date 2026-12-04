import { describe, expect, it } from 'vitest';
import { SqliteDatabase } from './SqliteDatabase';
import { MIGRATIONS } from './migrations';

describe('SqliteDatabase', () => {
  it('aplica todas as migrações ao abrir', () => {
    const db = SqliteDatabase.open(':memory:');
    expect(db.schemaVersion).toBe(MIGRATIONS.length);
    const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
    expect(tables.map((t) => t.name)).toEqual(['app_settings', 'cash_categories', 'cash_transactions', 'customers', 'order_events', 'order_items', 'orders', 'product_categories', 'product_tags', 'products', 'schema_migrations', 'selection_items', 'selections']);
    expect(db.get<{ fk: number }>('SELECT foreign_keys AS fk FROM pragma_foreign_keys')?.fk).toBe(1);
  });

  it('fechar duas vezes não falha', () => {
    const db = SqliteDatabase.open(':memory:');
    db.close();
    expect(() => db.close()).not.toThrow();
  });

  it('desfaz a transação inteira quando ocorre um erro', () => {
    const db = SqliteDatabase.open(':memory:');
    expect(() =>
      db.run(() => {
        db.execute("INSERT INTO app_settings (key, value) VALUES ('a', '1')");
        throw new Error('falha');
      })
    ).toThrow('falha');
    expect(db.all('SELECT * FROM app_settings')).toHaveLength(0);
  });

  it('suporta transações aninhadas com savepoint', () => {
    const db = SqliteDatabase.open(':memory:');
    db.run(() => {
      db.execute("INSERT INTO app_settings (key, value) VALUES ('a', '1')");
      try {
        db.run(() => {
          db.execute("INSERT INTO app_settings (key, value) VALUES ('b', '2')");
          throw new Error('interna');
        });
      } catch {
        /* ignorado de propósito */
      }
    });
    expect(db.all<{ key: string }>('SELECT key FROM app_settings').map((r) => r.key)).toEqual(['a']);
  });
});
