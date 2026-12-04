import { describe, expect, it } from 'vitest';
import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import { MAX_SELECTION_ITEMS, Selection } from './Selection';

const day = (iso: string) => LocalDate.parse(iso);
const items = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `i${i + 1}`, productId: `p${i + 1}`, productName: `Produto ${i + 1}`, price: Money.fromReais(10 + i) }));

const make = (over: Partial<Parameters<typeof Selection.create>[0]> = {}) =>
  Selection.create({
    id: 's1',
    code: 12,
    title: '  Ideias de Natal ',
    customerId: 'c1',
    recipientName: ' Camila Andrade ',
    validUntil: day('2026-12-11'),
    orderBy: day('2026-12-15'),
    pinned: false,
    createdAt: day('2026-12-04'),
    items: items(3),
    ...over
  });

describe('Selection', () => {
  it('numera os itens de 1 a N na ordem recebida, com código "L12" e só o primeiro nome', () => {
    const s = make();
    expect(s.items.map((i) => [i.position, i.productName])).toEqual([
      [1, 'Produto 1'],
      [2, 'Produto 2'],
      [3, 'Produto 3']
    ]);
    expect(s.label).toBe('L12');
    expect(s.title).toBe('Ideias de Natal');
    expect(s.recipientName).toBe('Camila Andrade');
    expect(s.firstName).toBe('Camila');
    expect(make({ recipientName: '' }).firstName).toBe('');
  });

  it('exige título (até 40 caracteres) e de 1 a 30 itens', () => {
    expect(() => make({ title: '   ' })).toThrow('Dê um título');
    expect(() => make({ title: 'x'.repeat(41) })).toThrow('até 40 caracteres');
    expect(make({ title: 'x'.repeat(40) }).title).toHaveLength(40);
    expect(() => make({ items: [] })).toThrow('pelo menos um produto');
    expect(make({ items: items(MAX_SELECTION_ITEMS) }).items).toHaveLength(30);
    expect(() => make({ items: items(31) })).toThrow('até 30 produtos');
    expect(() => make({ code: 0 })).toThrow('Código');
  });

  it('layout automático: até 8 itens, 1 por página; com 9 ou mais, 2 por página (e as páginas do PDF)', () => {
    expect(make({ items: items(1) }).layout).toBe('one-per-page');
    expect(make({ items: items(1) }).pageCount).toBe(3);
    expect(make({ items: items(8) }).layout).toBe('one-per-page');
    expect(make({ items: items(8) }).pageCount).toBe(10);
    expect(make({ items: items(9) }).layout).toBe('two-per-page');
    expect(make({ items: items(9) }).pageCount).toBe(2 + 5);
    expect(make({ items: items(30) }).pageCount).toBe(2 + 15);
  });

  describe('preço no orçamento', () => {
    const s = make();
    const listed = s.items[0]!; // R$ 10,00 na lista
    const current = Money.fromReais(12);

    it('no dia da validade vale o preço da lista; no dia seguinte, o atual', () => {
      expect(s.priceFor(listed, day('2026-12-11'), current).reais).toBe(10);
      expect(s.priceFor(listed, day('2026-12-12'), current).reais).toBe(12);
      expect(s.isExpired(day('2026-12-11'))).toBe(false);
      expect(s.isExpired(day('2026-12-12'))).toBe(true);
    });

    it('produto excluído usa sempre o preço da lista', () => {
      expect(s.priceFor(listed, day('2027-01-30'), null).reais).toBe(10);
    });
  });

  it('Reusar: só os produtos que ainda existem, na ordem; conta os que saíram', () => {
    const s = make({ items: items(4) });
    const existing = new Set(['p1', 'p3', 'p4']);
    expect(s.survivingProductIds(existing)).toEqual(['p1', 'p3', 'p4']);
    expect(s.missingCount(existing)).toBe(1);
    expect(s.survivingProductIds(new Set())).toEqual([]);
  });

  it('Ajustar mantém id, código, criação e "fixada" e renumera os itens', () => {
    const s = make().withPinned(true);
    const revised = s.revise({
      title: 'Natal 2',
      customerId: null,
      recipientName: 'Juliana',
      validUntil: day('2026-12-20'),
      orderBy: null,
      items: [items(3)[2]!, items(3)[0]!]
    });
    expect([revised.id, revised.code, revised.createdAt.iso, revised.pinned]).toEqual(['s1', 12, '2026-12-04', true]);
    expect(revised.items.map((i) => [i.position, i.productId])).toEqual([
      [1, 'p3'],
      [2, 'p1']
    ]);
    expect(revised.firstName).toBe('Juliana');
  });
});
