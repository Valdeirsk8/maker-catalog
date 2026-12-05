import { existsSync, readdirSync, renameSync, rmdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** Nome do app nas pastas do Windows (AppData e Documentos). */
export const APP_FOLDER = 'Maker Catalog';
/** Arquivo do banco dentro da pasta de dados. */
export const DB_FILE = 'maker-catalog.db';

/**
 * Exceção documentada à remoção da marca antiga: até a versão 1.10.0 o app se chamava
 * "nessadaia Maker 3D". Estes nomes existem só para achar e mudar de lugar, sem perder nada,
 * as pastas e o banco que já estão no computador de quem atualiza.
 */
export const LEGACY_APP_FOLDER = 'nessadaia Maker 3D';
export const LEGACY_DB_FILE = 'nessadaia.db';

export interface Resolved {
  /** A pasta ou o arquivo escolhido. */
  path: string;
  /** O que foi feito (ou por que não), para registrar no log depois que ele existir. */
  notes: string[];
}

const hasDb = (dir: string) => existsSync(join(dir, DB_FILE)) || existsSync(join(dir, LEGACY_DB_FILE));
const isEmptyDir = (dir: string) => readdirSync(dir).length === 0;
const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Escolhe a pasta dos dados. Se só a pasta antiga tem banco, renomeia ela inteira
 * (com os backups e o WAL juntos) para a nova; se não der, continua usando a antiga.
 * Roda antes da trava de instância única (que fica dentro da pasta) e do logger: não abre
 * o banco nem escreve no log.
 */
export function resolveDataDir(newDir: string, legacyDir: string): Resolved {
  const notes: string[] = [];
  return { path: pickDataDir(newDir, legacyDir, notes), notes };
}

function pickDataDir(newDir: string, legacyDir: string, notes: string[]): string {
  if (hasDb(newDir) || !hasDb(legacyDir)) return newDir;
  try {
    // No Windows o rename falha se o destino existe, mesmo vazio.
    if (existsSync(newDir) && isEmptyDir(newDir)) rmdirSync(newDir);
    renameSync(legacyDir, newDir);
    notes.push(`Pasta de dados movida de "${legacyDir}" para "${newDir}".`);
    return newDir;
  } catch (error) {
    // Duas instâncias abertas juntas: a outra pode ter acabado de mover.
    if (hasDb(newDir)) return newDir;
    notes.push(`Não foi possível mover a pasta de dados antiga (${reason(error)}); os dados continuam em "${legacyDir}".`);
    return legacyDir;
  }
}

/**
 * O banco antigo (`nessadaia.db`) vira `maker-catalog.db`. Só depois da trava de instância
 * única: abre o banco antigo e grava o WAL no arquivo principal, porque renomear só o `.db`
 * com um `-wal` pendente perderia as últimas alterações. Qualquer falha mantém o nome
 * antigo, sem tocar nos dados (um banco danificado é explicado depois, ao abrir).
 */
export function resolveDbFile(dir: string): Resolved {
  const current = join(dir, DB_FILE);
  const legacy = join(dir, LEGACY_DB_FILE);
  if (existsSync(current) || !existsSync(legacy)) return { path: current, notes: [] };
  try {
    const db = new DatabaseSync(legacy);
    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } finally {
      db.close();
    }
    if (existsSync(`${legacy}-wal`)) throw new Error('o WAL não foi gravado no banco');
    if (existsSync(`${legacy}-journal`)) throw new Error('há uma transação pendente no banco');
    rmSync(`${legacy}-shm`, { force: true });
    renameSync(legacy, current);
    return { path: current, notes: [`Banco renomeado de "${LEGACY_DB_FILE}" para "${DB_FILE}".`] };
  } catch (error) {
    return { path: legacy, notes: [`Banco mantido como "${LEGACY_DB_FILE}" (${reason(error)}).`] };
  }
}

/**
 * Pasta do app em Documentos (onde ficam as Seleções). Renomeia a pasta antiga inteira quando
 * a nova não existe (ou existe vazia); se não der (um PDF aberto, por exemplo), continua
 * usando a antiga. Com as duas em uso, fica a nova.
 */
export function resolveDocumentsFolder(documents: string): Resolved {
  const current = join(documents, APP_FOLDER);
  const legacy = join(documents, LEGACY_APP_FOLDER);
  if (!existsSync(legacy) || (existsSync(current) && !isEmptyDir(current))) return { path: current, notes: [] };
  try {
    if (existsSync(current)) rmdirSync(current);
    renameSync(legacy, current);
    return { path: current, notes: [`Pasta das seleções movida de "${legacy}" para "${current}".`] };
  } catch (error) {
    if (existsSync(current) && !isEmptyDir(current)) return { path: current, notes: [] };
    return { path: legacy, notes: [`Não foi possível mover a pasta das seleções antiga (${reason(error)}); ela continua em "${legacy}".`] };
  }
}
