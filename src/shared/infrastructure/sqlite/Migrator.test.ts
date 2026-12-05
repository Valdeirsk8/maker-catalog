import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MIGRATIONS, type Migration } from './migrations';
import { LEGACY_BRAND_NAME } from './migrations/0011_brand_name';
import { DatabaseNewerThanAppError, MigrationFailedError, Migrator } from './Migrator';
import { DatabaseCorruptedError, SqliteDatabase } from './SqliteDatabase';

const at = (iso: string) => () => new Date(iso);
const version = (db: DatabaseSync) => Migrator.currentVersion(db);
const tables = (db: DatabaseSync) =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map((t) => t.name);

/** Cria um banco exatamente como a versão 1.0.0 do app deixava (só a migração 1), com dados. */
function createV1Database(path: string): void {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL');
  MIGRATIONS[0]!.up(db);
  db.exec('PRAGMA user_version = 1');
  db.exec(`INSERT INTO products (id, name, category, price_cents, position) VALUES ('p1', 'Chaveiro', 'Chaveiros', 1250, 1)`);
  db.exec(`INSERT INTO app_settings (key, value) VALUES ('initialized', 'true')`);
  db.close();
}

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'maker-catalog-migrator-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('Lista de migrações', () => {
  it('é sequencial, sem buracos e com nomes únicos', () => {
    expect(() => Migrator.validate(MIGRATIONS)).not.toThrow();
    expect(MIGRATIONS.map((m) => m.version)).toEqual(MIGRATIONS.map((_, i) => i + 1));
  });

  it('rejeita versões fora de ordem ou nomes repetidos', () => {
    const m = (version: number, name: string): Migration => ({ version, name, up: () => undefined });
    expect(() => Migrator.validate([m(1, 'a'), m(3, 'b')])).toThrow('esperada a versão 2');
    expect(() => Migrator.validate([m(1, 'a'), m(2, 'a')])).toThrow('repetido');
    expect(() => Migrator.validate([m(1, 'Com Espaço')])).toThrow('inválido');
  });
});

describe('Migrator', () => {
  it('cria o banco do zero com todas as migrações e registra o histórico', () => {
    const db = new DatabaseSync(':memory:');
    const report = new Migrator(MIGRATIONS).migrate(db, { now: at('2026-12-02T10:00:00.000Z') });

    expect(report).toEqual({
      from: 0,
      to: MIGRATIONS.length,
      applied: ['1_initial_schema', '2_migration_history', '3_cash_categories', '4_product_categories', '5_optional_due_date', '6_customers', '7_order_items', '8_product_tags', '9_selections', '10_order_events', '11_brand_name'],
      backupPath: undefined
    });
    expect(version(db)).toBe(MIGRATIONS.length);
    expect(db.prepare('SELECT version, name, applied_at FROM schema_migrations ORDER BY version').all()).toEqual([
      { version: 1, name: 'initial_schema', applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 2, name: 'migration_history', applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 3, name: 'cash_categories', applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 4, name: 'product_categories', applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 5, name: 'optional_due_date', applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 6, name: 'customers', applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 7, name: 'order_items', applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 8, name: 'product_tags', applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 9, name: 'selections', applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 10, name: 'order_events', applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 11, name: 'brand_name', applied_at: '2026-12-02T10:00:00.000Z' }
    ]);
  });

  it('atualiza um banco da versão 1.0.0 preservando os dados e faz cópia de segurança antes', () => {
    const file = join(dir, 'maker-catalog.db');
    createV1Database(file);

    const db = SqliteDatabase.open(file, { backupDir: join(dir, 'backups'), now: at('2026-12-02T10:00:00.000Z') });
    expect(db.migrationReport).toMatchObject({
      from: 1,
      to: 11,
      applied: ['2_migration_history', '3_cash_categories', '4_product_categories', '5_optional_due_date', '6_customers', '7_order_items', '8_product_tags', '9_selections', '10_order_events', '11_brand_name']
    });
    expect(db.schemaVersion).toBe(11);
    expect(db.all('SELECT id, name, price_cents FROM products')).toEqual([{ id: 'p1', name: 'Chaveiro', price_cents: 1250 }]);
    expect(db.all('SELECT version, applied_at FROM schema_migrations ORDER BY version')).toEqual([
      { version: 1, applied_at: null },
      { version: 2, applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 3, applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 4, applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 5, applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 6, applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 7, applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 8, applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 9, applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 10, applied_at: '2026-12-02T10:00:00.000Z' },
      { version: 11, applied_at: '2026-12-02T10:00:00.000Z' }
    ]);
    db.close();

    // A cópia é um banco SQLite íntegro, ainda na versão 1 e com os dados.
    const backupPath = db.migrationReport.backupPath!;
    expect(backupPath).toBe(join(dir, 'backups', 'pre-migration-2026-12-02T10-00-00-000Z-v1.db'));
    const copy = new DatabaseSync(backupPath, { readOnly: true });
    expect(version(copy)).toBe(1);
    expect(copy.prepare('SELECT COUNT(*) AS n FROM products').get()).toEqual({ n: 1 });
    copy.close();
  });

  it('torna o prazo dos pedidos opcional sem perder pedidos, ordem nem índice', () => {
    const db = new DatabaseSync(':memory:');
    new Migrator(MIGRATIONS.slice(0, 4)).migrate(db);
    db.exec(`INSERT INTO orders (id, client, phone, item, quantity, total_cents, due_date, production_status, payment_status, notes, position) VALUES
      ('o1', 'Camila', '11988887777', 'Kit', 2, 7600, '2026-12-02', 'Imprimindo', 'Sinal 50% Pago', 'Tema dino', 1),
      ('o2', 'Rafael', '', 'Chaveiro', 10, 10000, '2026-12-05', 'Orçamento', 'Pendente', '', 2)`);
    const before = db.prepare('SELECT * FROM orders ORDER BY position').all();

    new Migrator(MIGRATIONS.slice(0, 5)).migrate(db);

    expect(version(db)).toBe(5);
    expect(db.prepare('SELECT * FROM orders ORDER BY position').all()).toEqual(before);
    db.exec(`INSERT INTO orders (id, client, item, quantity, total_cents, due_date, production_status, payment_status, position)
      VALUES ('o3', 'Paula', 'Vaso', 1, 4500, NULL, 'Orçamento', 'Pendente', 3)`);
    expect(db.prepare("SELECT due_date FROM orders WHERE id = 'o3'").get()).toEqual({ due_date: null });
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'orders' AND name NOT LIKE 'sqlite_%'").all()).toEqual([
      { name: 'idx_orders_due_date' }
    ]);
    expect(tables(db)).not.toContain('orders_new');
  });

  it('cria as clientes a partir dos pedidos e liga cada pedido à sua cliente', () => {
    const db = new DatabaseSync(':memory:');
    new Migrator(MIGRATIONS.slice(0, 5)).migrate(db);
    // position: maior = mais recente.
    db.exec(`INSERT INTO orders (id, client, phone, item, quantity, total_cents, due_date, production_status, payment_status, notes, position) VALUES
      ('o1', 'Mariana Silva',  '11999998888',     'Kit',      1, 1000, '2026-12-01', 'Entregue',   'Pago Total', '', 1),
      ('o2', 'mariana  silva', '',                'Vaso',     1, 2000, NULL,         'Orçamento',  'Pendente',   '', 2),
      ('o3', 'Mariána Silva',  '(11) 99999-8888', 'Chaveiro', 2, 3000, '2026-12-09', 'Imprimindo', 'Pendente',   'x', 3),
      ('o4', 'Ana',            '11977776666',     'Topo',     1, 3200, '2026-12-05', 'Pronto',     'Pendente',   '', 4),
      ('o5', 'Ana',            '21955554444',     'Topo',     1, 3200, '2026-12-06', 'Pronto',     'Pendente',   '', 5),
      ('o6', 'ana',            '',                'Lua',      1, 9000, '2026-12-07', 'Pronto',     'Pendente',   '', 6),
      ('o7', '${'x'.repeat(120)}', 'ligar 9999-8888', 'Vaso', 1, 100, '2026-12-08', 'Pronto',     'Pendente',   '', 7)`);
    const before = db.prepare('SELECT id, item, quantity, total_cents, due_date, production_status, payment_status, notes, position FROM orders ORDER BY position').all();

    new Migrator(MIGRATIONS.slice(0, 6)).migrate(db);

    expect(version(db)).toBe(6);
    const customers = db.prepare('SELECT id, name, phone, address, position FROM customers ORDER BY position').all() as { id: string; name: string; phone: string; address: string }[];
    expect(customers.map(({ name, phone, address }) => ({ name, phone, address }))).toEqual([
      { name: 'Mariána Silva', phone: '11999998888', address: '' },
      { name: 'Ana', phone: '11977776666', address: '' },
      { name: 'Ana', phone: '21955554444', address: '' }, // nome do pedido mais recente com este telefone
      { name: 'x'.repeat(120), phone: '99998888', address: '' }
    ]);
    const nameOf = Object.fromEntries(customers.map((c) => [c.id, `${c.name.slice(0, 13)} ${c.phone}`]));
    const linked = db.prepare('SELECT id, customer_id FROM orders ORDER BY position').all() as { id: string; customer_id: string }[];
    expect(linked.map((o) => [o.id, nameOf[o.customer_id]])).toEqual([
      ['o1', 'Mariána Silva 11999998888'],
      ['o2', 'Mariána Silva 11999998888'],
      ['o3', 'Mariána Silva 11999998888'],
      ['o4', 'Ana 11977776666'],
      ['o5', 'Ana 21955554444'],
      ['o6', 'Ana 21955554444'], // sem telefone: fica com o pedido mais recente da Ana que tem telefone
      ['o7', `${'x'.repeat(13)} 99998888`]
    ]);
    expect(db.prepare('SELECT id, item, quantity, total_cents, due_date, production_status, payment_status, notes, position FROM orders ORDER BY position').all()).toEqual(before);
    expect(db.prepare("SELECT name FROM pragma_table_info('orders')").all().map((c) => (c as { name: string }).name)).not.toContain('client');
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'orders' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()).toEqual([
      { name: 'idx_orders_customer' },
      { name: 'idx_orders_due_date' }
    ]);
    db.exec('PRAGMA foreign_keys = ON');
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(() => db.exec("UPDATE orders SET customer_id = 'nao-existe' WHERE id = 'o1'")).toThrow(/FOREIGN KEY/);
  });

  it('migração 7: cada pedido vira um item e o recebido sai do status antigo do pagamento', () => {
    const db = new DatabaseSync(':memory:');
    new Migrator(MIGRATIONS.slice(0, 6)).migrate(db);
    db.exec(`INSERT INTO customers (id, name, phone, address, position) VALUES ('c1', 'Camila', '11988887777', '', 1)`);
    db.exec(`INSERT INTO orders (id, customer_id, item, quantity, total_cents, due_date, production_status, payment_status, notes, position) VALUES
      ('o1', 'c1', 'Kit Dino', 2, 7600, '2026-12-02', 'Imprimindo', 'Sinal 50% Pago', 'Tema dino', 1),
      ('o2', 'c1', 'Chaveiro', 10, 10001, NULL, 'Orçamento', 'Pendente', '', 2),
      ('o3', 'c1', 'Topo', 1, 3201, '2026-12-01', 'Entregue', 'Pago Total', '', 3),
      ('o4', 'c1', 'Vaso', 1, 999, '2026-12-03', 'Pronto', 'Sinal 50% Pago', '', 4),
      ('o5', 'c1', 'Lua', 1, 5000, '2026-12-04', 'Pronto', 'Desconhecido', '', 5)`);

    new Migrator(MIGRATIONS.slice(0, 7)).migrate(db);

    expect(version(db)).toBe(7);
    expect(db.prepare('SELECT id, customer_id, due_date, production_status, paid_cents, notes, position FROM orders ORDER BY position').all()).toEqual([
      { id: 'o1', customer_id: 'c1', due_date: '2026-12-02', production_status: 'Imprimindo', paid_cents: 3800, notes: 'Tema dino', position: 1 },
      { id: 'o2', customer_id: 'c1', due_date: null, production_status: 'Orçamento', paid_cents: 0, notes: '', position: 2 },
      { id: 'o3', customer_id: 'c1', due_date: '2026-12-01', production_status: 'Entregue', paid_cents: 3201, notes: '', position: 3 },
      { id: 'o4', customer_id: 'c1', due_date: '2026-12-03', production_status: 'Pronto', paid_cents: 500, notes: '', position: 4 },
      { id: 'o5', customer_id: 'c1', due_date: '2026-12-04', production_status: 'Pronto', paid_cents: 0, notes: '', position: 5 }
    ]);
    expect(db.prepare('SELECT order_id, position, product_id, description, quantity, amount_cents, added_on FROM order_items ORDER BY order_id').all()).toEqual([
      { order_id: 'o1', position: 1, product_id: null, description: 'Kit Dino', quantity: 2, amount_cents: 7600, added_on: null },
      { order_id: 'o2', position: 1, product_id: null, description: 'Chaveiro', quantity: 10, amount_cents: 10001, added_on: null },
      { order_id: 'o3', position: 1, product_id: null, description: 'Topo', quantity: 1, amount_cents: 3201, added_on: null },
      { order_id: 'o4', position: 1, product_id: null, description: 'Vaso', quantity: 1, amount_cents: 999, added_on: null },
      { order_id: 'o5', position: 1, product_id: null, description: 'Lua', quantity: 1, amount_cents: 5000, added_on: null }
    ]);
    const columns = db.prepare("SELECT name FROM pragma_table_info('orders')").all().map((c) => (c as { name: string }).name);
    expect(columns).not.toContain('payment_status');
    expect(columns).not.toContain('item');
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%' AND tbl_name IN ('orders', 'order_items') ORDER BY name").all()).toEqual([
      { name: 'idx_order_items_order' },
      { name: 'idx_orders_customer' },
      { name: 'idx_orders_due_date' }
    ]);
    db.exec('PRAGMA foreign_keys = ON');
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    // Itens saem junto com o pedido.
    db.exec("DELETE FROM orders WHERE id = 'o1'");
    expect(db.prepare("SELECT COUNT(*) AS n FROM order_items WHERE order_id = 'o1'").get()).toEqual({ n: 0 });
  });

  it('migração 8: cria as etiquetas sem tocar nos produtos; excluir o produto leva as etiquetas', () => {
    const db = new DatabaseSync(':memory:');
    new Migrator(MIGRATIONS.slice(0, 7)).migrate(db);
    db.exec(`INSERT INTO products (id, name, category, price_cents, image, description, internal_notes, position) VALUES
      ('p1', 'Chaveiro Rena', 'Chaveiros', 1400, '', 'Rena com nome', '20min', 1),
      ('p2', 'Topo de Bolo',  'Decoração', 3200, '', '', '', 2)`);
    const before = db.prepare('SELECT * FROM products ORDER BY position').all();

    new Migrator(MIGRATIONS.slice(0, 8)).migrate(db);

    expect(version(db)).toBe(8);
    expect(db.prepare('SELECT * FROM products ORDER BY position').all()).toEqual(before);
    expect(db.prepare('SELECT COUNT(*) AS n FROM product_tags').get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'product_tags' AND name NOT LIKE 'sqlite_%'").all()).toEqual([
      { name: 'idx_product_tags_key' }
    ]);
    db.exec('PRAGMA foreign_keys = ON');
    db.exec(`INSERT INTO product_tags (product_id, tag, tag_key, position) VALUES ('p1', 'Natal', 'natal', 1), ('p1', 'Lembrancinha', 'lembrancinha', 2)`);
    expect(() => db.exec(`INSERT INTO product_tags (product_id, tag, tag_key, position) VALUES ('p1', 'NATAL', 'natal', 3)`)).toThrow(/UNIQUE/);
    expect(() => db.exec(`INSERT INTO product_tags (product_id, tag, tag_key, position) VALUES ('nao-existe', 'Natal', 'natal', 1)`)).toThrow(/FOREIGN KEY/);
    db.exec("DELETE FROM products WHERE id = 'p1'");
    expect(db.prepare('SELECT COUNT(*) AS n FROM product_tags').get()).toEqual({ n: 0 });
  });

  it('migração 9: cria as seleções sem tocar nos dados; itens saem com a seleção; código único e sem FK para produto ou cliente', () => {
    const db = new DatabaseSync(':memory:');
    new Migrator(MIGRATIONS.slice(0, 8)).migrate(db);
    db.exec(`INSERT INTO products (id, name, category, price_cents, image, description, internal_notes, position) VALUES
      ('p1', 'Chaveiro Rena', 'Chaveiros', 1400, '', 'Rena com nome', '20min', 1)`);
    db.exec(`INSERT INTO product_tags (product_id, tag, tag_key, position) VALUES ('p1', 'Natal', 'natal', 1)`);
    db.exec(`INSERT INTO app_settings (key, value) VALUES ('initialized', 'true')`);
    const before = ['products', 'product_tags', 'app_settings', 'orders', 'customers'].map((t) => db.prepare(`SELECT * FROM ${t}`).all());

    new Migrator(MIGRATIONS.slice(0, 9)).migrate(db);

    expect(version(db)).toBe(9);
    expect(['products', 'product_tags', 'app_settings', 'orders', 'customers'].map((t) => db.prepare(`SELECT * FROM ${t}`).all())).toEqual(before);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name LIKE 'selection%' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()).toEqual([
      { name: 'idx_selection_items_selection' },
      { name: 'idx_selections_list' }
    ]);
    db.exec('PRAGMA foreign_keys = ON');
    db.exec(`INSERT INTO selections (id, code, title, customer_id, valid_until, created_at) VALUES ('s1', 12, 'Natal', 'cliente-apagada', '2026-12-11', '2026-12-04')`);
    db.exec(`INSERT INTO selection_items (id, selection_id, position, product_id, product_name, price_cents) VALUES ('i1', 's1', 1, 'produto-apagado', 'Rena', 1400)`);
    expect(db.prepare("SELECT recipient_name, order_by, pinned FROM selections WHERE id = 's1'").get()).toEqual({ recipient_name: '', order_by: null, pinned: 0 });
    expect(() => db.exec(`INSERT INTO selections (id, code, title, valid_until, created_at) VALUES ('s2', 12, 'Outra', '2026-12-11', '2026-12-04')`)).toThrow(/UNIQUE/);
    expect(() => db.exec(`INSERT INTO selection_items (id, selection_id, position, product_name, price_cents) VALUES ('i2', 'nao-existe', 1, 'x', 1)`)).toThrow(/FOREIGN KEY/);
    db.exec("DELETE FROM selections WHERE id = 's1'");
    expect(db.prepare('SELECT COUNT(*) AS n FROM selection_items').get()).toEqual({ n: 0 });
  });

  it('migração 10: cria a linha do tempo num banco da v1.8.0 com dados, sem tocar neles; o evento sai com o pedido', () => {
    const db = new DatabaseSync(':memory:');
    new Migrator(MIGRATIONS.slice(0, 9)).migrate(db);
    db.exec(`INSERT INTO customers (id, name, phone, address, position) VALUES ('c1', 'Camila', '11988887777', '', 1)`);
    db.exec(`INSERT INTO orders (id, customer_id, due_date, production_status, paid_cents, notes, position) VALUES
      ('o1', 'c1', NULL, 'Orçamento', 0, '', 1), ('o2', 'c1', '2026-12-10', 'Imprimindo', 3800, 'Azul', 2)`);
    db.exec(`INSERT INTO order_items (id, order_id, position, product_id, description, quantity, amount_cents, added_on) VALUES
      ('i1', 'o1', 1, NULL, 'Kit Dino', 2, 7600, '2026-12-01'), ('i2', 'o2', 1, NULL, 'Topo', 1, 3200, NULL)`);
    db.exec(`INSERT INTO selections (id, code, title, valid_until, created_at) VALUES ('s1', 12, 'Natal', '2026-12-11', '2026-12-04')`);
    db.exec(`INSERT INTO app_settings (key, value) VALUES ('atelier.whatsapp', '66996329017')`);
    const tables = ['customers', 'orders', 'order_items', 'selections', 'app_settings'];
    const before = tables.map((t) => db.prepare(`SELECT * FROM ${t}`).all());

    new Migrator(MIGRATIONS.slice(0, 10)).migrate(db);

    expect(version(db)).toBe(10);
    expect(tables.map((t) => db.prepare(`SELECT * FROM ${t}`).all())).toEqual(before);
    expect(db.prepare('SELECT COUNT(*) AS n FROM order_events').get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'order_events' AND name NOT LIKE 'sqlite_%'").all()).toEqual([
      { name: 'idx_order_events_order' }
    ]);
    db.exec('PRAGMA foreign_keys = ON');
    db.exec(`INSERT INTO order_events (id, order_id, at, kind, stage, amount_cents, valid_until) VALUES
      ('e1', 'o1', '2026-12-04T14:20:00', 'whatsapp_opened', 'quote', 5400, '2026-12-11'),
      ('e2', 'o2', '2026-12-04T15:00:00', 'status_changed', 'Imprimindo', NULL, NULL)`);
    expect(() => db.exec(`INSERT INTO order_events (id, order_id, at, kind) VALUES ('e3', 'o1', '2026-12-04T16:00:00', 'enviado')`)).toThrow(/CHECK/);
    expect(() => db.exec(`INSERT INTO order_events (id, order_id, at, kind) VALUES ('e4', 'nao-existe', '2026-12-04T16:00:00', 'approved')`)).toThrow(/FOREIGN KEY/);
    db.exec("DELETE FROM orders WHERE id = 'o1'");
    expect(db.prepare('SELECT id FROM order_events').all()).toEqual([{ id: 'e2' }]);
  });

  describe('migração 11: o nome antigo do app vira o nome do ateliê de quem já usava', () => {
    const profileOf = (db: DatabaseSync) => {
      const row = db.prepare("SELECT value FROM app_settings WHERE key = 'atelier_profile'").get() as { value: string } | undefined;
      return row ? JSON.parse(row.value) : undefined;
    };
    const upTo10 = () => {
      const db = new DatabaseSync(':memory:');
      new Migrator(MIGRATIONS.slice(0, 10)).migrate(db);
      return db;
    };

    it('banco novo (vazio) começa sem nome', () => {
      const db = upTo10();
      new Migrator(MIGRATIONS).migrate(db);
      expect(version(db)).toBe(11);
      expect(profileOf(db)).toBeUndefined();
    });

    it('banco em uso sem Dados do ateliê salvos ganha só o nome', () => {
      for (const seed of [
        "INSERT INTO app_settings (key, value) VALUES ('initialized', 'true')",
        "INSERT INTO cash_transactions (id, date, description, category, type, amount_cents, position) VALUES ('t1', '2026-12-01', 'Filamento', 'Insumos', 'saida', 9000, 1)"
      ]) {
        const db = upTo10();
        db.exec(seed);
        new Migrator(MIGRATIONS).migrate(db);
        expect(profileOf(db)).toEqual({ brandName: LEGACY_BRAND_NAME });
      }
    });

    it('completa os Dados do ateliê salvos sem apagar nada; um nome já salvo fica', () => {
      const saved = { whatsappPhone: '66900000000', quoteValidityDays: 10, pixKeyType: 'email', pixKey: 'meuatelie@gmail.com', pixName: 'ATELIE', pixCity: 'SINOP', depositPercent: 40, signature: 'Ana' };
      const db = upTo10();
      db.prepare("INSERT INTO app_settings (key, value) VALUES ('atelier_profile', ?)").run(JSON.stringify(saved));
      new Migrator(MIGRATIONS).migrate(db);
      expect(profileOf(db)).toEqual({ ...saved, brandName: LEGACY_BRAND_NAME });

      const named = upTo10();
      named.prepare("INSERT INTO app_settings (key, value) VALUES ('atelier_profile', ?)").run(JSON.stringify({ ...saved, brandName: '' }));
      new Migrator(MIGRATIONS).migrate(named);
      expect(profileOf(named)).toEqual({ ...saved, brandName: '' });
    });

    it('um JSON fora do formato fica como está (o app já o lê como o padrão)', () => {
      const db = upTo10();
      db.exec("INSERT INTO app_settings (key, value) VALUES ('atelier_profile', 'não é json')");
      new Migrator(MIGRATIONS).migrate(db);
      expect(db.prepare("SELECT value FROM app_settings WHERE key = 'atelier_profile'").get()).toEqual({ value: 'não é json' });
    });
  });

  it('migração 6 em banco sem pedidos só cria a tabela de clientes', () => {
    const db = new DatabaseSync(':memory:');
    new Migrator(MIGRATIONS).migrate(db);
    expect(db.prepare('SELECT COUNT(*) AS n FROM customers').get()).toEqual({ n: 0 });
  });

  it('grava as categorias padrão e cadastra as que já estavam nos lançamentos', () => {
    const db = new DatabaseSync(':memory:');
    new Migrator(MIGRATIONS.slice(0, 2)).migrate(db);
    db.exec(`INSERT INTO cash_transactions (id, type, category, description, amount_cents, date, position) VALUES
      ('t1', 'saida',   'Filamento PLA/PETG', 'Rolo',    10890, '2026-11-27', 1),
      ('t2', 'saida',   'Frete',              'Sedex',    2290, '2026-11-28', 2),
      ('t3', 'saida',   'frete',              'PAC',      1890, '2026-11-29', 3),
      ('t4', 'entrada', 'Venda de Peça / Kit', 'Rótulo', 3800, '2026-11-30', 4),
      ('t5', 'entrada', 'Frete',              'Repasse',  2290, '2026-12-01', 5)`);
    new Migrator(MIGRATIONS).migrate(db);

    const rows = db.prepare('SELECT type, name, label, is_default FROM cash_categories ORDER BY position').all();
    expect(rows).toEqual([
      { type: 'entrada', name: 'Venda de Peça', label: 'Venda de Peça / Kit', is_default: 1 },
      { type: 'entrada', name: 'Sinal / Encomenda', label: 'Sinal / Encomenda', is_default: 1 },
      { type: 'entrada', name: 'Outras Entradas', label: 'Outras Entradas', is_default: 1 },
      { type: 'saida', name: 'Filamento PLA/PETG', label: 'Filamento PLA/PETG', is_default: 1 },
      { type: 'saida', name: 'Peças & Manutenção', label: 'Peças & Manutenção (Bico / Placa PEI)', is_default: 1 },
      { type: 'saida', name: 'Argolas/Embalagens/Insumos', label: 'Argolas / Embalagens / Insumos', is_default: 1 },
      { type: 'saida', name: 'Energia/Outros', label: 'Energia / Outros', is_default: 1 },
      { type: 'saida', name: expect.stringMatching(/^frete$/i), label: expect.stringMatching(/^frete$/i), is_default: 0 },
      { type: 'entrada', name: 'Frete', label: 'Frete', is_default: 0 }
    ]);
  });

  it('grava as categorias de produtos padrão e cadastra as que os produtos já usavam', () => {
    const db = new DatabaseSync(':memory:');
    new Migrator(MIGRATIONS.slice(0, 3)).migrate(db);
    db.exec(`INSERT INTO products (id, name, category, price_cents, position) VALUES
      ('p1', 'Chaveiro',   'Chaveiros',  1200, 1),
      ('p2', 'Pião',       'Brinquedos', 1500, 2),
      ('p3', 'Ioiô',       'brinquedos', 1500, 3),
      ('p4', 'Vaso',       'decoração',  4590, 4)`);
    new Migrator(MIGRATIONS).migrate(db);

    expect(db.prepare('SELECT name, is_default FROM product_categories ORDER BY position').all()).toEqual([
      { name: 'Chaveiros', is_default: 1 },
      { name: 'Kits', is_default: 1 },
      { name: 'Decoração', is_default: 1 },
      { name: 'Utilidades', is_default: 1 },
      { name: expect.stringMatching(/^brinquedos$/i), is_default: 0 }
    ]);
  });

  it('não faz nada (nem cópia) quando o banco já está atualizado', () => {
    const file = join(dir, 'maker-catalog.db');
    SqliteDatabase.open(file, { backupDir: join(dir, 'backups') }).close();
    const again = SqliteDatabase.open(file, { backupDir: join(dir, 'backups') });
    expect(again.migrationReport).toEqual({ from: MIGRATIONS.length, to: MIGRATIONS.length, applied: [] });
    again.close();
    expect(readdirSync(dir)).not.toContain('backups');
  });

  it('desfaz a migração que falhou e mantém o banco na versão anterior', () => {
    const file = join(dir, 'maker-catalog.db');
    createV1Database(file);
    const broken: Migration = {
      version: 2,
      name: 'broken',
      up(db) {
        db.exec('ALTER TABLE products ADD COLUMN stock INTEGER');
        db.exec('INSERT INTO tabela_inexistente VALUES (1)');
      }
    };

    const db = new DatabaseSync(file);
    let failure: unknown;
    try {
      new Migrator([MIGRATIONS[0]!, broken]).migrate(db, { backupDir: join(dir, 'backups') });
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(MigrationFailedError);
    expect((failure as MigrationFailedError).message).toContain('migração 2 (broken)');
    expect((failure as MigrationFailedError).backupPath).toMatch(/pre-migration-.*-v1\.db$/);
    expect(version(db)).toBe(1);
    const columns = (db.prepare("SELECT name FROM pragma_table_info('products')").all() as { name: string }[]).map((c) => c.name);
    expect(columns).not.toContain('stock');
    expect(db.prepare('SELECT COUNT(*) AS n FROM products').get()).toEqual({ n: 1 });
    db.close();
  });

  it('aplica em ordem as migrações que já passaram e para na que falhou', () => {
    const db = new DatabaseSync(':memory:');
    const failing: Migration = { version: 3, name: 'failing', up: () => { throw new Error('boom'); } };
    expect(() => new Migrator([...MIGRATIONS.slice(0, 2), failing]).migrate(db)).toThrow(MigrationFailedError);
    expect(version(db)).toBe(2);
    expect(tables(db)).toContain('schema_migrations');
  });

  it('recusa abrir um banco gravado por uma versão mais nova do app', () => {
    const file = join(dir, 'maker-catalog.db');
    const future = new DatabaseSync(file);
    future.exec(`PRAGMA user_version = ${MIGRATIONS.length + 1}`);
    future.close();

    expect(() => SqliteDatabase.open(file)).toThrow(DatabaseNewerThanAppError);
    const db = new DatabaseSync(file);
    expect(version(db)).toBe(MIGRATIONS.length + 1); // intocado
    db.close();
  });

  it('confere as chaves estrangeiras antes de confirmar a migração', () => {
    const db = new DatabaseSync(':memory:');
    const withFk: Migration = {
      version: 1,
      name: 'with_fk',
      up(d) {
        d.exec('CREATE TABLE parent (id INTEGER PRIMARY KEY)');
        d.exec('CREATE TABLE child (id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES parent (id))');
        d.exec('INSERT INTO child VALUES (1, 999)');
      }
    };
    expect(() => new Migrator([withFk]).migrate(db)).toThrow(/referência\(s\) inválida/);
    expect(tables(db)).toEqual([]);
  });

  it('mantém só as últimas cópias de segurança', () => {
    const backups = join(dir, 'backups');
    for (let day = 1; day <= 7; day++) {
      const file = join(dir, `db${day}.db`);
      createV1Database(file);
      SqliteDatabase.open(file, { backupDir: backups, keepBackups: 3, now: at(`2026-11-0${day}T08:00:00.000Z`) }).close();
    }
    expect(readdirSync(backups)).toEqual([
      'pre-migration-2026-11-05T08-00-00-000Z-v1.db',
      'pre-migration-2026-11-06T08-00-00-000Z-v1.db',
      'pre-migration-2026-11-07T08-00-00-000Z-v1.db'
    ]);
  });
});

describe('Abertura do banco', () => {
  it('detecta um arquivo danificado e não o altera', () => {
    const file = join(dir, 'maker-catalog.db');
    writeFileSync(file, 'isto não é um banco SQLite'.repeat(200));
    expect(() => SqliteDatabase.open(file)).toThrow();
  });

  it('detecta corrupção interna com o quick_check', () => {
    const file = join(dir, 'maker-catalog.db');
    createV1Database(file);
    const db = new DatabaseSync(file);
    db.exec('PRAGMA journal_mode = DELETE');
    const insert = db.prepare(`INSERT INTO orders VALUES (?, 'Cliente', '', 'Peça', 1, 100, '2026-01-01', 'a', 'b', ?, ?)`);
    // Numa transação só: 400 COMMITs com journal DELETE (um fsync cada) estouravam o tempo do teste no Windows.
    db.exec('BEGIN');
    for (let i = 0; i < 400; i++) insert.run(`o${i}`, 'x'.repeat(200), i);
    db.exec('COMMIT');
    const pageSize = (db.prepare('PRAGMA page_size').get() as { page_size: number }).page_size;
    const { rootpage } = db.prepare("SELECT rootpage FROM sqlite_master WHERE name = 'idx_orders_due_date'").get() as { rootpage: number };
    db.close();

    // Estraga a página raiz de um índice, mantendo o cabeçalho do arquivo e da página.
    const bytes = readFileSync(file);
    bytes.fill(0xff, (rootpage - 1) * pageSize + 12, rootpage * pageSize);
    writeFileSync(file, bytes);

    expect(() => SqliteDatabase.open(file)).toThrow(DatabaseCorruptedError);
  });
});
