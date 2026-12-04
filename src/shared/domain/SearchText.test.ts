import { describe, expect, it } from 'vitest';
import { digitsOnly, normalizeSearchText } from './SearchText';

describe('SearchText', () => {
  it('normaliza para comparar: sem acentos, minúsculo e com espaços simples', () => {
    expect(normalizeSearchText('  Decoração   ÚNICA ')).toBe('decoracao unica');
    expect(normalizeSearchText('João')).toBe('joao');
    expect(normalizeSearchText(null)).toBe('');
  });

  it('extrai só os dígitos', () => {
    expect(digitsOnly('(11) 99999-8888')).toBe('11999998888');
    expect(digitsOnly(undefined)).toBe('');
  });
});
