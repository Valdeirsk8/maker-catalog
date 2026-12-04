import { describe, expectTypeOf, it } from 'vitest';
import type { ProductDTO } from '../application/CatalogService';
import type { generateProductCard } from './productCardImage';

describe('card promocional', () => {
  it('recebe um tipo sem etiquetas nem anotações internas (a imagem vai para a cliente)', () => {
    type CardInput = Parameters<typeof generateProductCard>[0];
    expectTypeOf<CardInput>().not.toHaveProperty('tags');
    expectTypeOf<CardInput>().not.toHaveProperty('internalNotes');
    // Um produto completo continua servindo (as etiquetas só não são lidas).
    expectTypeOf<ProductDTO>().toMatchTypeOf<CardInput>();
  });
});
