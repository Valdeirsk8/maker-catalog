import type { Migration } from './Migration';
import { initialSchema } from './0001_initial_schema';
import { migrationHistory } from './0002_migration_history';

/**
 * Todas as migrações, em ordem. Para mudar o esquema: crie
 * `000N_descricao.ts` com a próxima versão e acrescente-a no FIM da lista.
 */
export const MIGRATIONS: readonly Migration[] = [initialSchema, migrationHistory];

export type { Migration } from './Migration';
