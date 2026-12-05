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

function setup(idPrefix = 'gen') {
  const saved: { name: string; content: string }[] = [];
  const pdfs = new Map<string, number>();
  let toOpen: string | null = null;
  const app = createApplication(SqliteDatabase.open(':memory:'), {
    clock: new FixedClock('2026-12-02'),
    ids: new SequentialIdGenerator(idPrefix),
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
    appInfo: { current: () => ({ name: 'Maker Catalog', version: '1.2.0', electron: '', chrome: '', node: '' }) },
    pdfRenderer: { render: async () => new Uint8Array(10) },
    imageResolver: { resolve: async () => null },
    selectionFiles: {
      folder: () => 'C:/Seleções',
      pathOf: (name) => `C:/Seleções/${name}`,
      write: async (name, content) => void pdfs.set(name, content.byteLength),
      remove: async (name) => void pdfs.delete(name),
      size: async (name) => pdfs.get(name) ?? null,
      showInFolder: async () => {},
      open: async () => {}
    }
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
    const future = { ...legacyBackup, version: 99 };
    expect(() => app.backup.importFromJson(JSON.stringify(future))).toThrow('versão mais nova do app');
    expect(app.catalog.list()).toHaveLength(4);
  });

  it('exporta e reimporta pedidos com prazo "A Definir"', async () => {
    const tbd = { ...legacyBackup, orders: [{ ...legacyBackup.orders[0], due: '' }] };
    app.backup.importFromJson(JSON.stringify(tbd));
    expect(app.orders.list()[0]).toMatchObject({ dueDate: null, dueState: 'unscheduled' });

    await app.backup.exportToFile();
    const exported = JSON.parse(ctx.saved.at(-1)!.content);
    expect(exported.orders[0].due).toBe('');
    app.backup.importFromJson(ctx.saved.at(-1)!.content);
    expect(app.orders.list()[0]?.dueDate).toBeNull();
  });

  it('rejeita arquivos inválidos sem apagar os dados atuais', () => {
    app.backup.seedDemoOnFirstRun();
    expect(() => app.backup.importFromJson('não é json')).toThrow('Erro ao ler o arquivo JSON.');
    expect(() => app.backup.importFromJson('{"products": []}')).toThrow('Arquivo de backup inválido.');
    const broken = { ...legacyBackup, orders: [{ ...legacyBackup.orders[0], due: '2026-02-30' }] };
    expect(() => app.backup.importFromJson(JSON.stringify(broken))).toThrow('Pedido 1');
    expect(app.catalog.list()).toHaveLength(4);
  });

  it('exporta no formato compatível com o protótipo e reimporta sem perdas', async () => {
    app.backup.importFromJson(JSON.stringify(legacyBackup));
    const result = await app.backup.exportToFile();
    expect(result.path).toBe('C:/maker-catalog-backup-2026-12-02.json');

    const exported = JSON.parse(ctx.saved[0]!.content);
    expect(exported).toMatchObject({ app: 'maker-catalog', version: 10, isDemo: false, categories: [], productCategories: [] });
    expect(exported.customers).toEqual([{ id: expect.any(String), name: 'Camila', phone: '11988887777', address: '' }]);
    // Backup antigo, sem etiquetas: os produtos entram sem nenhuma.
    expect(exported.products).toEqual([
      { ...legacyBackup.products[0], tags: [] },
      { ...legacyBackup.products[1], price: 12.5, tags: [] }
    ]);
    // O pedido antigo vira um item; "Sinal 50% Pago" vira metade do total já recebida.
    // Continua com nome e telefone da cliente (leitura humana).
    expect(exported.orders).toEqual([
      {
        id: 'o1',
        customerId: exported.customers[0].id,
        client: 'Camila',
        phone: '11988887777',
        items: [{ id: expect.any(String), productId: null, desc: 'Kit Dino', qty: 2, amount: 76, added: '' }],
        paid: 38,
        due: '2026-12-02',
        status: 'Imprimindo',
        notes: '',
        // Backup antigo: a linha do tempo começa vazia.
        events: []
      }
    ]);
    expect(exported.transactions).toEqual(legacyBackup.transactions);

    const fresh = setup().app;
    fresh.backup.importFromJson(ctx.saved[0]!.content);
    expect(fresh.catalog.list()).toEqual(app.catalog.list());
    expect(fresh.orders.list()).toEqual(app.orders.list());
  });

  it('leva os vários itens e o valor recebido no backup, e recusa backup antigo com pagamento desconhecido', async () => {
    const c = app.customers.save({ name: 'Ana', phone: '', address: '' });
    app.orders.save({
      customerId: c.id,
      items: [
        { productId: 'p1', description: 'Chaveiro', quantity: 4, amountCents: 4000 },
        { description: 'Vaso sob medida', quantity: 1, amountCents: 5550 }
      ],
      paidCents: 3000,
      dueDate: '2026-12-10',
      status: 'Imprimindo',
      notes: ''
    });
    await app.backup.exportToFile();
    const content = ctx.saved.at(-1)!.content;
    const order = JSON.parse(content).orders[0];
    expect(order.paid).toBe(30);
    expect(order.items.map((i: { desc: string; amount: number; added: string; productId: string | null }) => [i.desc, i.amount, i.added, i.productId])).toEqual([
      ['Chaveiro', 40, '2026-12-02', 'p1'],
      ['Vaso sob medida', 55.5, '2026-12-02', null]
    ]);

    const fresh = setup().app;
    fresh.backup.importFromJson(content);
    expect(fresh.orders.list()).toEqual(app.orders.list());
    expect(fresh.orders.list()[0]).toMatchObject({ totalCents: 9550, paidCents: 3000, pendingCents: 6550, paymentStatus: 'Sinal Pago' });

    const bad = { ...legacyBackup, orders: [{ ...legacyBackup.orders[0], payment: 'Fiado' }] };
    expect(() => fresh.backup.importFromJson(JSON.stringify(bad))).toThrow('Pedido 1: Status de pagamento inválido.');
  });

  it('leva as categorias da usuária no backup e as restaura', async () => {
    app.backup.seedDemoOnFirstRun();
    const frete = app.cashflow.addCategory({ type: 'saida', name: 'Frete' });
    app.cashflow.add({ type: 'saida', category: 'Frete', description: 'Sedex', amountCents: 2290, date: '2026-12-02' });
    await app.backup.exportToFile();
    const exported = JSON.parse(ctx.saved[0]!.content);
    expect(exported.categories).toEqual([{ id: frete.id, type: 'saida', name: 'Frete' }]);

    const fresh = setup().app;
    fresh.cashflow.addCategory({ type: 'entrada', name: 'Aulas' }); // some: o backup traz a lista completa
    fresh.backup.importFromJson(ctx.saved[0]!.content);
    expect(fresh.cashflow.listCategories()).toEqual(app.cashflow.listCategories());
    expect(fresh.cashflow.categories('saida').at(-1)).toEqual({ value: 'Frete', label: 'Frete' });
  });

  it('backup antigo mantém as categorias atuais e cadastra as que os lançamentos usam', () => {
    app.cashflow.addCategory({ type: 'entrada', name: 'Aulas' });
    const old = {
      ...legacyBackup,
      transactions: [...legacyBackup.transactions, { id: 't3', type: 'saida', category: 'Frete', desc: 'Sedex', amount: 22.9, date: '2026-12-01' }]
    };
    app.backup.importFromJson(JSON.stringify(old));
    expect(app.cashflow.categories('entrada').map((c) => c.value)).toContain('Aulas');
    expect(app.cashflow.listCategories().find((c) => c.name === 'Frete')).toMatchObject({ type: 'saida', isDefault: false, transactionCount: 1 });
  });

  it('ignora no backup categorias repetidas ou que imitam as padrão', () => {
    const doc = {
      ...legacyBackup,
      categories: [
        { id: 'cat_filamento', type: 'saida', name: 'Outro nome' },
        { id: 'c1', type: 'saida', name: 'energia/outros' },
        { id: 'c2', type: 'saida', name: 'Frete' },
        { id: 'c3', type: 'saida', name: 'FRETE' }
      ]
    };
    app.backup.importFromJson(JSON.stringify(doc));
    const custom = app.cashflow.listCategories().filter((c) => !c.isDefault);
    expect(custom.map((c) => [c.id, c.name])).toEqual([['c2', 'Frete']]);
    expect(app.cashflow.listCategories().find((c) => c.id === 'cat_filamento')).toMatchObject({ name: 'Filamento PLA/PETG', isDefault: true });
    expect(() => app.backup.importFromJson(JSON.stringify({ ...legacyBackup, categories: [{ type: 'saida', name: '' }] }))).toThrow('Categoria 1');
  });

  it('"Limpar Exemplos" mantém as categorias cadastradas', () => {
    app.backup.seedDemoOnFirstRun();
    app.cashflow.addCategory({ type: 'saida', name: 'Frete' });
    app.catalog.addCategory('Brinquedos');
    app.backup.clearDemoData();
    expect(app.cashflow.categories('saida').map((c) => c.value)).toContain('Frete');
    expect(app.catalog.categories().map((c) => c.name)).toContain('Brinquedos');
  });

  it('leva as categorias de produtos da usuária no backup e as restaura', async () => {
    app.backup.seedDemoOnFirstRun();
    const brinquedos = app.catalog.addCategory('Brinquedos');
    app.catalog.save({ name: 'Pião', category: 'Brinquedos', priceCents: 1500, image: '', description: '', internalNotes: '' });
    await app.backup.exportToFile();
    const exported = JSON.parse(ctx.saved[0]!.content);
    expect(exported.productCategories).toEqual([{ id: brinquedos.id, name: 'Brinquedos' }]);

    const fresh = setup().app;
    fresh.catalog.addCategory('Luminárias'); // some: o backup traz a lista completa
    fresh.backup.importFromJson(ctx.saved[0]!.content);
    expect(fresh.catalog.categories()).toEqual(app.catalog.categories());
  });

  it('backup antigo mantém as categorias de produtos e cadastra as que os produtos usam', () => {
    app.catalog.addCategory('Luminárias');
    const old = { ...legacyBackup, products: [...legacyBackup.products, { ...legacyBackup.products[1], id: 'id_3', category: 'Brinquedos' }] };
    app.backup.importFromJson(JSON.stringify(old));
    const names = app.catalog.categories().map((c) => c.name);
    expect(names).toEqual(['Chaveiros', 'Kits', 'Decoração', 'Utilidades', 'Luminárias', 'Brinquedos']);
    expect(app.catalog.list({ category: 'Brinquedos' }).map((p) => p.id)).toEqual(['id_3']);
    expect(() => app.backup.importFromJson(JSON.stringify({ ...legacyBackup, productCategories: [{ name: '' }] }))).toThrow(
      'Categoria de produto 1'
    );
  });

  describe('clientes (versão 6)', () => {
    const NL = String.fromCharCode(10);
    const order = (id: string, client: string, phone: string) => ({ ...legacyBackup.orders[0], id, client, phone });

    it('backup antigo sem clientes: cria as clientes pela regra da migração', () => {
      const old = {
        ...legacyBackup,
        orders: [order('o3', 'Camila', ''), order('o2', 'camíla', '(11) 98888-7777'), order('o1', 'Rafael', '11977776666')]
      };
      app.backup.importFromJson(JSON.stringify(old));
      expect(app.customers.list().map((c) => [c.name, c.phone, c.orderCount])).toEqual([
        ['camíla', '11988887777', 2],
        ['Rafael', '11977776666', 1]
      ]);
      const camila = app.customers.list()[0]!;
      expect(app.orders.list({ customerId: camila.id }).map((o) => o.id).sort()).toEqual(['o2', 'o3']);
    });

    it('exporta e reimporta as clientes, com endereço e ordem de cadastro', async () => {
      const ana = app.customers.save({ name: 'Ana', phone: '11999998888', address: 'Rua A, 1' + NL + 'Apto 2' });
      app.customers.save({ name: 'Bia', phone: '', address: '' });
      app.orders.save({
        customerId: ana.id,
        items: [{ description: 'Vaso', quantity: 1, amountCents: 4500 }],
        paidCents: 0,
        dueDate: null,
        status: 'Orçamento',
        notes: ''
      });

      await app.backup.exportToFile();
      const content = ctx.saved.at(-1)!.content;
      const doc = JSON.parse(content);
      expect(doc.customers).toEqual([
        { id: ana.id, name: 'Ana', phone: '11999998888', address: 'Rua A, 1' + NL + 'Apto 2' },
        { id: expect.any(String), name: 'Bia', phone: '', address: '' }
      ]);
      expect(doc.orders[0]).toMatchObject({ customerId: ana.id, client: 'Ana', phone: '11999998888' });

      const fresh = setup().app;
      fresh.backup.importFromJson(content);
      expect(fresh.customers.list()).toEqual(app.customers.list());
      expect(fresh.orders.list()).toEqual(app.orders.list());
    });

    it('importa clientes com dados antigos fora do padrão sem falhar', () => {
      const doc = {
        ...legacyBackup,
        version: 6,
        customers: [{ id: 'c1', name: 'x'.repeat(90), phone: '9999-8888', address: '' }],
        orders: [{ ...order('o1', 'x', ''), customerId: 'c1' }]
      };
      app.backup.importFromJson(JSON.stringify(doc));
      expect(app.customers.list()).toEqual([expect.objectContaining({ id: 'c1', phone: '99998888', phoneFormatted: '99998888', orderCount: 1 })]);
    });

    it('registro vazio vira erro amigável, e id em branco ganha um id novo', () => {
      app.backup.seedDemoOnFirstRun();
      expect(() => app.backup.importFromJson(JSON.stringify({ ...legacyBackup, customers: [null] }))).toThrow('Arquivo de backup inválido — Cliente 1');
      expect(() => app.backup.importFromJson(JSON.stringify({ ...legacyBackup, orders: [null] }))).toThrow('Arquivo de backup inválido — Pedido 1');
      expect(app.catalog.list()).toHaveLength(4);

      const doc = { ...legacyBackup, customers: [{ id: '   ', name: 'Ana', phone: '', address: '' }], orders: [] };
      app.backup.importFromJson(JSON.stringify(doc));
      expect(app.customers.list()).toEqual([expect.objectContaining({ id: expect.stringMatching(/^gen_/), name: 'Ana' })]);
    });

    it('pedido apontando para cliente que não veio no arquivo ganha cliente pelo nome', () => {
      const doc = { ...legacyBackup, version: 6, customers: [], orders: [{ ...order('o1', 'Camila', '11988887777'), customerId: 'sumiu' }] };
      app.backup.importFromJson(JSON.stringify(doc));
      expect(app.orders.list()[0]).toMatchObject({ client: 'Camila', phone: '11988887777' });
    });

    it('os exemplos têm clientes, e "Limpar Exemplos" apaga as clientes', () => {
      app.backup.seedDemoOnFirstRun();
      expect(app.customers.list().map((c) => [c.name, c.orderCount])).toEqual([
        ['Camila Andrade', 1],
        ['Juliana Mendes', 1],
        ['Rafael Costa', 1]
      ]);
      expect(app.orders.list().map((o) => o.client).sort()).toEqual(['Camila Andrade', 'Juliana Mendes', 'Rafael Costa']);
      app.backup.clearDemoData();
      expect(app.customers.list()).toEqual([]);
    });
  });

  describe('etiquetas (versão 7)', () => {
    const withTags = (tags: unknown, more: Record<string, unknown> = {}) => ({
      ...legacyBackup,
      version: 7,
      products: [{ ...legacyBackup.products[0], tags }, { ...legacyBackup.products[1], ...more }]
    });

    it('saem no backup e voltam na importação', async () => {
      app.backup.importFromJson(JSON.stringify(withTags(['Natal', 'Lembrancinha'])));
      await app.backup.exportToFile();
      const exported = JSON.parse(ctx.saved[0]!.content);
      expect(exported.products[0].tags).toEqual(['Natal', 'Lembrancinha']);
      expect(exported.products[1].tags).toEqual([]);

      const fresh = setup().app;
      fresh.backup.importFromJson(ctx.saved[0]!.content);
      expect(fresh.catalog.get('id_2')?.tags).toEqual(['Natal', 'Lembrancinha']);
      expect(fresh.catalog.tags()).toEqual(app.catalog.tags());
    });

    it('um backup editado à mão entra limpo, sem falhar', () => {
      const twelve = Array.from({ length: 12 }, (_, i) => `Etiqueta ${i + 1}`);
      app.backup.importFromJson(JSON.stringify(withTags(twelve, { tags: 'Natal' })));
      expect(app.catalog.get('id_2')?.tags).toEqual(twelve.slice(0, 8));
      expect(app.catalog.get('id_1')?.tags).toEqual([]);

      app.backup.importFromJson(JSON.stringify(withTags(['#natal', 42, null, '   ', 'x'.repeat(31), 'NATAL', 'Infantil'], { tags: ['Natal', 'infantil'] })));
      expect(app.catalog.get('id_2')?.tags).toEqual(['natal', 'Infantil']);
      // A grafia é unificada pela primeira vez que a etiqueta aparece no arquivo.
      expect(app.catalog.get('id_1')?.tags).toEqual(['natal', 'Infantil']);

      // Uma etiqueta descartada (a 9ª) não define a grafia de outro produto.
      app.backup.importFromJson(JSON.stringify(withTags([...twelve.slice(0, 8), 'natal'], { tags: ['Natal'] })));
      expect(app.catalog.get('id_1')?.tags).toEqual(['Natal']);
    });

    it('os exemplos vêm etiquetados (o Topo de Bolo sem etiqueta), e "Limpar Exemplos" não deixa etiquetas soltas', () => {
      app.backup.seedDemoOnFirstRun();
      const tagsByName = Object.fromEntries(app.catalog.list().map((p) => [p.name, p.tags]));
      expect(tagsByName).toEqual({
        'Chaveiro Nome Personalizado 3D': ['Lembrancinha', 'Aniversário'],
        'Kit de Colorir Reutilizável (4 Peças + Giz)': ['Infantil'],
        'Topo de Bolo Temático Personalizado': [],
        'Porta-Joias Organizador Minimalista': ['Dia das Mães']
      });
      expect(app.catalog.tags().untaggedCount).toBe(1);
      expect(app.catalog.list({ untaggedOnly: true }).map((p) => p.name)).toEqual(['Topo de Bolo Temático Personalizado']);

      app.backup.clearDemoData();
      expect(app.catalog.tags()).toEqual({ tags: [], untaggedCount: 0 });
    });
  });

  describe('seleções e Dados do ateliê (versão 8)', () => {
    /** Exemplos + WhatsApp do ateliê + duas seleções (L1 fixada, L2 para a Ana). */
    async function withSelections(a: Application) {
      a.backup.seedDemoOnFirstRun();
      a.atelier.saveProfile({ whatsappPhone: '(66) 99632-9017', quoteValidityDays: 10 });
      const base = { customerId: null, validUntil: '2026-12-09', orderBy: null };
      const l1 = await a.selections.generate({ ...base, productIds: ['prod_2', 'prod_1'], title: 'Ideias de Natal', recipientName: '' });
      a.selections.setPinned(l1.selection.id, true);
      await a.selections.generate({ ...base, productIds: ['prod_3'], title: 'Aniversário', recipientName: 'Ana Lima', orderBy: '2026-12-20' });
      const l3 = await a.selections.generate({ ...base, productIds: ['prod_4'], title: 'Mães', recipientName: '' });
      a.selections.remove(l3.selection.id); // o contador fica em 3
    }

    it('saem no backup e voltam na importação com o mesmo código, os itens na ordem e o contador', async () => {
      await withSelections(app);
      await app.backup.exportToFile();
      const exported = JSON.parse(ctx.saved[0]!.content);
      expect(exported.lastSelectionCode).toBe(3);
      expect(exported.atelier).toEqual({
        whatsapp: '66996329017',
        validityDays: 10,
        pix: { type: '', key: '', name: '', city: '' },
        depositPercent: 50,
        signature: '',
        brandName: ''
      });
      expect(exported.selections.map((s: { code: number; title: string; pinned: boolean }) => [s.code, s.title, s.pinned])).toEqual([
        [1, 'Ideias de Natal', true],
        [2, 'Aniversário', false]
      ]);
      expect(exported.selections[0].items.map((i: { productId: string; name: string; price: number }) => [i.productId, i.price])).toEqual([
        ['prod_2', 38],
        ['prod_1', 12]
      ]);

      const fresh = setup('outro-pc').app;
      fresh.backup.importFromJson(ctx.saved[0]!.content);
      expect(fresh.selections.list().map((s) => [s.label, s.title, s.recipientName, s.orderBy, s.pinned])).toEqual([
        ['L1', 'Ideias de Natal', '', null, true],
        ['L2', 'Aniversário', 'Ana Lima', '2026-12-20', false]
      ]);
      expect(fresh.selections.list()[0]!.items.map((i) => [i.position, i.productName, i.priceCents])).toEqual([
        [1, 'Kit de Colorir Reutilizável (4 Peças + Giz)', 3800],
        [2, 'Chaveiro Nome Personalizado 3D', 1200]
      ]);
      expect(fresh.atelier.profile()).toMatchObject({ whatsappPhone: '66996329017', quoteValidityDays: 10 });
      // O contador veio junto: a próxima é a L4, nunca a L3 que já foi enviada.
      const next = await fresh.selections.generate({ productIds: ['prod_1'], title: 'Nova', customerId: null, recipientName: '', validUntil: '2026-12-09', orderBy: null });
      expect(next.selection.label).toBe('L4');
    });

    it('backup antigo importa sem seleções e mantém os Dados do ateliê atuais (e o contador não desce)', async () => {
      await withSelections(app);
      app.backup.importFromJson(JSON.stringify(legacyBackup));
      expect(app.selections.list()).toEqual([]);
      expect(app.atelier.profile()).toMatchObject({ whatsappPhone: '66996329017', quoteValidityDays: 10 });
      const next = await app.selections.generate({ productIds: ['id_1'], title: 'Nova', customerId: null, recipientName: '', validUntil: '2026-12-09', orderBy: null });
      expect(next.selection.label).toBe('L4');
    });

    it('nome do ateliê (versão 10), Pix, sinal e assinatura vão e voltam; um backup da versão 8 (sem Pix) mantém o Pix atual', async () => {
      app.backup.seedDemoOnFirstRun();
      const pix = { pixKeyType: 'email' as const, pixKey: 'meuatelie@gmail.com', pixName: 'Vanessa', pixCity: 'Sinop' };
      app.atelier.saveProfile({ whatsappPhone: '66996329017', quoteValidityDays: 10, ...pix, depositPercent: 40, signature: 'Ana · Ateliê Exemplo', brandName: 'Ateliê Exemplo 3D' });
      await app.backup.exportToFile();
      const exported = JSON.parse(ctx.saved[0]!.content);
      expect(exported.version).toBe(10);
      expect(exported.atelier).toEqual({
        whatsapp: '66996329017',
        validityDays: 10,
        pix: { type: 'email', key: 'meuatelie@gmail.com', name: 'VANESSA', city: 'SINOP' },
        depositPercent: 40,
        signature: 'Ana · Ateliê Exemplo',
        brandName: 'Ateliê Exemplo 3D'
      });

      const fresh = setup('outro-pc').app;
      fresh.backup.importFromJson(ctx.saved[0]!.content);
      expect(fresh.atelier.profile()).toMatchObject({ pixKey: 'meuatelie@gmail.com', pixName: 'VANESSA', pixCity: 'SINOP', hasPix: true, depositPercent: 40, signature: 'Ana · Ateliê Exemplo', brandName: 'Ateliê Exemplo 3D' });

      // Versão 8: só WhatsApp e validade; o Pix, o sinal e a assinatura atuais ficam.
      fresh.backup.importFromJson(JSON.stringify({ ...legacyBackup, version: 8, atelier: { whatsapp: '11988887777', validityDays: 5 } }));
      expect(fresh.atelier.profile()).toMatchObject({ whatsappPhone: '11988887777', quoteValidityDays: 5, pixKey: 'meuatelie@gmail.com', depositPercent: 40, signature: 'Ana · Ateliê Exemplo', brandName: 'Ateliê Exemplo 3D' });

      // Versão 9 sem chave: o Pix sai. Chave fora do formato também (sem recusar o arquivo).
      fresh.backup.importFromJson(JSON.stringify({ ...legacyBackup, version: 9, atelier: { ...exported.atelier, pix: { type: 'cpf', key: '123', name: 'X', city: 'Y' } } }));
      expect(fresh.atelier.profile()).toMatchObject({ hasPix: false, pixKey: '', depositPercent: 40 });

      // Versão 9 (sem o nome do ateliê) mantém o nome atual; o id antigo do app (antes do Maker Catalog) também entra.
      const { brandName: _omit, ...v9Atelier } = exported.atelier;
      fresh.backup.importFromJson(JSON.stringify({ ...legacyBackup, app: 'nessadaia-maker-3d', version: 9, atelier: v9Atelier }));
      expect(fresh.atelier.profile()).toMatchObject({ brandName: 'Ateliê Exemplo 3D', hasPix: true });

      // Versão 10 com o nome vazio: o ateliê fica sem nome (vazio é uma escolha, não ausência).
      fresh.backup.importFromJson(JSON.stringify({ ...legacyBackup, version: 10, atelier: { ...exported.atelier, brandName: '' } }));
      expect(fresh.atelier.profile()).toMatchObject({ brandName: '' });
    });

    it('a linha do tempo dos pedidos (versão 9) vai e volta, com o valor em reais; backup antigo e "Limpar Exemplos" deixam vazia', async () => {
      app.backup.seedDemoOnFirstRun();
      app.atelier.saveProfile({ whatsappPhone: '66996329017', quoteValidityDays: 7, pixKeyType: 'email', pixKey: 'nessa@gmail.com', pixName: 'Vanessa', pixCity: 'Sinop' });
      const c = app.customers.save({ name: 'Camila Andrade', phone: '11988887777', address: '' });
      const quote = app.orders.save({ customerId: c.id, items: [{ description: 'Kit Dino', quantity: 2, amountCents: 10800 }], paidCents: 0, dueDate: null, status: 'Orçamento', notes: '' }).order;
      app.orders.messageOpened({ orderId: quote.id, stage: 'quote', amountCents: 5400 });
      app.orders.approve({ orderId: quote.id, dueDate: '2026-12-10' });
      app.orders.changeStatus(quote.id, 'Imprimindo');
      const timeline = app.orders.timeline(quote.id);

      await app.backup.exportToFile();
      const exported = JSON.parse(ctx.saved[0]!.content);
      const order = exported.orders.find((o: { id: string }) => o.id === quote.id);
      expect(order.events).toEqual([
        { id: expect.any(String), at: '2026-12-02T10:00:00', kind: 'whatsapp_opened', stage: 'quote', amount: 54, validUntil: '2026-12-09' },
        { id: expect.any(String), at: '2026-12-02T10:00:00', kind: 'approved', stage: 'Aprovado / Na Fila', amount: null, validUntil: '' },
        { id: expect.any(String), at: '2026-12-02T10:00:00', kind: 'status_changed', stage: 'Imprimindo', amount: null, validUntil: '' }
      ]);
      expect(exported.orders.filter((o: { id: string }) => o.id !== quote.id).every((o: { events: unknown[] }) => o.events.length === 0)).toBe(true);

      const other = setup('outro-pc');
      const fresh = other.app;
      fresh.backup.importFromJson(ctx.saved[0]!.content);
      expect(fresh.orders.timeline(quote.id)).toEqual(timeline);

      // Versão 8 (sem linha do tempo): os pedidos entram com a linha do tempo vazia.
      fresh.backup.importFromJson(JSON.stringify({ ...exported, version: 8, orders: exported.orders.map(({ events: _, ...o }: { events: unknown }) => o) }));
      expect(fresh.orders.timeline(quote.id)).toEqual([]);

      // Um contato fora do formato recusa o arquivo, sem mexer em nada.
      fresh.backup.importFromJson(ctx.saved[0]!.content);
      const broken = { ...exported, orders: exported.orders.map((o: { id: string; events: object[] }) => (o.id === quote.id ? { ...o, events: [{ ...o.events[0], kind: 'lido' }] } : o)) };
      expect(() => fresh.backup.importFromJson(JSON.stringify(broken))).toThrow('contato 1: Tipo de evento inválido.');
      const withEvents = (events: unknown) => JSON.stringify({ ...exported, orders: exported.orders.map((o: { id: string }) => (o.id === quote.id ? { ...o, events } : o)) });
      expect(() => fresh.backup.importFromJson(withEvents('ontem'))).toThrow('linha do tempo inválida');
      expect(() => fresh.backup.importFromJson(withEvents([{ ...order.events[0], amount: -5 }]))).toThrow('contato 1:');
      expect(fresh.orders.timeline(quote.id)).toEqual(timeline);

      // Ids repetidos ganham id novo; Pix zero vira "sem Pix" e a validade só fica no orçamento.
      fresh.backup.importFromJson(withEvents([{ ...order.events[0], amount: 0 }, { ...order.events[0], stage: 'charge' }]));
      await fresh.backup.exportToFile();
      const again = JSON.parse(other.saved.at(-1)!.content).orders.find((o: { id: string }) => o.id === quote.id).events;
      expect(new Set(again.map((e: { id: string }) => e.id)).size).toBe(2);
      expect(again.map((e: { stage: string; amount: number | null; validUntil: string }) => [e.stage, e.amount, e.validUntil])).toEqual([
        ['quote', null, '2026-12-09'],
        ['charge', 54, '']
      ]);
      fresh.backup.importFromJson(ctx.saved[0]!.content);
      expect(fresh.orders.timeline(quote.id)).toEqual(timeline);

      app.backup.clearDemoData();
      expect(app.orders.list()).toEqual([]);
      expect(app.orders.timeline(quote.id)).toEqual([]);
    });

    it('"Limpar Exemplos" apaga as seleções e mantém os Dados do ateliê', async () => {
      await withSelections(app);
      app.atelier.saveProfile({ whatsappPhone: '66996329017', quoteValidityDays: 10, pixKeyType: 'email', pixKey: 'nessa@gmail.com', pixName: 'Vanessa', pixCity: 'Sinop', depositPercent: 40, signature: 'Vanessa' });
      app.backup.clearDemoData();
      expect(app.selections.list()).toEqual([]);
      expect(app.atelier.profile()).toMatchObject({ whatsappPhone: '66996329017', pixKey: 'nessa@gmail.com', hasPix: true, depositPercent: 40, signature: 'Vanessa' });
    });

    it('um arquivo com seleções fora do formato é recusado com mensagem amigável (e nada muda)', async () => {
      await withSelections(app);
      const doc = (selections: unknown[]) => JSON.stringify({ ...legacyBackup, version: 8, selections });
      const item = { id: 'i1', productId: 'id_1', name: 'Chaveiro', price: 12.5 };
      const valid = { id: 's1', code: 7, title: 'Natal', customerId: null, recipient: '', validUntil: '2026-12-09', orderBy: '', pinned: false, created: '2026-12-01', items: [item] };
      expect(() => app.backup.importFromJson(doc([valid, { ...valid, id: 's2' }]))).toThrow('Seleção 2: código L7 repetido');
      expect(() => app.backup.importFromJson(doc([{ ...valid, title: '' }]))).toThrow('Seleção 1: Dê um título');
      expect(() => app.backup.importFromJson(doc([{ ...valid, items: [] }]))).toThrow('Seleção 1: Escolha pelo menos um produto');
      expect(app.selections.list().map((s) => s.label)).toEqual(['L1', 'L2']);

      // Ids de item repetidos ganham id novo; WhatsApp do ateliê inválido volta ao padrão sem recusar.
      app.backup.importFromJson(
        JSON.stringify({ ...legacyBackup, version: 8, selections: [valid, { ...valid, id: 's2', code: 9 }], atelier: { whatsapp: '123', validityDays: 500 } })
      );
      expect(app.selections.list().map((s) => s.label)).toEqual(['L9', 'L7']);
      expect(app.atelier.profile()).toMatchObject({ whatsappPhone: '', quoteValidityDays: 7 });
    });
  });
});
