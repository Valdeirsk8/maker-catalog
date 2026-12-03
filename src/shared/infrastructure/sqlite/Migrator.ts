import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Migration } from './migrations/Migration';

/** O banco foi gravado por uma versão mais nova do app (ex.: voltou-se a um instalador antigo). */
export class DatabaseNewerThanAppError extends Error {
  constructor(
    readonly databaseVersion: number,
    readonly supportedVersion: number
  ) {
    super(`O banco está na versão ${databaseVersion}, mas este app só conhece até a versão ${supportedVersion}.`);
    this.name = 'DatabaseNewerThanAppError';
  }
}

/** Uma migração falhou; a transação dela foi desfeita e o banco ficou como estava antes dela. */
export class MigrationFailedError extends Error {
  constructor(
    readonly migration: Pick<Migration, 'version' | 'name'>,
    cause: unknown,
    readonly backupPath: string | undefined
  ) {
    super(`Falha na migração ${migration.version} (${migration.name}): ${cause instanceof Error ? cause.message : String(cause)}`, {
      cause
    });
    this.name = 'MigrationFailedError';
  }
}

export interface MigrationOptions {
  /** Pasta das cópias de segurança feitas antes de migrar um banco existente. Sem ela, não há cópia. */
  backupDir?: string;
  /** Quantas cópias de segurança manter (as mais antigas são apagadas). Padrão: 5. */
  keepBackups?: number;
  now?: () => Date;
  log?: (message: string) => void;
}

export interface MigrationReport {
  from: number;
  to: number;
  applied: string[];
  backupPath?: string;
}

const BACKUP_PREFIX = 'pre-migration-';

/**
 * Aplica as migrações pendentes ao abrir o banco.
 *  - versão atual em `PRAGMA user_version` (gravada na mesma transação da migração);
 *  - uma transação por migração: se falhar, nada dela fica pela metade;
 *  - cópia de segurança (`VACUUM INTO`) antes de migrar um banco que já tem dados;
 *  - recusa abrir um banco mais novo que o app, em vez de corrompê-lo;
 *  - chaves estrangeiras desligadas durante a migração e conferidas antes do COMMIT,
 *    como recomenda o SQLite para recriar tabelas.
 */
export class Migrator {
  readonly latestVersion: number;

  constructor(private readonly migrations: readonly Migration[]) {
    Migrator.validate(migrations);
    this.latestVersion = migrations.length;
  }

  /** A lista precisa ser 1, 2, 3… sem buracos nem nomes repetidos. */
  static validate(migrations: readonly Migration[]): void {
    const names = new Set<string>();
    migrations.forEach((migration, index) => {
      if (migration.version !== index + 1) {
        throw new Error(`Migração fora de ordem: esperada a versão ${index + 1}, encontrada ${migration.version} (${migration.name}).`);
      }
      if (!/^[a-z0-9_]+$/.test(migration.name)) throw new Error(`Nome de migração inválido: "${migration.name}".`);
      if (names.has(migration.name)) throw new Error(`Nome de migração repetido: "${migration.name}".`);
      names.add(migration.name);
    });
  }

  static currentVersion(db: DatabaseSync): number {
    return (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  }

  migrate(db: DatabaseSync, options: MigrationOptions = {}): MigrationReport {
    const now = options.now ?? (() => new Date());
    const log = options.log ?? (() => undefined);
    const from = Migrator.currentVersion(db);

    if (from > this.latestVersion) throw new DatabaseNewerThanAppError(from, this.latestVersion);
    const pending = this.migrations.slice(from);
    if (pending.length === 0) return { from, to: from, applied: [] };

    // Banco novo (versão 0) não tem o que salvar; um banco existente ganha uma cópia antes.
    const backupPath = from > 0 && options.backupDir ? backup(db, options.backupDir, from, now(), options.keepBackups ?? 5) : undefined;
    if (backupPath) log(`Cópia de segurança antes da migração: ${backupPath}`);

    const applied: string[] = [];
    db.exec('PRAGMA foreign_keys = OFF');
    try {
      for (const migration of pending) {
        db.exec('BEGIN IMMEDIATE');
        try {
          migration.up(db);
          assertForeignKeys(db);
          applied.push(`${migration.version}_${migration.name}`);
          recordHistory(db, this.migrations.slice(0, migration.version), from, now());
          db.exec(`PRAGMA user_version = ${migration.version}`);
          db.exec('COMMIT');
          log(`Migração ${migration.version} (${migration.name}) aplicada.`);
        } catch (error) {
          db.exec('ROLLBACK');
          throw new MigrationFailedError(migration, error, backupPath);
        }
      }
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
    return { from, to: this.latestVersion, applied, backupPath };
  }
}

function assertForeignKeys(db: DatabaseSync): void {
  const problems = db.prepare('PRAGMA foreign_key_check').all();
  if (problems.length > 0) throw new Error(`${problems.length} referência(s) inválida(s) após a migração.`);
}

/** Registra no histórico (se a tabela já existe) as migrações aplicadas nesta abertura. */
function recordHistory(db: DatabaseSync, upToCurrent: readonly Migration[], from: number, at: Date): void {
  const exists = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'").get();
  if (!exists) return;
  const insert = db.prepare('INSERT OR REPLACE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)');
  for (const migration of upToCurrent.slice(from)) insert.run(migration.version, migration.name, at.toISOString());
}

/** Copia o banco inteiro e consistente (inclui o WAL e o user_version) e mantém só as últimas `keep` cópias. */
function backup(db: DatabaseSync, dir: string, fromVersion: number, at: Date, keep: number): string {
  mkdirSync(dir, { recursive: true });
  const stamp = at.toISOString().replace(/[:.]/g, '-');
  const target = join(dir, `${BACKUP_PREFIX}${stamp}-v${fromVersion}.db`);
  db.prepare('VACUUM INTO ?').run(target);

  const old = readdirSync(dir)
    .filter((name) => name.startsWith(BACKUP_PREFIX) && name.endsWith('.db'))
    .sort()
    .reverse()
    .slice(keep);
  for (const name of old) rmSync(join(dir, name), { force: true });
  return target;
}
