import { describe, expect, it } from 'vitest';
import { Money } from '@shared/domain/Money';
import { Product, type ProductProps } from './Product';

const base: ProductProps = {
  id: 'p1',
  name: '  Chaveiro Nome  ',
  category: 'Chaveiros',
  price: Money.fromReais(12),
  image: '',
  description: 'Bicolor',
  internalNotes: '35min | 12g PLA',
  tags: []
};

describe('Product', () => {
  it('normaliza espaços ao criar', () => {
    expect(Product.create(base).name).toBe('Chaveiro Nome');
  });

  it.each([
    [{ name: '   ' }, 'Informe o nome do produto ou kit.'],
    [{ category: '   ' }, 'Escolha uma categoria.'],
    [{ price: Money.fromReais(-1) }, 'O preço não pode ser negativo.'],
    [{ image: 'javascript:alert(1)' }, 'A foto deve ser um arquivo de imagem ou um link http(s).']
  ])('valida regras de negócio %#', (override, message) => {
    expect(() => Product.create({ ...base, ...override })).toThrow(message);
  });

  it('aceita fotos em data URL ou links http(s)', () => {
    expect(() => Product.create({ ...base, image: 'data:image/jpeg;base64,AAAA' })).not.toThrow();
    expect(() => Product.create({ ...base, image: 'https://exemplo.com/foto.png' })).not.toThrow();
  });

  it('busca por nome ou descrição, ignorando maiúsculas e acentos, e filtra categoria', () => {
    const p = Product.create(base);
    expect(Product.create({ ...base, name: 'Vaso Decoração' }).matches({ search: 'decoracao', category: 'Todas' })).toBe(true);
    expect(p.matches({ search: 'chaveiro', category: 'Todas' })).toBe(true);
    expect(p.matches({ search: 'BICOLOR', category: 'Chaveiros' })).toBe(true);
    expect(p.matches({ search: 'chaveiro', category: 'Kits' })).toBe(false);
    expect(p.matches({ search: 'dino' })).toBe(false);
    expect(p.matches()).toBe(true);
  });

  it('filtro de preço: "Até R$ X" inclui o próprio valor e soma com os outros filtros', () => {
    const p = Product.create(base); // R$ 12,00
    expect(p.matches({ maxPriceCents: 1200 })).toBe(true);
    expect(p.matches({ maxPriceCents: 1199 })).toBe(false);
    expect(p.matches({ maxPriceCents: 2000, search: 'chaveiro', category: 'Chaveiros' })).toBe(true);
    expect(p.matches({ maxPriceCents: 2000, category: 'Kits' })).toBe(false);
    expect(p.matches({ maxPriceCents: null })).toBe(true);
  });

  describe('etiquetas', () => {
    const tagged = (tags: string[]) => Product.create({ ...base, tags });

    it('normaliza, tira as repetidas sem erro e mantém a ordem informada', () => {
      expect(tagged(['  #Natal ', 'Lembrancinha', 'natal', 'NATAL', 'Infantil']).tags).toEqual(['Natal', 'Lembrancinha', 'Infantil']);
      expect(tagged(['Páscoa', 'pascoa']).tags).toEqual(['Páscoa']);
      expect(Product.create({ ...base, tags: undefined }).tags).toEqual([]);
    });

    it('recusa mais de 8 etiquetas ou uma com mais de 30 caracteres', () => {
      const nine = Array.from({ length: 9 }, (_, i) => `Etiqueta ${i + 1}`);
      expect(() => tagged(nine)).toThrow('Um produto pode ter até 8 etiquetas.');
      expect(() => tagged(nine.slice(0, 8))).not.toThrow();
      expect(() => tagged(['x'.repeat(31)])).toThrow('passa de 30 caracteres');
      expect(() => tagged(['x'.repeat(30)])).not.toThrow();
    });

    it('a busca por texto também encontra a etiqueta', () => {
      const rena = Product.create({ ...base, name: 'Chaveiro Rena', description: '', tags: ['Natal'] });
      expect(rena.matches({ search: 'natal' })).toBe(true);
      expect(rena.matches({ search: 'pascoa' })).toBe(false);
    });

    it('filtra por qualquer uma das etiquetas pedidas (pela chave) ou só as sem etiqueta', () => {
      const both = tagged(['Natal', 'Lembrancinha']);
      const natal = tagged(['Natal']);
      const pascoa = tagged(['Páscoa']);
      const none = tagged([]);
      expect(both.matches({ tags: ['natal', 'lembrancinha'] })).toBe(true);
      expect(natal.matches({ tags: ['natal', 'lembrancinha'] })).toBe(true);
      expect(pascoa.matches({ tags: ['natal', 'lembrancinha'] })).toBe(false);
      expect(none.matches({ tags: ['natal'] })).toBe(false);
      expect(none.matches({ tags: [] })).toBe(true);
      // Basta a segunda etiqueta pedida.
      expect(pascoa.matches({ tags: ['natal', 'pascoa'] })).toBe(true);
      expect(natal.matches({ tags: ['natal'], category: 'Kits' })).toBe(false);
      // Várias etiquetas (OU) somam (E) com categoria, preço e busca. O produto é um Chaveiro de R$ 12,00.
      const any = ['natal', 'pascoa'];
      expect(pascoa.matches({ tags: any, category: 'Chaveiros' })).toBe(true);
      expect(pascoa.matches({ tags: any, category: 'Kits' })).toBe(false);
      expect(pascoa.matches({ tags: any, maxPriceCents: 1200 })).toBe(true);
      expect(pascoa.matches({ tags: any, maxPriceCents: 1199 })).toBe(false);
      expect(pascoa.matches({ tags: any, search: 'chaveiro' })).toBe(true);
      expect(pascoa.matches({ tags: any, search: 'vaso' })).toBe(false);
      expect(none.matches({ untaggedOnly: true })).toBe(true);
      expect(natal.matches({ untaggedOnly: true })).toBe(false);
    });

    it('a cópia das propriedades não compartilha a lista de etiquetas', () => {
      const p = tagged(['Natal']);
      const props = p.toProps();
      (props.tags as string[]).push('Outra');
      expect(p.tags).toEqual(['Natal']);
      expect(Product.restore(props).tags).toEqual(['Natal', 'Outra']);
    });

    it('retag troca só as etiquetas e valida os limites', () => {
      const p = tagged(['Natal']);
      p.retag(['Infantil', '#infantil']);
      expect(p.tags).toEqual(['Infantil']);
      expect(p.name).toBe('Chaveiro Nome');
      expect(() => p.retag(Array.from({ length: 9 }, (_, i) => `T${i}`))).toThrow('até 8 etiquetas');
    });
  });
});
