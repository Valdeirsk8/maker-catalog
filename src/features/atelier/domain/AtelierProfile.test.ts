import { describe, expect, it } from 'vitest';
import { AtelierProfile } from './AtelierProfile';

describe('AtelierProfile', () => {
  it('padrão: sem WhatsApp e validade de 7 dias', () => {
    expect(AtelierProfile.DEFAULT.hasWhatsApp).toBe(false);
    expect(AtelierProfile.DEFAULT.quoteValidityDays).toBe(7);
  });

  it('WhatsApp completo, com DDD (vazio é "ainda não cadastrado", mas incompleto é recusado)', () => {
    expect(AtelierProfile.isCompletePhone('')).toBe(false);
    expect(AtelierProfile.isCompletePhone('99632-9017')).toBe(false);
    expect(AtelierProfile.isCompletePhone('(66) 99632-9017')).toBe(true);
    expect(AtelierProfile.isCompletePhone('+55 66 99632-9017')).toBe(true);
    expect(AtelierProfile.isCompletePhone('(66) 3333-4444')).toBe(true);

    expect(() => AtelierProfile.create({ whatsappPhone: '9963-2901', quoteValidityDays: 7 })).toThrow('completo, com DDD');
    const p = AtelierProfile.create({ whatsappPhone: '+55 (66) 99632-9017', quoteValidityDays: 7 });
    expect(p.whatsappPhone).toBe('66996329017');
    expect(AtelierProfile.create({ whatsappPhone: '', quoteValidityDays: 7 }).hasWhatsApp).toBe(false);
  });

  it('validade de 1 a 60 dias', () => {
    expect(() => AtelierProfile.create({ whatsappPhone: '', quoteValidityDays: 0 })).toThrow('de 1 a 60 dias');
    expect(() => AtelierProfile.create({ whatsappPhone: '', quoteValidityDays: 61 })).toThrow('de 1 a 60 dias');
    expect(() => AtelierProfile.create({ whatsappPhone: '', quoteValidityDays: 2.5 })).toThrow('de 1 a 60 dias');
    expect(AtelierProfile.create({ whatsappPhone: '', quoteValidityDays: 60 }).quoteValidityDays).toBe(60);
    expect(AtelierProfile.create({ whatsappPhone: '', quoteValidityDays: 1 }).quoteValidityDays).toBe(1);
  });

  it('restore: o que estiver fora do formato volta ao padrão, sem recusar o resto', () => {
    const p = AtelierProfile.restore({ whatsappPhone: '123', quoteValidityDays: 99, pixKeyType: 'cpf', pixKey: '123', pixName: 'Vanessa', pixCity: 'Sinop', depositPercent: 0, signature: 'x'.repeat(121) });
    expect(p.toProps()).toEqual({ ...AtelierProfile.DEFAULT.toProps(), pixName: 'VANESSA', pixCity: 'SINOP' });
    expect(AtelierProfile.restore({ whatsappPhone: '66996329017', quoteValidityDays: 10 }).toProps()).toEqual({
      ...AtelierProfile.DEFAULT.toProps(),
      whatsappPhone: '66996329017',
      quoteValidityDays: 10
    });
  });

  it('padrão: sem nome do ateliê, sem chave nem recebedor do Pix, sinal de 50% e sem assinatura', () => {
    expect(AtelierProfile.DEFAULT.toProps()).toMatchObject({ brandName: '', pixKeyType: '', pixKey: '', pixName: '', pixCity: '', depositPercent: 50, signature: '' });
    expect(AtelierProfile.DEFAULT.hasPix).toBe(false);
    expect(AtelierProfile.DEFAULT.pixCode(5400, 'MCord1')).toBeNull();
  });

  it('chave, nome e cidade normalizados; sem chave nada é exigido', () => {
    const p = AtelierProfile.create({ whatsappPhone: '', quoteValidityDays: 7, pixKeyType: 'email', pixKey: 'Nessa@Gmail.com', pixName: 'Ateliê Nessa', pixCity: 'Sinop - MT' });
    expect(p.toProps()).toMatchObject({ pixKeyType: 'email', pixKey: 'nessa@gmail.com', pixName: 'ATELIE NESSA', pixCity: 'SINOP - MT' });
    expect(p.hasPix).toBe(true);
    expect(AtelierProfile.create({ whatsappPhone: '', quoteValidityDays: 7, pixKeyType: 'cpf', pixKey: '  ', pixCity: '' }).hasPix).toBe(false);
  });

  it('com chave: tipo, nome e cidade obrigatórios (vazios depois de ajustados são recusados)', () => {
    const base = { whatsappPhone: '', quoteValidityDays: 7, pixKeyType: 'email', pixKey: 'nessa@gmail.com', pixName: 'Nessa', pixCity: 'Sinop' };
    expect(() => AtelierProfile.create({ ...base, pixKeyType: '' })).toThrow('tipo da chave');
    expect(() => AtelierProfile.create({ ...base, pixName: '🙂' })).toThrow('nome do recebedor');
    expect(() => AtelierProfile.create({ ...base, pixCity: '   ' })).toThrow('cidade do Pix');
    expect(() => AtelierProfile.create({ ...base, pixKeyType: 'phone', pixKey: '(66) 3532-9017' })).toThrow('Número fixo');
  });

  it('sinal de 1% a 100% e assinatura de até 120 caracteres', () => {
    const base = { whatsappPhone: '', quoteValidityDays: 7 };
    expect(() => AtelierProfile.create({ ...base, depositPercent: 0 })).toThrow('1% a 100%');
    expect(() => AtelierProfile.create({ ...base, depositPercent: 101 })).toThrow('1% a 100%');
    expect(() => AtelierProfile.create({ ...base, signature: 'x'.repeat(121) })).toThrow('até 120 caracteres');
    expect(AtelierProfile.create({ ...base, depositPercent: 30, signature: '  Vanessa · Ateliê Exemplo 3D  ' }).toProps()).toMatchObject({
      depositPercent: 30,
      signature: 'Vanessa · Ateliê Exemplo 3D'
    });
  });

  it('nome do ateliê: numa linha só, com os espaços colapsados, até 40 caracteres; vazio = sem nome', () => {
    const base = { whatsappPhone: '', quoteValidityDays: 7 };
    expect(AtelierProfile.create({ ...base, brandName: '  Ateliê \n  Exemplo   3D ' }).brandName).toBe('Ateliê Exemplo 3D');
    expect(AtelierProfile.create(base).brandName).toBe('');
    expect(AtelierProfile.create({ ...base, brandName: 'x'.repeat(40) }).brandName).toHaveLength(40);
    expect(() => AtelierProfile.create({ ...base, brandName: 'x'.repeat(41) })).toThrow('até 40 caracteres');
    // Lido do banco: fora do formato vira vazio, sem perder o resto.
    expect(AtelierProfile.restore({ brandName: 'x'.repeat(41), quoteValidityDays: 10 }).toProps()).toMatchObject({ brandName: '', quoteValidityDays: 10 });
    expect(AtelierProfile.restore({ brandName: ' Ateliê Exemplo 3D ' }).brandName).toBe('Ateliê Exemplo 3D');
  });

  it('com chave, o recebedor do Pix é obrigatório (não há mais um nome padrão)', () => {
    const base = { whatsappPhone: '', quoteValidityDays: 7, pixKeyType: 'email', pixKey: 'meuatelie@gmail.com', pixCity: 'Sinop' };
    expect(() => AtelierProfile.create(base)).toThrow('nome do recebedor');
  });

  it('pixCode: o código do valor pedido, com o txid; sem valor não há Pix', () => {
    const p = AtelierProfile.create({ whatsappPhone: '', quoteValidityDays: 7, pixKeyType: 'email', pixKey: 'meuatelie@gmail.com', pixName: 'Ateliê Exemplo 3D', pixCity: 'Sinop' });
    expect(p.pixCode(5400, 'MCord1')).toBe('00020126410014br.gov.bcb.pix0119meuatelie@gmail.com520400005303986540554.005802BR5917ATELIE EXEMPLO 3D6005SINOP62100506MCord163040675');
    expect(p.pixCode(0, 'MCord1')).toBeNull();
  });
});
