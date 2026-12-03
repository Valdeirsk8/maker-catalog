import type { DatabaseSync } from 'node:sqlite';

/**
 * Uma migração do esquema do banco. Regras:
 *  - `version` é sequencial (1, 2, 3…) e nunca é reaproveitada;
 *  - uma migração já publicada NUNCA é alterada: corrija com uma nova migração;
 *  - `up` roda dentro de uma transação aberta pelo Migrator (não abra outra
 *    e não use VACUUM nem PRAGMA foreign_keys aqui);
 *  - só "para frente": para voltar atrás, restaure a cópia de segurança
 *    feita automaticamente antes da migração.
 */
export interface Migration {
  readonly version: number;
  /** Identificador curto em snake_case, gravado no histórico `schema_migrations`. */
  readonly name: string;
  up(db: DatabaseSync): void;
}
