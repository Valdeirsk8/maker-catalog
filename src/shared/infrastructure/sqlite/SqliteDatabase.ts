import { DatabaseSync } from 'node:sqlite';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { MIGRATIONS } from './migrations';

export type SqlValue = string | number | null;

/**
 * Adaptador fino sobre o SQLite embutido no Node/Electron (`node:sqlite`).
 * Não exige módulo nativo, então funciona igual em testes e no app empacotado.
 */
export class SqliteDatabase implements UnitOfWork {
  private depth = 0;

  private constructor(private readonly db: DatabaseSync) {}

  /** Abre (ou cria) o banco e aplica as migrações pendentes. Use ':memory:' em testes. */
  static open(filePath: string): SqliteDatabase {
    const db = new DatabaseSync(filePath);
    if (filePath !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA foreign_keys = ON;');
    const database = new SqliteDatabase(db);
    database.migrate();
    return database;
  }

  get schemaVersion(): number {
    const row = this.db.prepare('PRAGMA user_version').get() as { user_version: number };
    return row.user_version;
  }

  private migrate(): void {
    const current = this.schemaVersion;
    for (let version = current; version < MIGRATIONS.length; version++) {
      this.run(() => {
        this.db.exec(MIGRATIONS[version]!);
        this.db.exec(`PRAGMA user_version = ${version + 1}`);
      });
    }
  }

  all<T>(sql: string, ...params: SqlValue[]): T[] {
    return this.db.prepare(sql).all(...params) as T[];
  }

  get<T>(sql: string, ...params: SqlValue[]): T | undefined {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }

  execute(sql: string, ...params: SqlValue[]): void {
    this.db.prepare(sql).run(...params);
  }

  /** Executa o bloco dentro de uma transação. Chamadas aninhadas usam SAVEPOINT. */
  run<T>(work: () => T): T {
    const savepoint = `sp_${this.depth}`;
    this.db.exec(this.depth === 0 ? 'BEGIN' : `SAVEPOINT ${savepoint}`);
    this.depth += 1;
    try {
      const result = work();
      this.depth -= 1;
      this.db.exec(this.depth === 0 ? 'COMMIT' : `RELEASE ${savepoint}`);
      return result;
    } catch (error) {
      this.depth -= 1;
      this.db.exec(this.depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${savepoint}; RELEASE ${savepoint}`);
      throw error;
    }
  }

  close(): void {
    this.db.close();
  }
}
