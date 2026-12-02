import { describe, expect, it } from 'vitest';
import { Money } from '@shared/domain/Money';
import { CatalogMessages } from './CatalogMessages';
import { Product } from './Product';

const nbsp = (s: string) => s.replace(/\u00a0/g, ' ');

const make = (id: string, name: string, category: 'Chaveiros' | 'Kits', reais: number, description = '') =>
  Product.create({ id, name, category, price: Money.fromReais(reais), image: '', description, internalNotes: 'interno' });

describe('CatalogMessages', () => {
  it('monta a mensagem individual sem informações internas', () => {
    const msg = nbsp(CatalogMessages.singleProduct(make('1', 'Chaveiro', 'Chaveiros', 12, 'Escolha 2 cores!')));
    expect(msg).toBe('✨ *Chaveiro* ✨\n📝 Escolha 2 cores!\n💰 *Valor:* R$ 12,00\n🎨 _Feito sob encomenda na nessadaia Maker 3D!_');
    expect(msg).not.toContain('interno');
  });

  it('agrupa a lista completa por categoria, na ordem oficial', () => {
    const msg = nbsp(CatalogMessages.fullCatalog([make('1', 'Kit Dino', 'Kits', 38), make('2', 'Chaveiro', 'Chaveiros', 12)]));
    expect(msg.indexOf('*CHAVEIROS*')).toBeLessThan(msg.indexOf('*KITS*'));
    expect(msg).toContain('• *Kit Dino* — *R$ 38,00*');
    expect(msg).not.toContain('DECORAÇÃO');
  });
});
