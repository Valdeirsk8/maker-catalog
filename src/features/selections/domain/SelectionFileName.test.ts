import { describe, expect, it } from 'vitest';
import { selectionFileName } from './SelectionFileName';

describe('selectionFileName', () => {
  it('título, primeiro nome e código; sem destinatário, só título e código', () => {
    expect(selectionFileName('Ideias de Natal', 'Camila', 12)).toBe('Ideias de Natal - Camila - L12.pdf');
    expect(selectionFileName('Ideias de Natal', '', 12)).toBe('Ideias de Natal - L12.pdf');
  });

  it('tira os caracteres proibidos no Windows, os de controle e os pontos e espaços do fim', () => {
    expect(selectionFileName('Natal: 2026 / "Kits" <promo>?*|\\', 'Ana', 3)).toBe('Natal 2026 Kits promo - Ana - L3.pdf');
    expect(selectionFileName('Lista\u0001 de\tpresentes...  ', 'Bia.', 4)).toBe('Lista de presentes - Bia - L4.pdf');
  });

  it('usa "Seleção" quando o título fica vazio', () => {
    expect(selectionFileName('???', '', 7)).toBe('Seleção - L7.pdf');
  });

  it('até 80 caracteres, sempre terminando em " - L{n}.pdf"', () => {
    const name = selectionFileName('Lembrancinhas de aniversário até vinte reais'.padEnd(40, 'x'), 'Maximiliana'.repeat(5), 123);
    expect(name.length).toBeLessThanOrEqual(80);
    expect(name.endsWith(' - L123.pdf')).toBe(true);
    expect(name).not.toMatch(/[\s.-] - L123\.pdf$/);
  });
});
