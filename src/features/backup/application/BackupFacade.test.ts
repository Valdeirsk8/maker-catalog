import { beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { FixedClock, ManualScheduler, MemoryLogger, SequentialIdGenerator } from '@shared/testing/doubles';
import { createApplication, type Application } from '../../../main/composition';

/** Backup exportado pela versão web (localStorage) — formato que a usuária já possui. */
const legacyBackup = {
  isDemo: false,
  products: [
    { id: 'id_2', name: 'Kit Dino', category: 'Kits', price: 38, image: 'data:image/jpeg;base64,AAAA', desc: 'Lavável', internal: '2h | 68g' },
    { id: 'id_1', name: 'Chaveiro', category: 'Chaveiros', price: '12.5', image: '', desc: '', internal: '' }
  ],
  orders: [
    { id: 'o1', client: 'Camila', phone: '11988887777', item: 'Kit Dino', qty: 2, total: 76, due: '2026-12-02', status: 'Imprimindo', payment: 'Sinal 50% Pago', notes: '' }
  ],
  transactions: [
    { id: 't2', type: 'saida', category: 'Filamento PLA/PETG', desc: 'Rolo PLA', amount: 108.9, date: '2026-11-27' },
    { id: 't1', type: 'entrada', category: 'Venda de Peça', desc: 'Sinal', amount: 38, date: '2026-11-30' }
  ]
};

function setup() {
  const saved: { name: string; content: string }[] = [];
  let toOpen: string | null = null;
  const app = createApplication(SqliteDatabase.open(':memory:'), {
    clock: new FixedClock('2026-12-02'),
    ids: new SequentialIdGenerator('gen'),
    clipboard: { writeText: async () => {}, writePngImage: async () => {} },
    externalLinks: { open: async () => {} },
    imageFiles: { savePng: async () => null },
    backupFiles: {
      save: async (name, content) => (saved.push({ name, content }), `C:/${name}`),
      open: async () => toOpen
    },
    updater: { enabled: false, check: async () => {}, installAndRestart: () => {}, onEvent: () => {} },
    updateStatus: { publish: () => {} },
    scheduler: new ManualScheduler(),
    logger: new MemoryLogger(),
    appInfo: { current: () => ({ name: 'nessadaia Maker 3D', version: '1.2.0', electron: '', chrome: '', node: '' }) }
  });
  return { app, saved, willOpen: (json: string | null) => (toOpen = json) };
}

describe('Backup', () => {
  let ctx: ReturnType<typeof setup>;
  let app: Application;

  beforeEach(() => {
    ctx = setup();
    app = ctx.app;
  });

  it('carrega os exemplos só na primeira execução', () => {
    expect(app.backup.seedDemoOnFirstRun()).toBe(true);
    expect(app.backup.status()).toEqual({ isDemo: true });
    expect(app.catalog.list().map((p) => p.id)).toEqual(['prod_1', 'prod_2', 'prod_3', 'prod_4']);
    expect(app.orders.summary()).toEqual({ openCount: 3, urgentCount: 2, receivableCents: 13800 });
    expect(app.cashflow.report().maintenanceReserveCents).toBe(700);

    app.backup.clearDemoData();
    expect(app.backup.seedDemoOnFirstRun()).toBe(false);
    expect(app.catalog.list()).toEqual([]);
    expect(app.backup.status()).toEqual({ isDemo: false });
  });

  it('importa o backup do protótipo web mantendo a ordem e convertendo valores', async () => {
    app.backup.seedDemoOnFirstRun();
    ctx.willOpen('\uFEFF' + JSON.stringify(legacyBackup));
    expect(await app.backup.importFromFile()).toEqual({ imported: true, products: 2, orders: 1, transactions: 2 });

    expect(app.catalog.list().map((p) => [p.id, p.priceCents])).toEqual([
      ['id_2', 3800],
      ['id_1', 1250]
    ]);
    expect(app.orders.list()[0]).toMatchObject({ client: 'Camila', pendingCents: 3800, dueState: 'today' });
    expect(app.cashflow.report().netBalanceCents).toBe(3800 - 10890);
    expect(app.backup.status().isDemo).toBe(false);
  });

  it('não altera nada quando a usuária cancela a importação', async () => {
    app.backup.seedDemoOnFirstRun();
    ctx.willOpen(null);
    expect((await app.backup.importFromFile()).imported).toBe(false);
    expect(app.catalog.list()).toHaveLength(4);
  });

  it('rejeita arquivos inválidos sem apagar os dados atuais', () => {
    app.backup.seedDemoOnFirstRun();
    expect(() => app.backup.importFromJson('não é json')).toThrow('Erro ao ler o arquivo JSON.');
    expect(() => app.backup.importFromJson('{"products": []}')).toThrow('Arquivo de backup inválido.');
    const broken = { ...legacyBackup, orders: [{ ...legacyBackup.orders[0], due: '' }] };
    expect(() => app.backup.importFromJson(JSON.stringify(broken))).toThrow('Pedido 1');
    expect(app.catalog.list()).toHaveLength(4);
  });

  it('exporta no formato compatível com o protótipo e reimporta sem perdas', async () => {
    app.backup.importFromJson(JSON.stringify(legacyBackup));
    const result = await app.backup.exportToFile();
    expect(result.path).toBe('C:/nessadaia-maker3d-backup-2026-12-02.json');

    const exported = JSON.parse(ctx.saved[0]!.content);
    expect(exported).toMatchObject({ app: 'nessadaia-maker-3d', version: 2, isDemo: false });
    expect(exported.products).toEqual([
      legacyBackup.products[0],
      { ...legacyBackup.products[1], price: 12.5 }
    ]);
    expect(exported.orders).toEqual(legacyBackup.orders);
    expect(exported.transactions).toEqual(legacyBackup.transactions);

    const fresh = setup().app;
    fresh.backup.importFromJson(ctx.saved[0]!.content);
    expect(fresh.catalog.list()).toEqual(app.catalog.list());
  });
});
