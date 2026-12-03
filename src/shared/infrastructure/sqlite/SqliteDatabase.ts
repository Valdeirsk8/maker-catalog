import { DatabaseSync } from 'node:sqlite';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { MIGRATIONS } from './migrations';
import { Migrator, type MigrationOptions, type MigrationReport } from './Migrator';

export type SqlValue = string | number | null;

/** O arquivo do banco não passou na verificação de integridade do SQLite. */
export class DatabaseCorruptedError extends Error {
  constructor(readonly details: string) {
    super(`O banco de dados está danificado: ${details}`);
    this.name = 'DatabaseCorruptedError';
  }
}

export type OpenOptions = Pick<MigrationOptions, 'backupDir' | 'keepBackups' | 'now' | 'log'>;

/**
 * Adaptador fino sobre o SQLite embutido no Node/Electron (`node:sqlite`).
 * Não exige módulo nativo, então funciona igual em testes e no app empacotado.
 */
export class SqliteDatabase implements UnitOfWork {
  private depth = 0;

  private constructor(
    private readonly db: DatabaseSync,
    readonly migrationReport: MigrationReport
  ) {}

  /**
   * Abre (ou cria) o banco, confere a integridade e aplica as migrações pendentes.
   * Use ':memory:' em testes.
   */
  static open(filePath: string, options: OpenOptions = {}): SqliteDatabase {
    const db = new DatabaseSync(filePath);
    try {
      if (filePath !== ':memory:') {
        db.exec('PRAGMA journal_mode = WAL');
        db.exec('PRAGMA synchronous = NORMAL'); // seguro com WAL e bem mais rápido
        db.exec('PRAGMA busy_timeout = 5000');
        assertIntegrity(db);
      }
      const report = new Migrator(MIGRATIONS).migrate(db, options);
      db.exec('PRAGMA foreign_keys = ON');
      return new SqliteDatabase(db, report);
    } catch (error) {
      db.close();
      throw error;
    }
  }

  /** Versão do esquema que este app sabe usar (a da última migração). */
  static get latestSchemaVersion(): number {
    return MIGRATIONS.length;
  }

  get schemaVersion(): number {
    return Migrator.currentVersion(this.db);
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

  /** Fecha o banco. `PRAGMA optimize` ao fechar é a recomendação do SQLite para manter as estatísticas em dia. */
  close(): void {
    if (!this.db.isOpen) return;
    try {
      this.db.exec('PRAGMA optimize');
    } finally {
      this.db.close();
    }
  }
}

function assertIntegrity(db: DatabaseSync): void {
  const rows = db.prepare('PRAGMA quick_check').all() as { quick_check: string }[];
  const problems = rows.map((r) => r.quick_check).filter((r) => r !== 'ok');
  if (problems.length > 0) throw new DatabaseCorruptedError(problems.slice(0, 3).join('; '));
}
