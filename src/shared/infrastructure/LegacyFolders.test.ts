import { copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, closeSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { APP_FOLDER, DB_FILE, LEGACY_APP_FOLDER, LEGACY_DB_FILE, resolveDataDir, resolveDbFile, resolveDocumentsFolder } from './LegacyFolders';

let root: string;
let appData: string;
let newDir: string;
let legacyDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'maker-catalog-legacy-'));
  appData = join(root, 'Roaming');
  mkdirSync(appData);
  newDir = join(appData, APP_FOLDER);
  legacyDir = join(appData, LEGACY_APP_FOLDER);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Um banco com uma linha, fechado normalmente. */
function createDb(file: string, name = 'Chaveiro'): void {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; CREATE TABLE products (name TEXT)');
  db.prepare('INSERT INTO products (name) VALUES (?)').run(name);
  db.close();
}

const names = (file: string) => {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return (db.prepare('SELECT name FROM products ORDER BY rowid').all() as { name: string }[]).map((r) => r.name);
  } finally {
    db.close();
  }
};

describe('resolveDataDir', () => {
  it('app novo (nenhuma pasta): usa a pasta nova, sem mexer em nada', () => {
    expect(resolveDataDir(newDir, legacyDir)).toEqual({ path: newDir, notes: [] });
    expect(existsSync(newDir)).toBe(false);
  });

  it('quem atualiza: move a pasta antiga inteira (banco, backups e logs) para a nova', () => {
    mkdirSync(join(legacyDir, 'backups'), { recursive: true });
    createDb(join(legacyDir, LEGACY_DB_FILE));
    writeFileSync(join(legacyDir, 'backups', 'pre-migration-v9.db'), 'copia');
    const result = resolveDataDir(newDir, legacyDir);
    expect(result.path).toBe(newDir);
    expect(result.notes).toEqual([expect.stringContaining('Pasta de dados movida')]);
    expect(existsSync(legacyDir)).toBe(false);
    expect(readdirSync(newDir).sort()).toEqual(['backups', LEGACY_DB_FILE]);
    expect(names(join(newDir, LEGACY_DB_FILE))).toEqual(['Chaveiro']);
  });

  it('a pasta nova vazia (criada antes por outro motivo) não impede a mudança', () => {
    mkdirSync(legacyDir);
    createDb(join(legacyDir, LEGACY_DB_FILE));
    mkdirSync(newDir);
    expect(resolveDataDir(newDir, legacyDir).path).toBe(newDir);
    expect(names(join(newDir, LEGACY_DB_FILE))).toEqual(['Chaveiro']);
  });

  it('se não der para mover (pasta nova com outros arquivos), continua usando a antiga sem tocar em nada', () => {
    mkdirSync(legacyDir);
    createDb(join(legacyDir, LEGACY_DB_FILE));
    mkdirSync(newDir);
    writeFileSync(join(newDir, 'outro.txt'), 'x');
    const result = resolveDataDir(newDir, legacyDir);
    expect(result.path).toBe(legacyDir);
    expect(result.notes).toEqual([expect.stringContaining('continuam em')]);
    expect(names(join(legacyDir, LEGACY_DB_FILE))).toEqual(['Chaveiro']);
  });

  it.runIf(process.platform === 'win32')('com um arquivo aberto na pasta antiga (Windows), continua usando a antiga', () => {
    mkdirSync(legacyDir);
    createDb(join(legacyDir, LEGACY_DB_FILE));
    const open = new DatabaseSync(join(legacyDir, LEGACY_DB_FILE));
    open.exec('SELECT 1');
    try {
      expect(resolveDataDir(newDir, legacyDir).path).toBe(legacyDir);
    } finally {
      open.close();
    }
  });

  it('a pasta antiga com o banco já renomeado (numa abertura em que ela não pôde ser movida) também é movida', () => {
    mkdirSync(legacyDir);
    createDb(join(legacyDir, DB_FILE));
    expect(resolveDataDir(newDir, legacyDir).path).toBe(newDir);
    expect(names(join(newDir, DB_FILE))).toEqual(['Chaveiro']);
  });

  it('a pasta nova já com banco é sempre a escolhida (a antiga, se ainda existir, fica como está)', () => {
    mkdirSync(newDir);
    createDb(join(newDir, DB_FILE), 'Novo');
    mkdirSync(legacyDir);
    createDb(join(legacyDir, LEGACY_DB_FILE), 'Antigo');
    expect(resolveDataDir(newDir, legacyDir)).toEqual({ path: newDir, notes: [] });
    expect(existsSync(join(legacyDir, LEGACY_DB_FILE))).toBe(true);
  });
});

describe('resolveDbFile', () => {
  it('sem banco ou com o banco novo: o arquivo novo', () => {
    mkdirSync(newDir);
    expect(resolveDbFile(newDir)).toEqual({ path: join(newDir, DB_FILE), notes: [] });
    createDb(join(newDir, DB_FILE));
    createDb(join(newDir, LEGACY_DB_FILE), 'Antigo');
    expect(resolveDbFile(newDir)).toEqual({ path: join(newDir, DB_FILE), notes: [] });
  });

  it('renomeia o banco antigo sem perder o que ainda estava só no WAL (app fechado de repente)', () => {
    // Um banco com alterações ainda no -wal: copiado com a conexão aberta, como depois de uma queda de energia.
    const live = join(root, 'live.db');
    const db = new DatabaseSync(live);
    db.exec('PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0; CREATE TABLE products (name TEXT)');
    db.exec("INSERT INTO products (name) VALUES ('Chaveiro'), ('Vaso')");
    mkdirSync(newDir);
    const legacy = join(newDir, LEGACY_DB_FILE);
    for (const suffix of ['', '-wal', '-shm']) copyFileSync(`${live}${suffix}`, `${legacy}${suffix}`);
    db.close();
    // Sem o WAL, o arquivo principal ainda não tem os produtos: renomear só ele perderia os dados.
    const mainOnly = join(root, 'main-only.db');
    copyFileSync(legacy, mainOnly);
    expect(() => names(mainOnly)).toThrow();

    const result = resolveDbFile(newDir);
    expect(result).toEqual({ path: join(newDir, DB_FILE), notes: [expect.stringContaining('Banco renomeado')] });
    expect(readdirSync(newDir)).toEqual([DB_FILE]);
    expect(names(join(newDir, DB_FILE))).toEqual(['Chaveiro', 'Vaso']);
  });

  it('com outra conexão aberta no banco antigo (o WAL continua), não renomeia e usa o nome antigo', () => {
    mkdirSync(newDir);
    const legacy = join(newDir, LEGACY_DB_FILE);
    createDb(legacy);
    const other = new DatabaseSync(legacy);
    other.exec("INSERT INTO products (name) VALUES ('Vaso')");
    try {
      const result = resolveDbFile(newDir);
      expect(result.path).toBe(legacy);
      expect(result.notes).toEqual([expect.stringContaining('Banco mantido')]);
      expect(existsSync(join(newDir, DB_FILE))).toBe(false);
    } finally {
      other.close();
    }
    expect(names(legacy)).toEqual(['Chaveiro', 'Vaso']);
  });

  it('banco antigo danificado: mantém o nome antigo, sem tocar no arquivo (o erro é explicado ao abrir)', () => {
    mkdirSync(newDir);
    writeFileSync(join(newDir, LEGACY_DB_FILE), 'isto não é um banco SQLite, só texto qualquer com tamanho suficiente');
    const result = resolveDbFile(newDir);
    expect(result.path).toBe(join(newDir, LEGACY_DB_FILE));
    expect(result.notes).toEqual([expect.stringContaining('Banco mantido')]);
    expect(readdirSync(newDir)).toEqual([LEGACY_DB_FILE]);
  });
});

describe('resolveDocumentsFolder', () => {
  let documents: string;
  beforeEach(() => {
    documents = join(root, 'Documentos');
  });
  const legacySelections = () => join(documents, LEGACY_APP_FOLDER, 'Seleções');

  it('move a pasta antiga das Seleções para a nova; sem pasta antiga, usa a nova', () => {
    mkdirSync(legacySelections(), { recursive: true });
    writeFileSync(join(legacySelections(), 'Natal - L1.pdf'), 'pdf');
    const moved = resolveDocumentsFolder(documents);
    expect(moved).toEqual({ path: join(documents, APP_FOLDER), notes: [expect.stringContaining('Pasta das seleções movida')] });
    expect(existsSync(join(documents, APP_FOLDER, 'Seleções', 'Natal - L1.pdf'))).toBe(true);
    expect(existsSync(join(documents, LEGACY_APP_FOLDER))).toBe(false);
    // De novo: nada a mover.
    expect(resolveDocumentsFolder(documents)).toEqual({ path: join(documents, APP_FOLDER), notes: [] });
  });

  it('a pasta nova vazia não impede a mudança', () => {
    mkdirSync(legacySelections(), { recursive: true });
    mkdirSync(join(documents, APP_FOLDER));
    expect(resolveDocumentsFolder(documents).path).toBe(join(documents, APP_FOLDER));
    expect(existsSync(join(documents, APP_FOLDER, 'Seleções'))).toBe(true);
  });

  it('se as duas estão em uso, fica a nova (a antiga não é apagada)', () => {
    mkdirSync(legacySelections(), { recursive: true });
    mkdirSync(join(documents, APP_FOLDER, 'Seleções'), { recursive: true });
    expect(resolveDocumentsFolder(documents)).toEqual({ path: join(documents, APP_FOLDER), notes: [] });
    expect(existsSync(join(documents, LEGACY_APP_FOLDER))).toBe(true);
  });

  it.runIf(process.platform === 'win32')('com um PDF aberto na pasta antiga (Windows), continua usando a antiga e diz por quê', () => {
    mkdirSync(legacySelections(), { recursive: true });
    const pdf = join(legacySelections(), 'Natal - L1.pdf');
    writeFileSync(pdf, 'pdf');
    const fd = openSync(pdf, 'r');
    try {
      const result = resolveDocumentsFolder(documents);
      expect(result.path).toBe(join(documents, LEGACY_APP_FOLDER));
      expect(result.notes).toEqual([expect.stringContaining('continua em')]);
    } finally {
      closeSync(fd);
    }
  });
});
