import type { Migration } from './Migration';

/**
 * Histórico das migrações aplicadas (versão, nome e quando), para diagnóstico.
 * A fonte da verdade da versão continua sendo `PRAGMA user_version`.
 * Bancos criados pela 1.0.0 não têm a data da migração 1: fica NULL.
 */
export const migrationHistory: Migration = {
  version: 2,
  name: 'migration_history',
  up(db) {
    db.exec(`
  CREATE TABLE schema_migrations (
    version    INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    applied_at TEXT
  );
  INSERT INTO schema_migrations (version, name, applied_at) VALUES (1, 'initial_schema', NULL);
  `);
  }
};
