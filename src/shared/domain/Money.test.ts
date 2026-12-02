import { describe, expect, it } from 'vitest';
import { Money } from './Money';

describe('Money', () => {
  it('converte reais para centavos sem erro de ponto flutuante', () => {
    expect(Money.fromReais(108.9).cents).toBe(10890);
    expect(Money.fromReais(0.1).add(Money.fromReais(0.2)).cents).toBe(30);
  });

  it('calcula porcentagens arredondando para o centavo', () => {
    expect(Money.fromReais(76).percentage(50).cents).toBe(3800);
    expect(Money.fromCents(333).percentage(10).cents).toBe(33);
  });

  it('formata em reais (pt-BR)', () => {
    expect(Money.fromReais(1234.5).format().replace(/\s/g, ' ')).toBe('R$ 1.234,50');
  });

  it('rejeita valores não numéricos', () => {
    expect(() => Money.fromReais(Number.NaN)).toThrow('Valor monetário inválido.');
  });
});
