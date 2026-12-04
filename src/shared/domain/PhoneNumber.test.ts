import { describe, expect, it } from 'vitest';
import { PhoneNumber } from './PhoneNumber';

describe('PhoneNumber', () => {
  it('grava só os dígitos', () => {
    expect(PhoneNumber.digits('(11) 99999-8888')).toBe('11999998888');
    expect(PhoneNumber.digits(null)).toBe('');
  });

  it.each([
    ['', true],
    ['(11) 99999-8888', true],
    ['(11) 3333-4444', true],
    ['+55 11 99999-8888', true],
    ['55 11 3333-4444', true],
    ['9999-8888', false],
    ['44 11 99999-8888', false],
    ['119999988881', false]
  ])('%s é válido? %s', (raw, valid) => {
    expect(PhoneNumber.isValid(raw)).toBe(valid);
  });

  it('formata com DDD e tira o 55 do país', () => {
    expect(PhoneNumber.format('11999998888')).toBe('(11) 99999-8888');
    expect(PhoneNumber.format('1133334444')).toBe('(11) 3333-4444');
    expect(PhoneNumber.format('5511999998888')).toBe('(11) 99999-8888');
    expect(PhoneNumber.format('')).toBe('');
    expect(PhoneNumber.format('99998888')).toBe('99998888'); // dado antigo fora do padrão aparece como está
  });

  it('DDD 55 (RS) não é confundido com o código do país', () => {
    expect(PhoneNumber.key('55999998888')).toBe('55999998888');
    expect(PhoneNumber.key('5555999998888')).toBe('55999998888');
    expect(PhoneNumber.format('55999998888')).toBe('(55) 99999-8888');
  });
});
