import { describe, expect, expectTypeOf, it } from 'vitest';
import { Money } from '@shared/domain/Money';
import { CatalogMessages } from './CatalogMessages';
import { Product } from './Product';

const nbsp = (s: string) => s.replace(/\u00a0/g, ' ');

const make = (id: string, name: string, category: string, reais: number, description = '') =>
  Product.create({ id, name, category, price: Money.fromReais(reais), image: '', description, internalNotes: 'interno', tags: ['Ponta de estoque', 'Natal'] });

describe('CatalogMessages', () => {
  it('monta a mensagem individual sem informações internas', () => {
    const msg = nbsp(CatalogMessages.singleProduct(make('1', 'Chaveiro', 'Chaveiros', 12, 'Escolha 2 cores!'), 'Ateliê Exemplo 3D'));
    expect(msg).toBe('✨ *Chaveiro* ✨\n📝 Escolha 2 cores!\n💰 *Valor:* R$ 12,00\n🎨 _Feito sob encomenda na Ateliê Exemplo 3D!_');
    expect(msg).not.toContain('interno');
    expect(msg).not.toContain('Ponta de estoque');
    expect(msg).not.toContain('Natal');
  });

  it('sem nome do ateliê, os textos ficam sem ele', () => {
    expect(CatalogMessages.singleProduct(make('1', 'Chaveiro', 'Chaveiros', 12))).toMatch(/🎨 _Feito sob encomenda!_$/);
    expect(CatalogMessages.fullCatalog([make('1', 'Chaveiro', 'Chaveiros', 12)], [])).toMatch(/^🛍️ \*CATÁLOGO\* 🛍️\n/);
    expect(CatalogMessages.fullCatalog([make('1', 'Chaveiro', 'Chaveiros', 12)], [], 'Ateliê Exemplo 3D')).toMatch(/^🛍️ \*CATÁLOGO — Ateliê Exemplo 3D\* 🛍️\n/);
  });

  it('agrupa a lista completa por categoria, na ordem do cadastro', () => {
    const order = ['Chaveiros', 'Kits', 'Decoração', 'Utilidades'];
    const products = [make('1', 'Kit Dino', 'Kits', 38), make('2', 'Chaveiro', 'Chaveiros', 12), make('3', 'Pião', 'Brinquedos', 15)];
    const msg = nbsp(CatalogMessages.fullCatalog(products, order));
    expect(msg.indexOf('*CHAVEIROS*')).toBeLessThan(msg.indexOf('*KITS*'));
    // Categoria fora do cadastro vai ao fim, mas não some.
    expect(msg.indexOf('*KITS*')).toBeLessThan(msg.indexOf('*BRINQUEDOS*'));
    expect(msg).toContain('• *Kit Dino* — *R$ 38,00*');
    expect(msg).not.toContain('DECORAÇÃO');
    // Etiquetas são organização interna: nunca vão para a cliente.
    expect(msg).not.toContain('Ponta de estoque');
    expect(msg).not.toContain('Natal');
  });

  it('os textos de venda recebem um tipo sem etiquetas', () => {
    expectTypeOf<Parameters<typeof CatalogMessages.singleProduct>[0]>().not.toHaveProperty('tags');
    expectTypeOf<Parameters<typeof CatalogMessages.fullCatalog>[0][number]>().not.toHaveProperty('tags');
  });
});
