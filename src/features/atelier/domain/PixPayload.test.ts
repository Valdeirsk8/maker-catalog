import { describe, expect, it } from 'vitest';
import { PixKey } from './PixKey';
import { crc16, PixPayload, pixText } from './PixPayload';

const base = { key: 'nessadaia@gmail.com', name: 'NESSADAIA MAKER 3D', city: 'SINOP', txid: 'NDord1' };

describe('PixPayload', () => {
  it('CRC-16/CCITT-FALSE: vetor padrão e o exemplo do manual do BR Code', () => {
    expect(crc16('123456789')).toBe('29B1');
    // Manual do BR Code (Banco Central): Pix estático sem valor.
    expect(
      PixPayload.build({ key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA', amountCents: 0, txid: '***' })
    ).toBe('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D');
  });

  it('orçamento de R$ 108,00 com sinal de 50%: campo 54 = 54.00, chave, nome e txid; CRC confere', () => {
    const code = PixPayload.build({ ...base, amountCents: 5400 });
    expect(code).toBe('00020126410014br.gov.bcb.pix0119nessadaia@gmail.com520400005303986540554.005802BR5918NESSADAIA MAKER 3D6005SINOP62100506NDord16304CD26');
    expect(PixPayload.isValid(code)).toBe(true);
    expect(code).toContain('540554.00');
    expect(code).not.toContain('0102'); // sem descrição (subcampo 02) e estático (sem 01 = 12)
    expect(code).not.toMatch(/^000201010212/);
    expect(PixPayload.isValid(code.replace('54.00', '55.00'))).toBe(false);
  });

  it('valor em centavos inteiros (sem erro de ponto flutuante); sem valor, o campo 54 sai', () => {
    expect(PixPayload.build({ ...base, amountCents: 1 })).toContain('54040.01');
    expect(PixPayload.build({ ...base, amountCents: 1999 })).toContain('540519.99');
    expect(PixPayload.build({ ...base, amountCents: 123456789 })).toContain('54101234567.89');
    expect(PixPayload.build({ ...base, amountCents: 0 })).not.toContain('5404');
  });

  it('recusa nome, cidade, chave, valor e txid fora dos limites', () => {
    expect(() => PixPayload.build({ ...base, name: 'A'.repeat(26), amountCents: 1 })).toThrow('Nome');
    expect(() => PixPayload.build({ ...base, name: '', amountCents: 1 })).toThrow('Nome');
    expect(() => PixPayload.build({ ...base, city: 'C'.repeat(16), amountCents: 1 })).toThrow('Cidade');
    expect(() => PixPayload.build({ ...base, city: 'SÃO PAULO', amountCents: 1 })).toThrow('Cidade');
    expect(() => PixPayload.build({ ...base, key: 'k'.repeat(78), amountCents: 1 })).toThrow('Chave');
    expect(() => PixPayload.build({ ...base, amountCents: -1 })).toThrow('Valor');
    expect(() => PixPayload.build({ ...base, amountCents: 1.5 })).toThrow('Valor');
    expect(() => PixPayload.build({ ...base, txid: 'ND-1', amountCents: 1 })).toThrow('Identificador');
    expect(() => PixPayload.build({ ...base, txid: 'N'.repeat(26), amountCents: 1 })).toThrow('Identificador');
  });

  it('txid: ND + até 23 letras e números do id do pedido; "***" se nada sobrar', () => {
    expect(PixPayload.txidFor('ord_1')).toBe('NDord1');
    expect(PixPayload.txidFor('3f2c9a1e-7b4d-4c8e-9a21-0d5e6f7a8b9c')).toBe('ND3f2c9a1e7b4d4c8e9a210d5');
    expect(PixPayload.txidFor('3f2c9a1e-7b4d-4c8e-9a21-0d5e6f7a8b9c')).toHaveLength(25);
    expect(PixPayload.txidFor('---')).toBe('***');
    expect(PixPayload.isValid(PixPayload.build({ ...base, txid: PixPayload.txidFor('3f2c9a1e-7b4d-4c8e-9a21-0d5e6f7a8b9c'), amountCents: 100 }))).toBe(true);
  });

  it('nome e cidade: sem acentos, maiúsculas, só A–Z 0–9 espaço . - / & e cortados no limite', () => {
    expect(pixText('Ateliê da Vanessa ❤️', 25)).toBe('ATELIE DA VANESSA');
    expect(pixText('  São   João d’Aliança ', 15)).toBe('SAO JOAO DALIAN');
    expect(pixText('Cuiabá', 15)).toBe('CUIABA');
    expect(pixText('Arte & Cia. 3D/MT', 25)).toBe('ARTE & CIA. 3D/MT');
    expect(pixText('Ünïcödé çedilha', 25)).toBe('UNICODE CEDILHA');
    expect(pixText('😀😀', 25)).toBe('');
    expect(pixText('Nome com espaço no corte X', 25)).toBe('NOME COM ESPACO NO CORTE');
  });
});

describe('PixKey', () => {
  it('CPF e CNPJ: só dígitos, com dígito verificador (CNPJ também alfanumérico)', () => {
    expect(PixKey.normalize('cpf', '529.982.247-25')).toBe('52998224725');
    expect(() => PixKey.normalize('cpf', '529.982.247-26')).toThrow('CPF inválida');
    expect(() => PixKey.normalize('cpf', '111.111.111-11')).toThrow('CPF inválida');
    expect(PixKey.normalize('cnpj', '11.222.333/0001-81')).toBe('11222333000181');
    expect(PixKey.normalize('cnpj', '12.abc.345/01de-35')).toBe('12ABC34501DE35');
    expect(() => PixKey.normalize('cnpj', '11.222.333/0001-82')).toThrow('CNPJ inválida');
  });

  it('e-mail em minúsculas, até 77 caracteres', () => {
    expect(PixKey.normalize('email', ' Nessadaia@Gmail.COM ')).toBe('nessadaia@gmail.com');
    expect(() => PixKey.normalize('email', 'sem-arroba.com')).toThrow('E-mail inválida');
    expect(() => PixKey.normalize('email', `${'a'.repeat(70)}@exemplo.com`)).toThrow('E-mail inválida');
  });

  it('celular: +55 + DDD + 9 dígitos; fixo de 10 dígitos é recusado', () => {
    expect(PixKey.normalize('phone', '(66) 99632-9017')).toBe('+5566996329017');
    expect(PixKey.normalize('phone', '+55 66 99632-9017')).toBe('+5566996329017');
    expect(() => PixKey.normalize('phone', '(66) 3532-9017')).toThrow('Número fixo');
    expect(() => PixKey.normalize('phone', '+55 66 3532-9017')).toThrow('Número fixo');
    expect(() => PixKey.normalize('phone', '(66) 89632-9017')).toThrow('Chave Celular');
    expect(() => PixKey.normalize('phone', '99632-9017')).toThrow('Chave Celular');
  });

  it('aleatória: UUID em minúsculas, com hífens (aceita colado sem hífens)', () => {
    expect(PixKey.normalize('random', '7F3C9A1E-7B4D-4C8E-9A21-0D5E6F7A9A21')).toBe('7f3c9a1e-7b4d-4c8e-9a21-0d5e6f7a9a21');
    expect(PixKey.normalize('random', '7f3c9a1e7b4d4c8e9a210d5e6f7a9a21')).toBe('7f3c9a1e-7b4d-4c8e-9a21-0d5e6f7a9a21');
    expect(() => PixKey.normalize('random', '7f3c9a1e-7b4d')).toThrow('aleatória inválida');
    expect(() => PixKey.normalize('random', '')).toThrow('Informe a chave Pix');
  });

  it('aviso para CPF e Celular (só avisa)', () => {
    expect(PixKey.warning('cpf')).toContain('prefira chave aleatória');
    expect(PixKey.warning('phone')).toContain('prefira chave aleatória');
    expect(PixKey.warning('email')).toBeNull();
    expect(PixKey.warning('')).toBeNull();
  });
});
