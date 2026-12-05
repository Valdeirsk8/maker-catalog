import { beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { ImmediateUnitOfWork, SequentialIdGenerator } from '@shared/testing/doubles';
import type { CatalogCategoryRepository } from '../domain/CatalogCategoryRepository';
import type { ProductRepository } from '../domain/ProductRepository';
import { InMemoryCatalogCategoryRepository } from '../infrastructure/InMemoryCatalogCategoryRepository';
import { InMemoryProductRepository } from '../infrastructure/InMemoryProductRepository';
import { SqliteCatalogCategoryRepository } from '../infrastructure/SqliteCatalogCategoryRepository';
import { SqliteProductRepository } from '../infrastructure/SqliteProductRepository';
import { CatalogFacade } from './CatalogFacade';
import type { SaveProductInput } from './CatalogService';
import { Money } from '@shared/domain/Money';
import { Product } from '../domain/Product';
import { AtelierProfile } from '@features/atelier/domain/AtelierProfile';
import { InMemoryAtelierProfileRepository } from '@features/atelier/infrastructure/InMemoryAtelierProfileRepository';

const input = (over: Partial<SaveProductInput> = {}): SaveProductInput => ({
  name: 'Chaveiro Nome',
  category: 'Chaveiros',
  priceCents: 1200,
  image: '',
  description: 'Escolha 2 cores!',
  internalNotes: '35min | 12g PLA',
  ...over
});

interface Repos {
  products: ProductRepository;
  categories: CatalogCategoryRepository;
  uow: UnitOfWork;
}

const stored = (id: string, tags: string[]) =>
  Product.create({ id, name: 'Guardado', category: 'Chaveiros', price: Money.fromReais(10), image: '', description: '', internalNotes: '', tags });

describe.each<[string, () => Repos]>([
  [
    'em memória',
    () => ({ products: new InMemoryProductRepository(), categories: new InMemoryCatalogCategoryRepository(), uow: new ImmediateUnitOfWork() })
  ],
  [
    'SQLite',
    () => {
      const db = SqliteDatabase.open(':memory:');
      return { products: new SqliteProductRepository(db), categories: new SqliteCatalogCategoryRepository(db), uow: db };
    }
  ]
])('CatalogFacade (%s)', (_name, makeRepos) => {
  let catalog: CatalogFacade;
  let repos: Repos;
  let atelier: InMemoryAtelierProfileRepository;

  beforeEach(() => {
    repos = makeRepos();
    atelier = new InMemoryAtelierProfileRepository();
    catalog = new CatalogFacade(repos.products, repos.categories, new SequentialIdGenerator('prod'), repos.uow, atelier);
  });

  it('cadastra produtos e lista o mais recente primeiro', () => {
    catalog.save(input({ name: 'Primeiro' }));
    catalog.save(input({ name: 'Segundo' }));
    expect(catalog.list().map((p) => p.name)).toEqual(['Segundo', 'Primeiro']);
  });

  it('edita mantendo a posição na lista', () => {
    const first = catalog.save(input({ name: 'Primeiro' }));
    catalog.save(input({ name: 'Segundo' }));
    catalog.save(input({ id: first.id, name: 'Primeiro editado', priceCents: 1500 }));
    expect(catalog.list().map((p) => [p.name, p.priceCents])).toEqual([
      ['Segundo', 1200],
      ['Primeiro editado', 1500]
    ]);
  });

  it('filtra por categoria e texto', () => {
    catalog.save(input({ name: 'Kit Colorir Dino', category: 'Kits' }));
    catalog.save(input({ name: 'Chaveiro' }));
    expect(catalog.list({ category: 'Kits' }).map((p) => p.name)).toEqual(['Kit Colorir Dino']);
    expect(catalog.list({ search: 'dino' })).toHaveLength(1);
  });

  it('exclui produtos', () => {
    const p = catalog.save(input());
    catalog.remove(p.id);
    expect(catalog.list()).toEqual([]);
    expect(catalog.get(p.id)).toBeNull();
  });

  it('recusa editar produto inexistente e catálogo vazio para a lista', () => {
    expect(() => catalog.save(input({ id: 'nao-existe' }))).toThrow('Produto não encontrado');
    expect(() => catalog.fullCatalogText()).toThrow('Seu catálogo ainda está vazio!');
  });

  it('gera o texto de compartilhamento do produto', () => {
    const p = catalog.save(input());
    expect(catalog.productShareText(p.id)).toContain('*Chaveiro Nome*');
  });

  it('os textos usam o nome do ateliê salvo nos Dados do ateliê (e ficam sem ele enquanto não há nome)', () => {
    const p = catalog.save(input());
    expect(catalog.productShareText(p.id)).toMatch(/_Feito sob encomenda!_$/);
    atelier.save(AtelierProfile.create({ whatsappPhone: '', quoteValidityDays: 7, brandName: 'Ateliê Exemplo 3D' }));
    expect(catalog.productShareText(p.id)).toMatch(/_Feito sob encomenda na Ateliê Exemplo 3D!_$/);
    expect(catalog.fullCatalogText()).toContain('*CATÁLOGO — Ateliê Exemplo 3D*');
  });

  it('vem com as categorias padrão da instalação', () => {
    expect(catalog.categories()).toEqual([
      { id: 'pcat_chaveiros', name: 'Chaveiros', isDefault: true, productCount: 0 },
      { id: 'pcat_kits', name: 'Kits', isDefault: true, productCount: 0 },
      { id: 'pcat_decoracao', name: 'Decoração', isDefault: true, productCount: 0 },
      { id: 'pcat_utilidades', name: 'Utilidades', isDefault: true, productCount: 0 }
    ]);
  });

  it('cadastra categorias novas e usa nos produtos, no filtro e na lista do WhatsApp', () => {
    const brinquedos = catalog.addCategory('  Brinquedos   Educativos ');
    expect(brinquedos).toMatchObject({ name: 'Brinquedos Educativos', isDefault: false, productCount: 0 });
    expect(catalog.categories().at(-1)?.name).toBe('Brinquedos Educativos');

    catalog.save(input({ name: 'Quebra-cabeça Dino', category: 'Brinquedos Educativos' }));
    catalog.save(input({ name: 'Chaveiro' }));
    expect(catalog.list({ category: 'Brinquedos Educativos' }).map((p) => p.name)).toEqual(['Quebra-cabeça Dino']);
    expect(catalog.categories().find((c) => c.id === brinquedos.id)?.productCount).toBe(1);

    const text = catalog.fullCatalogText();
    expect(text.indexOf('*CHAVEIROS*')).toBeLessThan(text.indexOf('*BRINQUEDOS EDUCATIVOS*'));
  });

  it('só aceita produtos em categorias cadastradas', () => {
    expect(() => catalog.save(input({ category: 'Brinquedos' }))).toThrow('Categoria não encontrada');
    expect(() => catalog.save(input({ category: '  ' }))).toThrow('Escolha uma categoria.');
  });

  it('não aceita nome vazio, longo demais ou repetido', () => {
    expect(() => catalog.addCategory('  ')).toThrow('Informe o nome da categoria.');
    expect(() => catalog.addCategory('x'.repeat(31))).toThrow('até 30 caracteres');
    expect(() => catalog.addCategory('decoração')).toThrow('Já existe a categoria "Decoração".');
  });

  it('renomeia uma categoria da usuária e leva os produtos junto', () => {
    const c = catalog.addCategory('Brinquedos');
    const p = catalog.save(input({ name: 'Pião', category: 'Brinquedos' }));
    catalog.addCategory('Luminárias');

    expect(() => catalog.renameCategory(c.id, 'LUMINÁRIAS')).toThrow('Já existe');
    expect(catalog.renameCategory(c.id, 'Brinquedos 3D')).toMatchObject({ name: 'Brinquedos 3D', productCount: 1 });
    expect(catalog.get(p.id)?.category).toBe('Brinquedos 3D');
  });

  it('só exclui categorias sem produtos e protege as padrão', () => {
    const c = catalog.addCategory('Brinquedos');
    const p = catalog.save(input({ name: 'Pião', category: 'Brinquedos' }));
    expect(() => catalog.removeCategory(c.id)).toThrow('A categoria "Brinquedos" tem 1 produto. Mude a categoria deles antes de excluir.');

    catalog.save(input({ id: p.id, name: 'Pião', category: 'Kits' }));
    catalog.removeCategory(c.id);
    expect(catalog.categories().map((x) => x.name)).not.toContain('Brinquedos');

    expect(() => catalog.renameCategory('pcat_kits', 'Kits Infantis')).toThrow('As categorias padrão não podem ser alteradas');
    expect(() => catalog.removeCategory('pcat_utilidades')).toThrow('As categorias padrão não podem ser alteradas');
    expect(() => catalog.removeCategory('nao-existe')).toThrow('Categoria não encontrada.');
  });

  describe('etiquetas', () => {
    const tagsOf = (id: string) => catalog.get(id)?.tags;

    it('grava, lê de volta e mantém as etiquetas ao editar outros campos', () => {
      const p = catalog.save(input({ tags: ['Natal', 'Lembrancinha'] }));
      expect(p.tags).toEqual(['Natal', 'Lembrancinha']);
      catalog.save(input({ id: p.id, name: 'Outro nome', tags: ['Natal', 'Lembrancinha'] }));
      expect(tagsOf(p.id)).toEqual(['Natal', 'Lembrancinha']);
      expect(catalog.list()[0]!.tags).toEqual(['Natal', 'Lembrancinha']);
      // Quem chama sem `tags` (código antigo) grava sem etiquetas.
      expect(catalog.save(input()).tags).toEqual([]);
    });

    it('a grafia que vale é a de outros produtos, depois a sugestão, ignorando o próprio produto', () => {
      catalog.save(input({ name: 'A', tags: ['Natal'] }));
      expect(catalog.save(input({ name: 'B', tags: ['#natal', 'Pascoa', 'ani'] })).tags).toEqual(['Natal', 'Páscoa', 'ani']);

      const unico = catalog.save(input({ name: 'Único', tags: ['Natalino'] }));
      expect(catalog.save(input({ id: unico.id, name: 'Único', tags: ['NATALINO'] })).tags).toEqual(['NATALINO']);
    });

    it('corrigir "natal" para "Natal" no único produto que a usa grava "Natal"', () => {
      // Grafia antiga gravada (por exemplo, vinda de um backup): o próprio produto não conta.
      repos.products.save(stored('velho', ['natal', 'Infantil']));
      catalog.save(input({ id: 'velho', tags: ['Natal', 'Infantil'] }));
      expect(tagsOf('velho')).toEqual(['Natal', 'Infantil']);
      // Com outro produto usando "natal", essa grafia é que vale.
      repos.products.save(stored('outro', ['natal']));
      expect(catalog.save(input({ tags: ['NATAL'] })).tags).toEqual(['natal']);
    });

    it('lista as etiquetas com a contagem do catálogo inteiro e quantos estão sem etiqueta', () => {
      catalog.save(input({ name: 'A', tags: ['Natal', 'Lembrancinha'] }));
      catalog.save(input({ name: 'B', tags: ['Lembrancinha'] }));
      catalog.save(input({ name: 'C', category: 'Kits' }));
      expect(catalog.tags()).toEqual({
        tags: [
          { name: 'Lembrancinha', key: 'lembrancinha', productCount: 2 },
          { name: 'Natal', key: 'natal', productCount: 1 }
        ],
        untaggedCount: 1
      });
    });

    it('filtra por qualquer uma das etiquetas (cada produto uma vez), soma com categoria e busca, e "Sem etiqueta" exclui as etiquetas', () => {
      catalog.save(input({ name: 'Rena', tags: ['Natal', 'Lembrancinha'] }));
      catalog.save(input({ name: 'Estrela', tags: ['Natal'] }));
      catalog.save(input({ name: 'Kit Dino', category: 'Kits', priceCents: 4500, tags: ['Natal', 'Lembrancinha'] }));
      catalog.save(input({ name: 'Coelho', tags: ['Páscoa'] }));
      catalog.save(input({ name: 'Ovo Kit', category: 'Kits', tags: ['Páscoa'] }));
      catalog.save(input({ name: 'Ovo Natalino', tags: ['Natal', 'Páscoa'] }));
      catalog.save(input({ name: 'Topo' }));
      const names = (f: Parameters<typeof catalog.list>[0]) => catalog.list(f).map((p) => p.name);
      // Natal OU Páscoa: quem tem as duas aparece uma vez só.
      expect(names({ tags: ['natal', 'pascoa'] })).toEqual(['Ovo Natalino', 'Ovo Kit', 'Coelho', 'Kit Dino', 'Estrela', 'Rena']);
      expect(names({ tags: ['lembrancinha', 'pascoa'] })).toEqual(['Ovo Natalino', 'Ovo Kit', 'Coelho', 'Kit Dino', 'Rena']);
      // (Natal OU Páscoa) E categoria, preço e busca.
      expect(names({ tags: ['natal', 'pascoa'], category: 'Kits' })).toEqual(['Ovo Kit', 'Kit Dino']);
      expect(names({ tags: ['natal', 'pascoa'], category: 'Kits', maxPriceCents: 2000 })).toEqual(['Ovo Kit']);
      expect(names({ tags: ['natal', 'pascoa'], search: 'ovo' })).toEqual(['Ovo Natalino', 'Ovo Kit']);
      expect(names({ tags: ['natal'], search: 'estrela' })).toEqual(['Estrela']);
      expect(names({ untaggedOnly: true })).toEqual(['Topo']);
      expect(names({ search: 'natal' })).toEqual(['Ovo Natalino', 'Kit Dino', 'Estrela', 'Rena']);
      expect(() => catalog.list({ tags: ['natal'], untaggedOnly: true })).toThrow('não os dois');
    });

    it('renomeia em todos os produtos; só a grafia também vale', () => {
      const a = catalog.save(input({ name: 'A', tags: ['pascoa', 'Infantil'] }));
      const b = catalog.save(input({ name: 'B', tags: ['Infantil', 'Pascoa2'] }));
      catalog.renameTag('pascoa2', 'Coelhinho');
      expect(tagsOf(b.id)).toEqual(['Infantil', 'Coelhinho']);

      catalog.save(input({ id: a.id, name: 'A', tags: ['pascoa', 'Infantil'] }));
      expect(tagsOf(a.id)).toEqual(['Páscoa', 'Infantil']); // a sugestão vale ao salvar
      const renamed = catalog.renameTag('pascoa', 'PÁSCOA');
      expect(renamed).toEqual({ name: 'PÁSCOA', key: 'pascoa', productCount: 1 });
      expect(tagsOf(a.id)).toEqual(['PÁSCOA', 'Infantil']);
    });

    it('renomear para um nome que já existe junta as duas, sem duplicar em quem tinha as duas', () => {
      const both = catalog.save(input({ name: 'Ambas', tags: ['Natalino', 'Infantil', 'Natal'] }));
      const old = catalog.save(input({ name: 'Antiga', tags: ['Natalino'] }));
      const fresh = catalog.save(input({ name: 'Nova', tags: ['Natal'] }));
      expect(catalog.renameTag('natalino', 'natal')).toEqual({ name: 'Natal', key: 'natal', productCount: 3 });
      expect(tagsOf(both.id)).toEqual(['Infantil', 'Natal']);
      expect(tagsOf(old.id)).toEqual(['Natal']);
      expect(tagsOf(fresh.id)).toEqual(['Natal']);
      expect(catalog.tags().tags.map((t) => t.key)).not.toContain('natalino');
    });

    it('recusa renomear etiqueta inexistente, nome vazio ou longo demais', () => {
      catalog.save(input({ tags: ['Natal'] }));
      expect(() => catalog.renameTag('nao-existe', 'X')).toThrow('Etiqueta não encontrada');
      expect(() => catalog.renameTag('natal', ' # ')).toThrow('Informe o nome da etiqueta.');
      expect(() => catalog.renameTag('natal', 'x'.repeat(31))).toThrow('até 30 caracteres');
    });

    it('tira de todos e a etiqueta some da lista', () => {
      const a = catalog.save(input({ name: 'A', tags: ['Natal', 'Infantil'] }));
      catalog.save(input({ name: 'B', tags: ['Natal'] }));
      expect(catalog.removeTag('natal')).toBe(2);
      expect(tagsOf(a.id)).toEqual(['Infantil']);
      expect(catalog.tags()).toEqual({ tags: [{ name: 'Infantil', key: 'infantil', productCount: 1 }], untaggedCount: 1 });
      expect(catalog.removeTag('natal')).toBe(0);
    });

    it('etiquetar em lote: tira antes de pôr e deixa de fora quem passaria de 8', () => {
      const eight = Array.from({ length: 8 }, (_, i) => `T${i + 1}`);
      const ids = ['A', 'B', 'C'].map((name) => catalog.save(input({ name, tags: name === 'A' ? ['Natal'] : [] })).id);
      const full = catalog.save(input({ name: 'Cheio', tags: eight })).id;

      expect(catalog.bulkTag({ productIds: [...ids, full], add: ['lembrancinha'], remove: [] })).toEqual({ updated: 3, skipped: 1 });
      expect(tagsOf(ids[0]!)).toEqual(['Natal', 'Lembrancinha']);
      expect(tagsOf(ids[1]!)).toEqual(['Lembrancinha']);
      expect(tagsOf(full)).toEqual(eight);

      // Tirando uma na mesma operação, cabe.
      expect(catalog.bulkTag({ productIds: [full], add: ['Natal'], remove: ['t1'] })).toEqual({ updated: 1, skipped: 0 });
      expect(tagsOf(full)).toEqual([...eight.slice(1), 'Natal']);

      expect(catalog.bulkTag({ productIds: [...ids, full], add: [], remove: ['natal'] })).toEqual({ updated: 4, skipped: 0 });
      expect(catalog.tags().tags.map((t) => t.key)).not.toContain('natal');
    });

    it('excluir o produto leva as etiquetas junto', () => {
      const p = catalog.save(input({ tags: ['Natal'] }));
      catalog.remove(p.id);
      expect(catalog.tags()).toEqual({ tags: [], untaggedCount: 0 });
    });
  });
});
