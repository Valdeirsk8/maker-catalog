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
    expect(new AtelierFacade(makeRepo()).profile()).toEqual({ whatsappPhone: '', whatsappFormatted: '', quoteValidityDays: 7 });
  });

  it('grava os dados do ateliê e o WhatsApp sozinho (o modal da seleção pede só ele)', () => {
    const repo = makeRepo();
    const atelier = new AtelierFacade(repo);
    expect(atelier.saveProfile({ whatsappPhone: '+55 (66) 99632-9017', quoteValidityDays: 10 })).toEqual({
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
});
