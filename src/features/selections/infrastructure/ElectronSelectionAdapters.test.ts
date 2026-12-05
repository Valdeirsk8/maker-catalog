import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const shell = { showItemInFolder: vi.fn(), openPath: vi.fn(async () => '') };
vi.mock('electron', () => ({ shell, app: { getPath: () => tmpdir() }, BrowserWindow: class {}, nativeImage: {} }));

/** Simula o PDF aberto no visualizador: gravar um arquivo com "aberto" no nome falha com EBUSY. */
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...real,
    writeFile: async (...args: Parameters<typeof real.writeFile>) => {
      if (String(args[0]).includes('aberto')) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
      return real.writeFile(...args);
    }
  };
});

const { ElectronSelectionFiles } = await import('./ElectronSelectionAdapters');

let folder: string;
let files: InstanceType<typeof ElectronSelectionFiles>;

beforeEach(() => {
  folder = join(mkdtempSync(join(tmpdir(), 'maker-catalog-sel-')), 'Seleções');
  process.env.MAKER_CATALOG_SELECTIONS_DIR = folder;
  files = new ElectronSelectionFiles();
  shell.showItemInFolder.mockClear();
  shell.openPath.mockReset();
  shell.openPath.mockResolvedValue('');
});

afterEach(() => {
  delete process.env.MAKER_CATALOG_SELECTIONS_DIR;
  rmSync(join(folder, '..'), { recursive: true, force: true });
});

describe('ElectronSelectionFiles', () => {
  it('grava, mede, substitui e apaga dentro da pasta de seleções (criando a pasta)', async () => {
    await files.write('Natal - L1.pdf', new Uint8Array([1, 2, 3]));
    expect(readFileSync(join(folder, 'Natal - L1.pdf'))).toEqual(Buffer.from([1, 2, 3]));
    expect(await files.size('Natal - L1.pdf')).toBe(3);
    await files.write('Natal - L1.pdf', new Uint8Array([9]));
    expect(await files.size('Natal - L1.pdf')).toBe(1);
    await files.remove('Natal - L1.pdf');
    expect(existsSync(join(folder, 'Natal - L1.pdf'))).toBe(false);
    await expect(files.remove('Natal - L1.pdf')).resolves.toBeUndefined();
    expect(await files.size('Natal - L1.pdf')).toBeNull();
  });

  it('nunca sai da pasta: caminhos com pasta ou ".." são recusados', async () => {
    for (const name of ['../fora.pdf', '..\\fora.pdf', 'sub/x.pdf', 'C:\\Windows\\x.pdf', '..']) {
      expect(() => files.pathOf(name), name).toThrow('Nome de arquivo inválido.');
      await expect(files.write(name, new Uint8Array([1]))).rejects.toThrow('Nome de arquivo inválido.');
    }
    expect(files.pathOf('Natal - L1.pdf')).toBe(join(folder, 'Natal - L1.pdf'));
  });

  it('PDF aberto em outro programa: pede para fechar e tentar de novo', async () => {
    await expect(files.write('PDF aberto - L2.pdf', new Uint8Array([1]))).rejects.toThrow(
      'O arquivo "PDF aberto - L2.pdf" está aberto em outro programa. Feche o PDF e tente de novo.'
    );
  });

  it('Mostrar na pasta e Abrir PDF: só arquivos que existem; o erro do visualizador vira mensagem', async () => {
    await expect(files.showInFolder('Sumiu - L3.pdf')).rejects.toThrow('não está mais na pasta de seleções');
    await expect(files.open('Sumiu - L3.pdf')).rejects.toThrow('não está mais na pasta de seleções');
    expect(shell.showItemInFolder).not.toHaveBeenCalled();

    await files.write('Natal - L1.pdf', new Uint8Array([1]));
    await files.showInFolder('Natal - L1.pdf');
    expect(shell.showItemInFolder).toHaveBeenCalledWith(join(folder, 'Natal - L1.pdf'));
    await files.open('Natal - L1.pdf');
    expect(shell.openPath).toHaveBeenCalledWith(join(folder, 'Natal - L1.pdf'));

    shell.openPath.mockResolvedValue('Nenhum aplicativo associado');
    await expect(files.open('Natal - L1.pdf')).rejects.toThrow('Não foi possível abrir o PDF: Nenhum aplicativo associado');
  });
});
