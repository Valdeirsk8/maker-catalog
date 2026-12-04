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

  beforeEach(() => {
    const repos = makeRepos();
    catalog = new CatalogFacade(repos.products, repos.categories, new SequentialIdGenerator('prod'), repos.uow);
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
});
