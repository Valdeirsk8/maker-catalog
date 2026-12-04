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
    const p = AtelierProfile.restore({ whatsappPhone: '123', quoteValidityDays: 99 });
    expect(p.toProps()).toEqual({ whatsappPhone: '', quoteValidityDays: 7 });
    expect(AtelierProfile.restore({ whatsappPhone: '66996329017', quoteValidityDays: 10 }).toProps()).toEqual({
      whatsappPhone: '66996329017',
      quoteValidityDays: 10
    });
  });
});
