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
  internalNotes: '35min | 12g PLA'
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
    expect(Product.create({ ...base, name: 'Vaso Decoração' }).matches('decoracao', 'Todas')).toBe(true);
    expect(p.matches('chaveiro', 'Todas')).toBe(true);
    expect(p.matches('BICOLOR', 'Chaveiros')).toBe(true);
    expect(p.matches('chaveiro', 'Kits')).toBe(false);
    expect(p.matches('dino', 'Todas')).toBe(false);
  });
});
