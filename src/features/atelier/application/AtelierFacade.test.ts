import { describe, expect, it } from 'vitest';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import type { AtelierProfileRepository } from '../domain/AtelierProfileRepository';
import { InMemoryAtelierProfileRepository } from '../infrastructure/InMemoryAtelierProfileRepository';
import { SqliteAtelierProfileRepository } from '../infrastructure/SqliteAtelierProfileRepository';
import { AtelierFacade } from './AtelierFacade';

describe.each<[string, () => AtelierProfileRepository]>([
  ['em memória', () => new InMemoryAtelierProfileRepository()],
  ['SQLite', () => new SqliteAtelierProfileRepository(SqliteDatabase.open(':memory:'))]
])('AtelierFacade (%s)', (_name, makeRepo) => {
  it('começa sem WhatsApp e com validade de 7 dias', () => {
    expect(new AtelierFacade(makeRepo()).profile()).toEqual({
      brandName: '',
      brandPixName: '',
      whatsappPhone: '',
      whatsappFormatted: '',
      quoteValidityDays: 7,
      pixKeyType: '',
      pixKey: '',
      pixName: '',
      pixCity: '',
      hasPix: false,
      depositPercent: 50,
      signature: ''
    });
  });

  it('grava os dados do ateliê e o WhatsApp sozinho (o modal da seleção pede só ele)', () => {
    const repo = makeRepo();
    const atelier = new AtelierFacade(repo);
    expect(atelier.saveProfile({ whatsappPhone: '+55 (66) 99632-9017', quoteValidityDays: 10 })).toMatchObject({
      whatsappPhone: '66996329017',
      whatsappFormatted: '(66) 99632-9017',
      quoteValidityDays: 10
    });
    expect(atelier.saveWhatsApp('11 98888-7777')).toMatchObject({ whatsappPhone: '11988887777', quoteValidityDays: 10 });
    expect(new AtelierFacade(repo).profile().whatsappPhone).toBe('11988887777');
  });

  it('recusa WhatsApp incompleto (e vazio, quando é o pedido do modal) e validade fora de 1 a 60', () => {
    const atelier = new AtelierFacade(makeRepo());
    expect(() => atelier.saveWhatsApp('')).toThrow('completo, com DDD');
    expect(() => atelier.saveWhatsApp('9963-2901')).toThrow('completo, com DDD');
    expect(() => atelier.saveProfile({ whatsappPhone: '', quoteValidityDays: 61 })).toThrow('de 1 a 60 dias');
    expect(atelier.profile().quoteValidityDays).toBe(7);
  });

  it('grava o Pix, o sinal e a assinatura; o WhatsApp sozinho não apaga o Pix', () => {
    const repo = makeRepo();
    const atelier = new AtelierFacade(repo);
    atelier.saveProfile({
      whatsappPhone: '',
      quoteValidityDays: 7,
      pixKeyType: 'cnpj',
      pixKey: '11.222.333/0001-81',
      pixName: 'atelie exemplo 3d',
      pixCity: 'Sinop',
      depositPercent: 40,
      signature: 'Vanessa'
    });
    atelier.saveWhatsApp('(66) 99632-9017');
    expect(new AtelierFacade(repo).profile()).toMatchObject({
      whatsappPhone: '66996329017',
      pixKeyType: 'cnpj',
      pixKey: '11222333000181',
      pixName: 'ATELIE EXEMPLO 3D',
      pixCity: 'SINOP',
      hasPix: true,
      depositPercent: 40,
      signature: 'Vanessa'
    });
    // Apagar a chave desliga o Pix.
    expect(atelier.saveProfile({ whatsappPhone: '66996329017', quoteValidityDays: 7, pixKey: '' })).toMatchObject({ hasPix: false, pixKey: '' });
  });

  it('checkPix mostra como nome e cidade vão no Pix, o problema da chave e o aviso de CPF/Celular, sem recusar', () => {
    const atelier = new AtelierFacade(makeRepo());
    expect(atelier.checkPix({ pixKeyType: 'cpf', pixKey: '529.982.247-25', pixName: 'Vanessa Araújo', pixCity: 'Cuiabá' })).toEqual({
      name: 'VANESSA ARAUJO',
      city: 'CUIABA',
      error: null,
      warning: 'A chave vai em todas as cobranças: prefira chave aleatória, e-mail ou CNPJ.'
    });
    expect(atelier.checkPix({ pixKeyType: 'cpf', pixKey: '123', pixName: 'Vanessa', pixCity: 'Sinop' }).error).toContain('CPF inválida');
    expect(atelier.checkPix({ pixKeyType: 'email', pixKey: '', pixName: '', pixCity: '' })).toEqual({ name: '', city: '', error: null, warning: null });
  });

  it('testPix: Pix de R$ 0,01 com txid MCTESTE, com os dados do formulário (antes de salvar)', () => {
    const atelier = new AtelierFacade(makeRepo());
    const test = atelier.testPix({ pixKeyType: 'email', pixKey: 'meuatelie@gmail.com', pixName: 'ATELIE EXEMPLO 3D', pixCity: 'Sinop' });
    expect(test).toMatchObject({ amountCents: 1, txid: 'MCTESTE' });
    expect(test.code).toContain('54040.01');
    expect(test.code).toContain('0507MCTESTE');
    expect(atelier.profile().hasPix).toBe(false);
    expect(() => atelier.testPix({ pixKeyType: 'email', pixKey: '', pixName: 'X', pixCity: 'Y' })).toThrow('Informe a chave Pix');
  });
});
