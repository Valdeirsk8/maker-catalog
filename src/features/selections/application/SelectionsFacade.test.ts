import { beforeEach, describe, expect, it } from 'vitest';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { DomainError } from '@shared/domain/DomainError';
import { Money } from '@shared/domain/Money';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { FixedClock, ImmediateUnitOfWork, SequentialIdGenerator } from '@shared/testing/doubles';
import { AtelierProfile } from '@features/atelier/domain/AtelierProfile';
import type { AtelierProfileRepository } from '@features/atelier/domain/AtelierProfileRepository';
import { InMemoryAtelierProfileRepository } from '@features/atelier/infrastructure/InMemoryAtelierProfileRepository';
import { SqliteAtelierProfileRepository } from '@features/atelier/infrastructure/SqliteAtelierProfileRepository';
import { Product } from '@features/catalog/domain/Product';
import type { ProductRepository } from '@features/catalog/domain/ProductRepository';
import { InMemoryProductRepository } from '@features/catalog/infrastructure/InMemoryProductRepository';
import { SqliteProductRepository } from '@features/catalog/infrastructure/SqliteProductRepository';
import { Customer } from '@features/customers/domain/Customer';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import { InMemoryCustomerRepository } from '@features/customers/infrastructure/InMemoryCustomerRepository';
import { SqliteCustomerRepository } from '@features/customers/infrastructure/SqliteCustomerRepository';
import type { SelectionRepository } from '../domain/SelectionRepository';
import { InMemorySelectionRepository } from '../infrastructure/InMemorySelectionRepository';
import { SqliteSelectionRepository } from '../infrastructure/SqliteSelectionRepository';
import { SelectionsFacade } from './SelectionsFacade';
import type { GenerateSelectionInput, ImageResolver, PdfRenderer, SelectionFiles, WhatsAppOpener } from './SelectionsService';

interface Repos {
  selections: SelectionRepository;
  products: ProductRepository;
  customers: CustomerRepository;
  atelier: AtelierProfileRepository;
  uow: UnitOfWork;
}

class FakeRenderer implements PdfRenderer {
  readonly html: string[] = [];
  async render(html: string): Promise<Uint8Array> {
    this.html.push(html);
    return new Uint8Array(1234);
  }
}

class FakeImages implements ImageResolver {
  readonly asked: string[] = [];
  async resolve(source: string): Promise<string | null> {
    this.asked.push(source);
    if (source.includes('quebrada')) throw new Error('timeout');
    return 'data:image/jpeg;base64,AAAA';
  }
}

class FakeFiles implements SelectionFiles {
  readonly stored = new Map<string, number>();
  readonly shown: string[] = [];
  readonly opened: string[] = [];
  busy = false;
  folder(): string {
    return 'C:\\Docs\\Seleções';
  }
  pathOf(fileName: string): string {
    return `C:\\Docs\\Seleções\\${fileName}`;
  }
  async write(fileName: string, content: Uint8Array): Promise<void> {
    if (this.busy) throw new DomainError('O PDF está aberto. Feche o PDF e tente de novo.');
    this.stored.set(fileName, content.byteLength);
  }
  async remove(fileName: string): Promise<void> {
    this.stored.delete(fileName);
  }
  async size(fileName: string): Promise<number | null> {
    return this.stored.get(fileName) ?? null;
  }
  async showInFolder(fileName: string): Promise<void> {
    this.shown.push(fileName);
  }
  async open(fileName: string): Promise<void> {
    this.opened.push(fileName);
  }
}

class FakeWhatsApp implements WhatsAppOpener {
  readonly urls: string[] = [];
  async open(url: string): Promise<void> {
    this.urls.push(url);
  }
}

const product = (id: string, name: string, reais: number, over: Partial<Parameters<typeof Product.create>[0]> = {}) =>
  Product.create({ id, name, category: 'Chaveiros', price: Money.fromReais(reais), image: '', description: `Descrição de ${name}`, internalNotes: '', tags: [], ...over });

describe.each<[string, () => Repos]>([
  [
    'em memória',
    () => ({
      selections: new InMemorySelectionRepository(),
      products: new InMemoryProductRepository(),
      customers: new InMemoryCustomerRepository(),
      atelier: new InMemoryAtelierProfileRepository(),
      uow: new ImmediateUnitOfWork()
    })
  ],
  [
    'SQLite',
    () => {
      const db = SqliteDatabase.open(':memory:');
      return {
        selections: new SqliteSelectionRepository(db),
        products: new SqliteProductRepository(db),
        customers: new SqliteCustomerRepository(db),
        atelier: new SqliteAtelierProfileRepository(db),
        uow: db
      };
    }
  ]
])('SelectionsFacade (%s)', (_name, makeRepos) => {
  let repos: Repos;
  let renderer: FakeRenderer;
  let images: FakeImages;
  let files: FakeFiles;
  let whatsapp: FakeWhatsApp;
  let clock: FixedClock;
  let facade: SelectionsFacade;

  const generate = (over: Partial<GenerateSelectionInput> = {}) =>
    facade.generate({ productIds: ['p1', 'p2'], title: 'Ideias de Natal', customerId: 'c1', recipientName: '', validUntil: '2026-12-11', orderBy: '2026-12-15', ...over });

  beforeEach(() => {
    repos = makeRepos();
    renderer = new FakeRenderer();
    images = new FakeImages();
    files = new FakeFiles();
    whatsapp = new FakeWhatsApp();
    clock = new FixedClock('2026-12-04');
    facade = new SelectionsFacade({ ...repos, renderer, images, files, whatsapp, ids: new SequentialIdGenerator(), clock });
    repos.atelier.save(AtelierProfile.create({ whatsappPhone: '(11) 91234-5678', quoteValidityDays: 7 }));
    repos.products.save(product('p1', 'Papai Noel Porta-Doces', 28, { internalNotes: 'SEGREDO-INTERNO 2h', image: 'data:image/png;base64,AAAA' }));
    repos.products.save(product('p2', 'Chaveiro Rena', 14, { image: 'https://fotos/quebrada.jpg' }));
    repos.products.save(product('p3', 'Topo de Bolo', 35));
    repos.customers.save(Customer.create({ id: 'c1', name: 'Camila Andrade Souza', phone: '11988887777', address: 'Rua Secreta, 123' }));
  });

  it('padrões: validade = hoje + a validade dos Dados do ateliê', () => {
    expect(facade.defaults()).toEqual({ today: '2026-12-04', validUntil: '2026-12-11', folder: 'C:\\Docs\\Seleções' });
  });

  it('gera L1 com o nome legível, grava o PDF e salva a seleção na ordem marcada', async () => {
    const result = await generate({ productIds: ['p2', 'p1'] });
    expect(result.selection).toMatchObject({ label: 'L1', title: 'Ideias de Natal', recipientName: 'Camila Andrade Souza', firstName: 'Camila', expired: false });
    expect(result.selection.items.map((i) => [i.position, i.productName, i.priceCents])).toEqual([
      [1, 'Chaveiro Rena', 1400],
      [2, 'Papai Noel Porta-Doces', 2800]
    ]);
    expect(result.file).toEqual({
      fileName: 'Ideias de Natal - Camila - L1.pdf',
      folder: 'C:\\Docs\\Seleções',
      path: 'C:\\Docs\\Seleções\\Ideias de Natal - Camila - L1.pdf',
      pages: 4,
      sizeBytes: 1234
    });
    expect([...files.stored.keys()]).toEqual(['Ideias de Natal - Camila - L1.pdf']);
    expect(facade.list().map((s) => s.label)).toEqual(['L1']);
  });

  it('o HTML não leva anotações internas, telefone, endereço nem sobrenome da cliente', async () => {
    await generate();
    const html = renderer.html[0]!;
    expect(html).toContain('para Camila');
    for (const secret of ['SEGREDO-INTERNO', '11988887777', '(11) 98888-7777', '98888', 'Rua Secreta', 'Andrade', 'Souza']) expect(html).not.toContain(secret);
    expect(html).toContain('https://api.whatsapp.com/send?phone=5511912345678&amp;text=');
  });

  it('foto que falha vira o marcador neutro, sem travar; produto sem foto nem é buscado', async () => {
    await generate({ productIds: ['p1', 'p2', 'p3'] });
    expect(images.asked).toEqual(['data:image/png;base64,AAAA', 'https://fotos/quebrada.jpg']);
    expect(renderer.html[0]!.match(/<img /g)).toHaveLength(2); // a do produto 1 na capa e na página dele
    expect(renderer.html[0]).toContain('class="fill ph"');
  });

  it('sem WhatsApp do ateliê não gera; validade antes de hoje também não', async () => {
    repos.atelier.save(AtelierProfile.DEFAULT);
    await expect(generate()).rejects.toThrow('Cadastre o WhatsApp do ateliê');
    repos.atelier.save(AtelierProfile.create({ whatsappPhone: '11912345678', quoteValidityDays: 7 }));
    await expect(generate({ validUntil: '2026-12-03' })).rejects.toThrow('A validade dos preços não pode ser antes de hoje');
    await expect(generate({ validUntil: '' })).rejects.toThrow('Informe até quando os preços valem.');
    await expect(generate({ orderBy: '2026-12-03' })).rejects.toThrow('O "Peça até" não pode ser antes de hoje.');
    expect(files.stored.size).toBe(0);
    expect(facade.list()).toEqual([]);
  });

  it('limite de 30 produtos para o PDF', async () => {
    for (let i = 4; i <= 31; i++) repos.products.save(product(`p${i}`, `Produto ${i}`, 10));
    const ids = Array.from({ length: 31 }, (_, i) => `p${i + 1}`);
    await expect(generate({ productIds: ids })).rejects.toThrow('até 30 produtos');
    expect((await generate({ productIds: ids.slice(0, 30) })).file.pages).toBe(2 + 15);
  });

  it('nome digitado (sem cadastro) vale como está; sem destinatário, o arquivo fica sem nome', async () => {
    const free = await generate({ customerId: null, recipientName: 'Juliana Prado' });
    expect(free.selection).toMatchObject({ customerId: null, recipientName: 'Juliana Prado', firstName: 'Juliana' });
    expect(free.file.fileName).toBe('Ideias de Natal - Juliana - L1.pdf');
    const none = await generate({ customerId: null, recipientName: '' });
    expect(none.file.fileName).toBe('Ideias de Natal - L2.pdf');
  });

  it('se o PDF estiver aberto (não dá para gravar), nada é salvo e o código não avança', async () => {
    files.busy = true;
    await expect(generate()).rejects.toThrow('Feche o PDF');
    expect(facade.list()).toEqual([]);
    files.busy = false;
    expect((await generate()).selection.label).toBe('L1');
  });

  it('"Ajustar" regera a MESMA lista; com outro título ou nome, o arquivo antigo sai da pasta', async () => {
    const first = await generate();
    const adjusted = await generate({ selectionId: first.selection.id, productIds: ['p3', 'p1'], title: 'Natal em família', customerId: null, recipientName: 'Bia' });
    expect(adjusted.selection).toMatchObject({ id: first.selection.id, label: 'L1', title: 'Natal em família', firstName: 'Bia' });
    expect(adjusted.selection.items.map((i) => i.productId)).toEqual(['p3', 'p1']);
    expect([...files.stored.keys()]).toEqual(['Natal em família - Bia - L1.pdf']);
    expect(facade.list()).toHaveLength(1);
    // Mesmo nome: só substitui.
    await generate({ selectionId: first.selection.id, title: 'Natal em família', customerId: null, recipientName: 'Bia' });
    expect([...files.stored.keys()]).toEqual(['Natal em família - Bia - L1.pdf']);
    await expect(generate({ selectionId: 'nao-existe' })).rejects.toThrow('não existe mais');
  });

  it('o código nunca é reciclado: depois de excluir a L2, a próxima é a L3', async () => {
    await generate();
    const second = await generate();
    facade.remove(second.selection.id);
    expect(files.stored.has('Ideias de Natal - Camila - L2.pdf')).toBe(true); // excluir não apaga o arquivo
    expect((await generate()).selection.label).toBe('L3');
  });

  it('Reusar: mesmos itens na ordem, sem os excluídos, título herdado; bloqueado se nenhum sobrar', async () => {
    const s = await generate({ productIds: ['p3', 'p2', 'p1'] });
    repos.products.delete('p2');
    expect(facade.reuse(s.selection.id)).toEqual({ productIds: ['p3', 'p1'], title: 'Ideias de Natal', orderBy: '2026-12-15', removedCount: 1 });
    expect(facade.get(s.selection.id)).toMatchObject({ missingCount: 1 });
    repos.products.delete('p1');
    repos.products.delete('p3');
    expect(() => facade.reuse(s.selection.id)).toThrow('Nenhum produto da L1');
    clock.set('2026-12-20');
    expect(facade.get(s.selection.id)).toMatchObject({ expired: true, missingCount: 3 });
  });

  it('Reusar gera uma seleção nova (L2) com os preços atuais', async () => {
    const s = await generate();
    repos.products.save(product('p1', 'Papai Noel Porta-Doces', 30));
    const draft = facade.reuse(s.selection.id);
    const reused = await generate({ productIds: draft.productIds, title: draft.title, customerId: null, recipientName: '' });
    expect(reused.selection.label).toBe('L2');
    expect(reused.selection.items.map((i) => i.priceCents)).toEqual([3000, 1400]);
  });

  describe('Criar orçamento', () => {
    it('itens marcados com o preço da lista até a validade (inclusive) e a cliente da seleção', async () => {
      const s = await generate({ productIds: ['p1', 'p2', 'p3'] });
      repos.products.save(product('p2', 'Chaveiro Rena', 16)); // preço mudou no catálogo
      clock.set('2026-12-11');
      expect(facade.quoteDraft(s.selection.id, [2, 3])).toEqual({
        customerId: 'c1',
        customerSearch: '',
        items: [
          { productId: 'p2', description: 'Chaveiro Rena', quantity: 1, unitPriceCents: 1400, hint: 'Preço da lista L1: R$ 14,00 cada' },
          { productId: 'p3', description: 'Topo de Bolo', quantity: 1, unitPriceCents: 3500, hint: 'Preço da lista L1: R$ 35,00 cada' }
        ]
      });
    });

    it('no dia seguinte à validade, o preço atual; produto excluído, sempre o da lista, como item livre', async () => {
      const s = await generate({ productIds: ['p1', 'p2'] });
      repos.products.save(product('p2', 'Chaveiro Rena', 16));
      repos.products.delete('p1');
      clock.set('2026-12-12');
      expect(facade.quoteDraft(s.selection.id, [1, 2]).items).toEqual([
        { productId: null, description: 'Papai Noel Porta-Doces', quantity: 1, unitPriceCents: 2800, hint: 'Preço da lista L1: R$ 28,00 cada' },
        { productId: 'p2', description: 'Chaveiro Rena', quantity: 1, unitPriceCents: 1600, hint: null }
      ]);
    });

    it('cliente excluída ou nome digitado: a busca vem preenchida para escolher ou cadastrar', async () => {
      const free = await generate({ customerId: null, recipientName: 'Juliana Prado' });
      expect(facade.quoteDraft(free.selection.id, [1])).toMatchObject({ customerId: null, customerSearch: 'Juliana Prado' });
      const withCustomer = await generate();
      repos.customers.delete('c1');
      expect(facade.quoteDraft(withCustomer.selection.id, [1])).toMatchObject({ customerId: null, customerSearch: 'Camila Andrade Souza' });
      expect(() => facade.quoteDraft(withCustomer.selection.id, [])).toThrow('Marque os itens');
    });
  });

  it('fixadas primeiro, depois da mais nova para a mais antiga; busca por título, cliente ou código', async () => {
    const l1 = await generate({ title: 'Lembrancinhas', customerId: null, recipientName: 'Juliana' });
    await generate({ title: 'Ideias de Natal' });
    await generate({ title: 'Halloween', customerId: null, recipientName: '' });
    expect(facade.list().map((s) => s.label)).toEqual(['L3', 'L2', 'L1']);
    facade.setPinned(l1.selection.id, true);
    expect(facade.list().map((s) => s.label)).toEqual(['L1', 'L3', 'L2']);
    expect(facade.list('natal').map((s) => s.label)).toEqual(['L2']);
    expect(facade.list('camila').map((s) => s.label)).toEqual(['L2']);
    expect(facade.list('juliána').map((s) => s.label)).toEqual(['L1']);
    expect(facade.list('L3').map((s) => s.label)).toEqual(['L3']);
    expect(facade.list('2').map((s) => s.label)).toEqual(['L2']);
  });

  it('Abrir conversa: WhatsApp da cliente com a legenda; sem cliente, só o texto', async () => {
    const s = await generate();
    await facade.openConversation(s.selection.id);
    const free = await generate({ customerId: null, recipientName: 'Juliana' });
    await facade.openConversation(free.selection.id);
    expect(whatsapp.urls[0]).toBe(
      `https://api.whatsapp.com/send?phone=5511988887777&text=${encodeURIComponent('Oi Camila! Separei algumas ideias de Natal para você. É só tocar em "Quero este" no que gostar (ou me mandar o número do item).')}`
    );
    expect(whatsapp.urls[1]).toMatch(/^https:\/\/api\.whatsapp\.com\/send\?text=Oi%20Juliana!/);
  });

  it('Mostrar na pasta e Abrir PDF usam o arquivo da seleção', async () => {
    const s = await generate();
    await facade.showInFolder(s.selection.id);
    await facade.openPdf(s.selection.id);
    expect(files.shown).toEqual(['Ideias de Natal - Camila - L1.pdf']);
    expect(files.opened).toEqual(['Ideias de Natal - Camila - L1.pdf']);
  });
});
