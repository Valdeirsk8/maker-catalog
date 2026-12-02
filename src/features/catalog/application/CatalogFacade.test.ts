import { beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { SequentialIdGenerator } from '@shared/testing/doubles';
import type { ProductRepository } from '../domain/ProductRepository';
import { InMemoryProductRepository } from '../infrastructure/InMemoryProductRepository';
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

describe.each<[string, () => ProductRepository]>([
  ['em memória', () => new InMemoryProductRepository()],
  ['SQLite', () => new SqliteProductRepository(SqliteDatabase.open(':memory:'))]
])('CatalogFacade (%s)', (_name, makeRepo) => {
  let catalog: CatalogFacade;

  beforeEach(() => {
    catalog = new CatalogFacade(makeRepo(), new SequentialIdGenerator('prod'));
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
});
